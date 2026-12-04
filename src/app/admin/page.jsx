import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "../../../lib/auth";
import { listPaidOrdersForAdmin } from "../../../lib/adminOrders";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin dashboard | Joey's Pizza" };

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") notFound();

  const orders = await listPaidOrdersForAdmin();
  return (
    <section className="space-y-5 px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-3xl font-bold">Admin dashboard</h1>
        <p className="mt-2 text-sm text-stone-600">Latest paid orders</p>
      </header>
      {!orders.length ? (
        <p className="rounded-xl border border-stone-200 p-5 text-sm">No paid orders yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-stone-50">
              <tr>{["Order", "Customer", "Status", "Total", "Paid"].map((label) => <th key={label} scope="col" className="p-3">{label}</th>)}</tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr className="border-t border-stone-200" key={String(order._id)}>
                  <th scope="row" className="p-3 font-semibold">{order.orderNumber}</th>
                  <td className="p-3"><span className="block">{order.customer?.name}</span>{order.customer?.email}</td>
                  <td className="p-3 capitalize">{order.orderStatus?.replaceAll("_", " ")}</td>
                  <td className="p-3">{new Intl.NumberFormat("en-US", {
                    style: "currency", currency: String(order.currency || "USD").toUpperCase(),
                  }).format(order.totalCents / 100)}</td>
                  <td className="p-3">{new Date(order.paidAt || order.createdAt).toLocaleString("en-US", { timeZone: "America/Los_Angeles", timeZoneName: "short" })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
