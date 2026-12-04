import { NextResponse } from "next/server";
import connectDB from "../../../../../lib/mongodb";
import { canAccessOrder, getTrackedOrder, hashAccessToken, toPublicOrder } from "../../../../../lib/orders";
import { lookupSalesTax, totalWithSalesTax, validTaxDestination } from "../../../../../lib/salesTax";
import { getStripe } from "../../../../../lib/stripe";
import Order from "../../../../../models/Order";

export const runtime = "nodejs";

export async function GET(_request, { params }) {
  try {
    const { accessToken } = await params;
    const order = await getTrackedOrder(accessToken);
    if (!order) {
      return NextResponse.json({ message: "Order not found." }, { status: 404 });
    }
    return NextResponse.json({ data: order }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json({ message: "Could not load this order." }, { status: 500 });
  }
}

export async function PATCH(request, { params }) {
  try {
    const { accessToken } = await params;
    if (!/^[a-f0-9]{64}$/i.test(accessToken)) {
      return NextResponse.json({ message: "Invalid order update." }, { status: 400 });
    }

    const input = await request.json();
    await connectDB();
    const order = await Order.findOne({ accessTokenHash: hashAccessToken(accessToken) })
      .select("+checkoutSessionId +paymentIntentId +paymentAttemptId");
    if (!order) {
      return NextResponse.json({ message: "Order not found." }, { status: 404 });
    }
    if (!(await canAccessOrder(order))) {
      return NextResponse.json({ message: "Order not found." }, { status: 404 });
    }
    if (["paid", "refunded"].includes(order.paymentStatus)) {
      return NextResponse.json({ message: "Paid order details cannot be changed." }, { status: 409 });
    }

    if (input.priority === true) {
      if (order.checkoutStarted) {
        return NextResponse.json(
          { message: "Priority cannot change after checkout starts." },
          { status: 409 },
        );
      }
      if (!order.priority) {
        order.priority = true;
        order.priorityFeeCents = Math.round(order.subtotalCents * 0.2);
        order.set(totalWithSalesTax(order.subtotalCents, order.priorityFeeCents, order.taxRate || 0));
        await order.save();
      }
      return NextResponse.json({ data: toPublicOrder(order) });
    }

    const customer = input.customer;
    if (!customer || typeof customer !== "object") {
      return NextResponse.json({ message: "Invalid contact details." }, { status: 400 });
    }

    const name = String(customer.name ?? "").trim();
    const phone = String(customer.phone ?? "").trim();
    const address = String(customer.address ?? "").trim();
    const city = String(customer.city ?? "").trim();
    const state = String(customer.state ?? "").trim().toUpperCase();
    const zip = String(customer.zip ?? "").trim();
    const email = String(customer.email ?? "").trim().toLowerCase();
    if (name.length < 2 || name.length > 100) {
      return NextResponse.json({ message: "Enter a name between 2 and 100 characters." }, { status: 400 });
    }
    if (phone.length < 7 || phone.length > 30) {
      return NextResponse.json({ message: "Enter a valid phone number." }, { status: 400 });
    }
    if (address.length < 5 || address.length > 100 || !validTaxDestination({ city, state, zip })) {
      return NextResponse.json({ message: "Enter a street address, city, two-letter state, and ZIP code." }, { status: 400 });
    }
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      return NextResponse.json({ message: "Enter a valid email address or leave it blank." }, { status: 400 });
    }

    const normalizedPhone = phone.replace(/[\s().-]/g, "");
    const smsOptIn = customer.smsOptIn === true;
    if (smsOptIn && !/^\+[1-9]\d{7,14}$/.test(normalizedPhone)) {
      return NextResponse.json(
        { message: "For text updates, enter the phone number in international format, such as +14155552671." },
        { status: 400 },
      );
    }

    const updatedContact = {
      name,
      phone: smsOptIn ? normalizedPhone : phone,
      smsPhone: smsOptIn ? normalizedPhone : undefined,
      address,
      city,
      state,
      zip,
      email,
      smsOptIn,
    };
    const hasChanges = Object.entries(updatedContact).some(([key, value]) => (
      key === "smsOptIn" ? value !== Boolean(order.customer.smsOptIn)
        : (value ?? "") !== (order.customer[key] ?? "")
    ));
    if (!hasChanges) return NextResponse.json({ data: toPublicOrder(order) });

    const addressChanged = !order.taxLocation || Object.entries({ address, city, state, zip })
      .some(([key, value]) => value !== order.customer[key]);

    let tax;
    if (addressChanged) {
      try {
        tax = await lookupSalesTax({ street: address, city, state, zip });
      } catch (error) {
        return NextResponse.json({ message: error.message }, { status: 422 });
      }
    }

    if (order.checkoutStarted && !order.paymentIntentId && !order.checkoutSessionId) {
      return NextResponse.json({ message: "Payment is being prepared. Return to payment before editing this order." }, { status: 409 });
    }

    if (order.checkoutSessionId) {
      const stripe = getStripe();
      const session = await stripe.checkout.sessions.retrieve(order.checkoutSessionId);
      if (session.status === "complete") {
        return NextResponse.json({ message: "Payment has progressed. Return to payment to check its status." }, { status: 409 });
      }
      if (session.status === "open") {
        await stripe.checkout.sessions.expire(session.id);
      }
      order.checkoutSessionId = undefined;
      order.checkoutStarted = false;
    }

    if (order.paymentIntentId) {
      const stripe = getStripe();
      const intent = await stripe.paymentIntents.retrieve(order.paymentIntentId);
      if (!["requires_payment_method", "requires_confirmation", "canceled"].includes(intent.status)) {
        return NextResponse.json({ message: "Payment has progressed. Return to payment to check its status." }, { status: 409 });
      }
      if (intent.status !== "canceled") await stripe.paymentIntents.cancel(intent.id);
      order.paymentIntentId = undefined;
      order.paymentAttemptId = undefined;
      order.checkoutStarted = false;
    }
    if (tax) {
      order.set(totalWithSalesTax(order.subtotalCents, order.priorityFeeCents, tax.rate));
      order.taxRate = tax.rate;
      order.taxLocation = tax.location;
    }
    order.customer = updatedContact;
    await order.save();
    return NextResponse.json({ data: toPublicOrder(order) });
  } catch (error) {
    if (error.name === "VersionError" || error.code === "payment_intent_unexpected_state") {
      return NextResponse.json({ message: "This order changed. Refresh and try again." }, { status: 409 });
    }
    console.error("Order update failed:", error.message);
    return NextResponse.json({ message: "Could not update this order." }, { status: 500 });
  }
}

