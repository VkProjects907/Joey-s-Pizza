import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Resend } from "resend";
import User from "../models/User";
import VerifyChallenge from "../models/VerifyChallenge";

const digest = (value) => createHash("sha256").update(value).digest("hex");
const challengeId = (userId) => `email-reset:${userId}`;

export function emailRecoveryConfigured() {
  return Boolean(process.env.RESEND_API_KEY && process.env.ORDER_EMAIL_FROM);
}

export async function sendEmailRecovery({ account, token }) {
  const now = new Date();
  const allowed = await User.updateOne({
    _id: account._id,
    $or: [
      { emailResetRequestedAt: { $exists: false } },
      { emailResetRequestedAt: { $lte: new Date(now.getTime() - 60_000) } },
    ],
  }, { $set: { emailResetRequestedAt: now } });
  if (!allowed.modifiedCount) return;

  const raw = randomBytes(10).toString("hex").toUpperCase();
  const code = raw.match(/.{5}/g).join("-");
  const codeHash = digest(raw);
  await VerifyChallenge.updateOne(
    { _id: challengeId(account._id) },
    { $set: {
      userId: account._id, purpose: "email-reset", tokenHash: digest(token), codeHash,
      consumed: false, attempts: 0, issuedAt: now, expiresAt: new Date(now.getTime() + 15 * 60_000),
    } },
    { upsert: true },
  );

  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.ORDER_EMAIL_FROM,
    to: account.email,
    subject: "Joey’s Pizza password reset code",
    text: `Your Joey’s Pizza password reset code is ${code}. It expires in 15 minutes. If you didn’t request this, you can ignore this email.`,
  });
  if (error) console.error("Reset email rejected", { name: error.name });
}

export async function checkEmailRecovery({ account, token, code }) {
  const raw = code.toUpperCase().replace(/[\s-]/g, "");
  if (!/^[A-F0-9]{20}$/.test(raw)) return false;
  const filter = {
    _id: challengeId(account._id), purpose: "email-reset", tokenHash: digest(token),
    consumed: false, expiresAt: { $gt: new Date() },
    ...(account.passwordChangedAt && { issuedAt: { $gt: account.passwordChangedAt } }),
  };
  const challenge = await VerifyChallenge.findOneAndUpdate(
    { ...filter, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } }, { returnDocument: "after" },
  ).lean();
  if (!challenge?.codeHash || !timingSafeEqual(Buffer.from(digest(raw), "hex"), Buffer.from(challenge.codeHash, "hex"))) return false;

  const consumed = await VerifyChallenge.updateOne(
    { ...filter, codeHash: challenge.codeHash },
    { $set: { consumed: true } },
  );
  return consumed.modifiedCount === 1;
}
