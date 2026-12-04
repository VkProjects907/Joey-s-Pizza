import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import connectDB from "../../../../../lib/mongodb";
import { isValidEmail } from "../../../../../lib/auth";
import { checkVerify, getVerifyService, newVerifyToken, startVerify, validVerifyPhone } from "../../../../../lib/verify";
import { checkEmailRecovery, emailRecoveryConfigured, sendEmailRecovery } from "../../../../../lib/emailRecovery";
import User from "../../../../../models/User";
import Session from "../../../../../models/Session";

export const runtime = "nodejs";
const invalidCode = () => NextResponse.json({ message: "The code is invalid or expired." }, { status: 400 });

export async function POST(request) {
  try {
    const input = await request.json();
    const email = String(input.email ?? "").trim().toLowerCase();
    if (!isValidEmail(email) || email.length > 254) return NextResponse.json({ message: "Enter a valid email." }, { status: 400 });
    const { method, action } = input;
    if (!["sms", "email"].includes(method) || !["send", "reset"].includes(action)) {
      return NextResponse.json({ message: "Choose text or email recovery." }, { status: 400 });
    }

    const service = method === "sms" ? getVerifyService() : null;
    if (method === "sms" ? !service : !emailRecoveryConfigured()) {
      return NextResponse.json({ message: "This recovery method is unavailable. Try the other option." }, { status: 503 });
    }

    await connectDB();
    const account = await User.findOne({ email }).select("+passwordHash email phone phoneVerified passwordChangedAt").lean();
    const context = account?.phoneVerified && validVerifyPhone(account.phone || "")
      ? { userId: account._id, purpose: "reset", phone: account.phone, passwordChangedAt: account.passwordChangedAt }
      : null;
    const validToken = typeof input.token === "string" && /^[\w-]{43}$/.test(input.token);

    if (action === "send") {
      const token = validToken ? input.token : newVerifyToken();
      try {
        if (method === "email" && account) await sendEmailRecovery({ account, token });
        if (method === "sms" && context) await startVerify(service, { ...context, token });
      } catch (error) {
        console.error("Recovery delivery failed", { method, code: error.code, status: error.status });
      }
      // Use the same response for unknown accounts, cooldowns, and provider failures.
      return NextResponse.json({ token, retryAfter: 60, message: method === "email"
        ? "If the account exists, check the inbox and spam folder for a reset code."
        : "If the account has a verified phone, check your texts. If the code doesn’t arrive, resend it or try email." });
    }

    const password = typeof input.password === "string" ? input.password : "";
    if (password.length < 12 || Buffer.byteLength(password, "utf8") > 72) {
      return NextResponse.json({ message: "Use at least 12 characters and at most 72 UTF-8 bytes." }, { status: 400 });
    }
    if (!account || !validToken) return invalidCode();
    const code = String(input.code ?? "").trim();
    const approved = method === "email"
      ? await checkEmailRecovery({ account, token: input.token, code })
      : context && await checkVerify(service, { ...context, token: input.token, code });
    if (!approved) return invalidCode();

    const passwordHash = await bcrypt.hash(password, 12);
    const changedAt = new Date();
    const updated = await User.updateOne(
      { _id: account._id, email, passwordHash: account.passwordHash, ...(method === "sms" && { phone: account.phone, phoneVerified: true }) },
      { $set: { passwordHash, passwordChangedAt: changedAt } },
    );
    if (!updated.modifiedCount) return invalidCode();
    try {
      await Session.deleteMany({ userId: account._id, createdAt: { $lte: changedAt } });
    } catch (error) {
      console.error("Could not remove old session records", { code: error.code });
    }
    return NextResponse.json({ reset: true });
  } catch (error) {
    console.error("Password reset failed", { code: error.code, status: error.status });
    return NextResponse.json({ message: "Could not reset the password. Try requesting a new code." }, { status: 502 });
  }
}
