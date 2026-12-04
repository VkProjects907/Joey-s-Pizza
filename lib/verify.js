import { createHash, randomBytes } from "node:crypto";
import twilio from "twilio";
import User from "../models/User";
import VerifyChallenge from "../models/VerifyChallenge";

const hash = (value) => createHash("sha256").update(value).digest("hex");
export const newVerifyToken = () => randomBytes(32).toString("base64url");
export function normalizeVerifyPhone(value) {
  const phone = String(value ?? "").replace(/[\s().-]/g, "");
  if (/^\d{10}$/.test(phone)) return `+1${phone}`;
  if (/^1\d{10}$/.test(phone)) return `+${phone}`;
  return phone;
}
export const validVerifyPhone = (phone) => /^\+[1-9]\d{7,14}$/.test(phone);

export function getVerifyService() {
  const { TWILIO_VERIFY_SERVICE_SID: sid, TWILIO_ACCOUNT_SID: account, TWILIO_AUTH_TOKEN: token } = process.env;
  if (!/^VA[a-f0-9]{32}$/i.test(sid || "") || !account || !token) return null;
  return twilio(account, token, { timeout: 7000 }).verify.v2.services(sid);
}

export async function startVerify(service, { userId, purpose, phone, token }) {
  const now = new Date();
  const allowed = await User.updateOne({
    _id: userId,
    $or: [{ verifyRequestedAt: { $exists: false } }, { verifyRequestedAt: { $lte: new Date(now.getTime() - 60_000) } }],
  }, { $set: { verifyRequestedAt: now } });
  if (!allowed.modifiedCount) return false;

  const id = hash(phone);
  const tokenHash = hash(token);
  // Twilio may resend the same code during its validity window. Keep the same
  // account/purpose reservation, original expiry, and failed-attempt count.
  const active = await VerifyChallenge.findOneAndUpdate(
    { _id: id, userId, purpose, expiresAt: { $gt: now }, consumed: false, attempts: { $lt: 5 } },
    { $set: { tokenHash } },
    { returnDocument: "after" },
  );
  try {
    if (!active) {
      await VerifyChallenge.findOneAndUpdate(
        { _id: id, $or: [{ expiresAt: { $lte: now } }, { consumed: true }] },
        { $set: {
          userId, purpose, tokenHash, attempts: 0, consumed: false, issuedAt: now,
          expiresAt: new Date(now.getTime() + 11 * 60_000),
        }, $unset: { verificationSid: 1 } },
        { upsert: true },
      );
    }
  } catch (error) {
    if (error.code === 11000) return false;
    throw error;
  }

  try {
    const verification = await service.verifications.create({ to: phone, channel: "sms" });
    if (verification.status !== "pending" || !verification.sid) return false;
    await VerifyChallenge.updateOne({ _id: id, tokenHash }, { $set: { verificationSid: verification.sid } });
    return true;
  } catch (error) {
    // If the provider timed out after sending, keep the reservation until it expires.
    console.error("Verify send failed", { code: error.code, status: error.status });
    return false;
  }
}

export async function checkVerify(service, { userId, purpose, phone, token, code, passwordChangedAt }) {
  if (typeof token !== "string" || !/^[\w-]{43}$/.test(token) || !/^\d{4,10}$/.test(code)) return false;
  const filter = {
    _id: hash(phone), userId, purpose, tokenHash: hash(token), consumed: false,
    expiresAt: { $gt: new Date() }, verificationSid: { $exists: true },
    ...(passwordChangedAt && { issuedAt: { $gt: passwordChangedAt } }),
  };
  const challenge = await VerifyChallenge.findOneAndUpdate(
    { ...filter, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } }, { returnDocument: "after" },
  ).lean();
  if (!challenge) return false;

  try {
    const result = await service.verificationChecks.create({ verificationSid: challenge.verificationSid, code });
    if (result.status !== "approved") return false;
    const consumed = await VerifyChallenge.updateOne(filter, { $set: { consumed: true } });
    return consumed.modifiedCount === 1;
  } catch (error) {
    if (error.status === 400 || error.status === 404 || error.status === 429) return false;
    throw error;
  }
}
