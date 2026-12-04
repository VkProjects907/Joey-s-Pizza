"use client";

import { useEffect, useState } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { loadStripe } from "@stripe/stripe-js";
import { useRouter } from "next/navigation";
import Button from "../../ui/Button";
import { formatCurrency } from "../../utils/helpers";

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
const isTestPublishableKey = publishableKey?.startsWith("pk_test_") || false;
const stripePromise = isTestPublishableKey ? loadStripe(publishableKey) : null;

function PaymentForm({ accessToken, customer, totalCents, onRetry }) {
  const stripe = useStripe();
  const elements = useElements();
  const router = useRouter();
  const [isPaying, setIsPaying] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (!stripe || !elements || !isReady || isPaying) return;

    setIsPaying(true);
    setErrorMessage("");
    try {
      const { error: submitError } = await elements.submit();
      if (submitError) throw submitError;

      const confirmationPath = `/order/${encodeURIComponent(accessToken)}/confirmation`;
      const returnUrl = `${window.location.origin}${confirmationPath}`;
      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: { return_url: returnUrl },
        redirect: "if_required",
      });
      if (error) {
        router.replace(`/order/${encodeURIComponent(accessToken)}/failed`);
        return;
      }

      if (["succeeded", "processing"].includes(paymentIntent?.status)) {
        router.replace(`${confirmationPath}?payment_intent=${encodeURIComponent(paymentIntent.id)}`);
      } else {
        router.replace(`/order/${encodeURIComponent(accessToken)}/failed`);
      }
    } catch (error) {
      setErrorMessage(error.message || "Could not complete test payment.");
      setIsPaying(false);
    }
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      <PaymentElement
        onReady={() => setIsReady(true)}
        onLoadError={() => { setIsReady(false); setLoadFailed(true); }}
        options={{
          layout: "accordion",
          defaultValues: {
            billingDetails: {
              name: customer?.name || "",
              email: customer?.email || "",
              phone: customer?.phone || "",
            },
          },
          wallets: { applePay: "never", googlePay: "never", link: "never" },
          fields: {
            billingDetails: {
              name: "auto",
              email: "auto",
              phone: "auto",
              address: "if_required",
            },
          },
        }}
      />
      <p className="-mt-2 text-xs leading-5 text-stone-600">
        Stripe may collect or let you edit a phone number for payment billing. That is not SMS consent and does not change the order contact number you entered. Joey&apos;s Pizza sends a text only if you checked the optional SMS box on the contact form, and only to that contact-form number.
      </p>
      {loadFailed && <p role="alert" className="text-sm text-red-700">Could not load the payment fields. <button type="button" className="underline" onClick={onRetry}>Try again</button></p>}
      {errorMessage && <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-700">{errorMessage}</p>}
      <Button type="primary" htmlType="submit" disabled={!stripe || !isReady || isPaying}>
        {isPaying ? "Processing test payment..." : `Pay ${formatCurrency(totalCents / 100)} in test mode`}
      </Button>
      <p className="text-xs text-stone-500">Contact details are prefilled from your order and remain editable. Wallet autofill is disabled for this demo checkout.</p>
    </form>
  );
}

function PaymentSummary({ order }) {
  return (
    <div className="space-y-3 rounded-md bg-stone-100 p-5">
      <ul className="divide-y divide-stone-300">
        {order.cart.map((item) => (
          <li className="flex justify-between gap-4 py-3" key={item.pizzaId}>
            <span>{item.quantity}&times; {item.name}</span>
            <span>{formatCurrency(item.totalPrice)}</span>
          </li>
        ))}
      </ul>
      {order.priority && <p className="text-sm">Priority fee: {formatCurrency(order.priorityPrice)}</p>}
      {order.taxLocation && <p className="text-sm">Demo tax estimate: {formatCurrency(order.taxCents / 100)} ({order.taxLocation})</p>}
      <p className="border-t border-stone-300 pt-3 text-lg font-bold">Total: {formatCurrency(order.totalCents / 100)}</p>
      <p className="text-sm text-stone-600">Payment status: {order.paymentStatus}</p>
    </div>
  );
}

export default function StripePaymentForm({ accessToken, initialOrder }) {
  const router = useRouter();
  const [payment, setPayment] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [retryAttempt, setRetryAttempt] = useState(0);
  const canPay = initialOrder.paymentStatus !== "refunded" && isTestPublishableKey;

  useEffect(() => {
    if (!canPay) return;

    const controller = new AbortController();
    let retryTimer;

    async function loadPayment(remaining) {
      try {
        const response = await fetch("/api/stripe/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ accessToken }),
          signal: controller.signal,
        });
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (result.retry && remaining > 0) {
          retryTimer = setTimeout(() => void loadPayment(remaining - 1), 400);
          return;
        }
        if (!response.ok) throw new Error(result.message || "Payment setup is taking longer than expected.");
        if (result.alreadyPaid || result.processing) {
          router.replace(`/order/${encodeURIComponent(accessToken)}/confirmation`);
          return;
        }
        if (!result.clientSecret || !result.order || result.totalCents !== result.order.totalCents) {
          throw new Error("Could not load a matching payment for this order.");
        }
        setPayment(result);
      } catch (error) {
        if (!controller.signal.aborted) setErrorMessage(error.message || "Could not open test payment.");
      }
    }

    void loadPayment(2);
    return () => {
      clearTimeout(retryTimer);
      controller.abort();
    };
  }, [accessToken, canPay, retryAttempt, router]);

  function retryPayment() {
    setErrorMessage("");
    setPayment(null);
    setRetryAttempt((attempt) => attempt + 1);
  }

  return (
    <>
      <PaymentSummary order={payment?.order ?? initialOrder} />
      {!isTestPublishableKey && initialOrder.paymentStatus !== "refunded" && (
        <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-700">Test payments are currently unavailable.</p>
      )}
      {canPay && !payment && !errorMessage && <p role="status" className="text-sm text-stone-600">Preparing secure test payment…</p>}
      {canPay && errorMessage && (
        <div className="space-y-3">
          <p role="alert" className="rounded-md bg-red-100 p-3 text-sm text-red-700">{errorMessage}</p>
          <button type="button" className="rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-stone-50" onClick={retryPayment}>
            Try loading payment again
          </button>
        </div>
      )}
      {canPay && payment && (
        <Elements key={payment.paymentIntentId} stripe={stripePromise} options={{ clientSecret: payment.clientSecret, appearance: { theme: "stripe" } }}>
          <PaymentForm accessToken={accessToken} customer={payment.order.customer} totalCents={payment.order.totalCents} onRetry={retryPayment} />
        </Elements>
      )}
    </>
  );
}
