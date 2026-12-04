import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { getCurrentUser } from "../../../../../lib/auth";
import { checkVerify, getVerifyService, newVerifyToken, normalizeVerifyPhone, startVerify, validVerifyPhone } from "../../../../../lib/verify";
import User from "../../../../../models/User";

export const runtime = "nodejs";

export async function POST(request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ message: "Sign in to verify a phone number." }, { status: 401 });
    const service = getVerifyService();
    if (!service) return NextResponse.json({ message: "Phone verification is currently unavailable." }, { status: 503 });

    const input = await request.json();
    const phone = normalizeVerifyPhone(input.phone);
    if (!validVerifyPhone(phone)) return NextResponse.json({ message: "Enter a US phone number or include the country code for an international number." }, { status: 400 });
    const account = await User.findById(user.id).select("+passwordHash phoneVerified").lean();
    if (!account || account.phoneVerified) return NextResponse.json({ message: "This account already has a verified phone." }, { status: 409 });
    const context = { userId: user.id, purpose: "enroll", phone };
    const password = typeof input.password === "string" ? input.password : "";
    if (!password || Buffer.byteLength(password, "utf8") > 72 || !(await bcrypt.compare(password, account.passwordHash))) {
      return NextResponse.json({ message: "Enter your current password." }, { status: 403 });
    }

    if (!input.token) {
      const token = newVerifyToken();
      if (!(await startVerify(service, { ...context, token }))) {
        return NextResponse.json({ message: "Could not send a code. If a code was recently requested, wait for it to expire." }, { status: 429 });
      }
      return NextResponse.json({ token });
    }

    if (!(await checkVerify(service, { ...context, token: input.token, code: String(input.code ?? "").trim() }))) {
      return NextResponse.json({ message: "The code is invalid or expired." }, { status: 400 });
    }
    const updated = await User.updateOne(
      { _id: user.id, passwordHash: account.passwordHash, phoneVerified: { $ne: true } },
      { $set: { phone, phoneVerified: true } },
    );
    if (!updated.modifiedCount) return NextResponse.json({ message: "Account details changed. Refresh your account page." }, { status: 409 });
    return NextResponse.json({ verified: true });
  } catch (error) {
    console.error("Phone verification failed", { code: error.code, status: error.status });
    return NextResponse.json({ message: "Could not complete phone verification." }, { status: 502 });
  }
}
