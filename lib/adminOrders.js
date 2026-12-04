import connectDB from "./mongodb";
import Order from "../models/Order";

export async function listPaidOrdersForAdmin() {
  await connectDB();
  return Order.find({ paymentStatus: "paid" })
    .select("orderNumber orderStatus totalCents taxCents currency customer.name customer.email paidAt createdAt")
    .sort({ paidAt: -1, createdAt: -1 })
    .limit(100)
    .lean();
}
