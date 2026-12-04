import mongoose from "mongoose";

const schema = new mongoose.Schema({
  _id: String,
  userId: { type: mongoose.Schema.Types.ObjectId, required: true },
  purpose: { type: String, required: true },
  tokenHash: { type: String, required: true },
  verificationSid: String,
  codeHash: String,
  issuedAt: Date,
  attempts: { type: Number, default: 0 },
  consumed: { type: Boolean, default: false },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { versionKey: false });

export default mongoose.models.VerifyChallenge || mongoose.model("VerifyChallenge", schema);
