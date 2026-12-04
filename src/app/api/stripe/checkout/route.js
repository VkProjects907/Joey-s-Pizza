import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { NextResponse } from "next/server";
import connectDB from "../../../../../lib/mongodb";
import { canAccessOrder, hashAccessToken, markOrderPaid, toPublicOrder, updateOrderFromPaymentIntent } from "../../../../../lib/orders";
import { getStripe } from "../../../../../lib/stripe";
import Order from "../../../../../models/Order";
import { sendOrderNotifications } from "../../../../../lib/orderNotifications";

export const runtime = "nodejs";

function paymentFormData(order, intent) {
  const { name, email, phone } = order.customer;
  return NextResponse.json({
    clientSecret: intent.client_secret,
    paymentIntentId: intent.id,
    totalCents: intent.amount,
    order: { ...toPublicOrder(order), customer: { name, email, phone } },
  }, { headers: { "Cache-Control": "private, no-store" } });
}

async function preparePayment(accessToken) {
  const order = await Order.findOne({ accessTokenHash: hashAccessToken(accessToken) })
    .select("+checkoutSessionId +paymentIntentId +paymentAttemptId");
  if (!order || !(await canAccessOrder(order))) return NextResponse.json({ message: "Order not found." }, { status: 404 });
  if (order.paymentStatus === "paid") return NextResponse.json({ alreadyPaid: true });
  if (order.paymentStatus === "refunded") return NextResponse.json({ message: "This order has been refunded." }, { status: 409 });
  if (!Number.isSafeInteger(order.totalCents) || order.totalCents < 50) {
    return NextResponse.json({ message: "Order total is not valid for card checkout." }, { status: 400 });
  }

  const stripe = getStripe();
  if (order.checkoutSessionId) {
    const session = await stripe.checkout.sessions.retrieve(order.checkoutSessionId);
    if (session.status === "complete") {
      if (session.payment_status !== "paid") return NextResponse.json({ processing: true });
      if (session.livemode || session.amount_total !== order.totalCents) {
        return NextResponse.json({ message: "The saved payment does not match this test order." }, { status: 409 });
      }
      markOrderPaid(order);
      order.paymentIntentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent?.id;
      if (session.customer_details?.email) order.customer.email = session.customer_details.email.toLowerCase();
      if (session.customer_details?.phone) order.customer.phone = session.customer_details.phone;
      await order.save();
      await sendOrderNotifications(order);
      return NextResponse.json({ alreadyPaid: true });
    }
    if (session.status === "open") await stripe.checkout.sessions.expire(session.id);
    order.checkoutSessionId = undefined;
  }

  if (order.paymentIntentId) {
    const intent = await stripe.paymentIntents.retrieve(order.paymentIntentId, { expand: ["payment_method"] });
    if (intent.livemode || intent.amount !== order.totalCents) {
      return NextResponse.json({ message: "The saved payment does not match this order. Save your contact details before trying again." }, { status: 409 });
    }
    if (intent.status === "succeeded") {
      await updateOrderFromPaymentIntent(order, intent);
      markOrderPaid(order);
      await order.save();
      await sendOrderNotifications(order);
      return NextResponse.json({ alreadyPaid: true });
    }
    if (intent.status === "processing") return NextResponse.json({ processing: true });
    if (intent.status !== "canceled" && intent.client_secret) return paymentFormData(order, intent);
    order.paymentIntentId = undefined;
    order.paymentAttemptId = randomUUID();
  }

  // Persist the attempt before calling Stripe. Overlapping requests reuse the
  // same idempotency key, and an address edit cannot change a reserved total.
  if (!order.paymentAttemptId) order.paymentAttemptId = randomUUID();
  order.checkoutStarted = true;
  await order.save();

  const intent = await stripe.paymentIntents.create({
    amount: order.totalCents,
    currency: String(order.currency || "USD").toLowerCase(),
    automatic_payment_methods: { enabled: true },
    metadata: { orderId: String(order._id), orderNumber: order.orderNumber },
    description: `Joey's Pizza order #${order.orderNumber}`,
  }, { idempotencyKey: `pizza-order-${order._id}-${order.paymentAttemptId}` });

  order.paymentIntentId = intent.id;
  await order.save();
  return paymentFormData(order, intent);
}

export async function POST(request) {
  if (!process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_")) {
    return NextResponse.json({ message: "Stripe test mode is not configured." }, { status: 503 });
  }

  try {
    const { accessToken } = await request.json();
    if (typeof accessToken !== "string" || !/^[a-f0-9]{64}$/i.test(accessToken)) {
      return NextResponse.json({ message: "Invalid order tracking token." }, { status: 400 });
    }

    await connectDB();
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        return await preparePayment(accessToken);
      } catch (error) {
        if (error.name !== "VersionError" && error.code !== "idempotency_key_in_use") throw error;
        if (attempt < 3) await delay(150 * (attempt + 1));
      }
    }
    return NextResponse.json({ retry: true }, { status: 409 });
  } catch (error) {
    console.error("Stripe PaymentIntent setup failed:", { type: error.type, code: error.code, requestId: error.requestId });
    return NextResponse.json({ message: "Could not start test checkout. Try again in a moment." }, { status: 500 });
  }
}
