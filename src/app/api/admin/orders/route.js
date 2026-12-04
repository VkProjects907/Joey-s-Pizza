import { NextResponse } from "next/server";
import { listPaidOrdersForAdmin } from "../../../../../lib/adminOrders";
import { requireAdmin } from "../../../../../lib/auth";
export const runtime = "nodejs";
export async function GET() {
  try {
    if (!(await requireAdmin())) return NextResponse.json({ message: "Admin access required." }, { status: 403 });
    const orders = await listPaidOrdersForAdmin();
    return NextResponse.json({ orders }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Admin orders failed:", error.message);
    return NextResponse.json({ message: "Could not load orders." }, { status: 500 });
  }
}
