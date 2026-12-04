import Link from "next/link";
import { redirect } from "next/navigation";
import StripePaymentForm from "../../../../features/order/StripePaymentForm";
import CheckoutLinkStatus from "../../../../features/order/CheckoutLinkStatus";
import { getTrackedOrder } from "../../../../../lib/orders";

export default async function PaymentPage({ params, searchParams }) {
  const { orderId: accessToken } = await params;
  const query = searchParams ? await searchParams : {};
  const order = await getTrackedOrder(accessToken);

  if (!order) return <p className="px-4 py-6">We couldn&apos;t find that order.</p>;
  if (!order.canManage) {
    return <p className="px-4 py-6">Open the private tracking link from your order to continue to payment.</p>;
  }
  if (order.paymentStatus === "paid") redirect(`/order/${accessToken}/confirmation`);

  return (
    <section className="space-y-6 px-4 py-6">
      <div>
        <h1 className="text-2xl font-semibold">Payment for order #{order.orderNumber}</h1>
        <p className="mt-2 text-sm text-stone-600">
          Your order is saved. Review your editable contact details and enter card details in Stripe&apos;s secure test payment fields.
        </p>
      </div>

      {query.payment === "cancelled" && (
        <p className="rounded-md bg-yellow-100 p-3 text-sm text-yellow-900">
          Payment was cancelled. Your order is still unpaid; you can try again below.
        </p>
      )}

      <StripePaymentForm key={accessToken} accessToken={accessToken} initialOrder={order} />

      <Link className="inline-block text-sm text-blue-700 underline" href={`/order/new?accessToken=${encodeURIComponent(accessToken)}`}>
        <CheckoutLinkStatus label="Back to contact information" pendingLabel="Opening contact information…" />
      </Link>
    </section>
  );
}
