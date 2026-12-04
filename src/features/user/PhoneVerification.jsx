"use client";

import { useState } from "react";

export default function PhoneVerification({ initialPhone, initiallyVerified }) {
  const [phone, setPhone] = useState(initialPhone || "+1 ");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [verified, setVerified] = useState(initiallyVerified);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, password, ...(token ? { token, code } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      if (result.verified) {
        setVerified(true);
        setPassword("");
        setCode("");
        setToken("");
        setMessage("Phone number verified.");
      } else {
        setToken(result.token);
        setMessage("Enter the verification code we sent.");
      }
    } catch (error) {
      setMessage(error.message || "Could not verify the phone number.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-bold">Phone verification</h2>
      <p className="mt-1 text-sm text-stone-600">Add a verified phone for account recovery. Order confirmation texts have a separate opt-in.</p>
      {verified ? (
        <p className="mt-3 text-sm font-semibold text-emerald-700">Verified: {phone}</p>
      ) : (
        <form className="mt-4 space-y-3" onSubmit={submit}>
          <div className="flex flex-wrap gap-3">
            <label className="grid gap-1 text-sm">Phone number
              <input className="input" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+1 555 123 4567" readOnly={Boolean(token)} required />
            </label>
            <label className="grid gap-1 text-sm">Current password
              <input className="input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required />
            </label>
            {token && <label className="grid gap-1 text-sm">Verification code
              <input className="input" autoComplete="one-time-code" inputMode="numeric" value={code} onChange={(event) => setCode(event.target.value)} required />
            </label>}
          </div>
          <button className="rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50" disabled={busy}>
            {busy ? "Please wait…" : token ? "Verify code" : "Text me a code"}
          </button>
          {token && <button type="button" className="ml-3 text-sm underline" disabled={busy} onClick={() => { setToken(""); setCode(""); setMessage(""); }}>Start over</button>}
        </form>
      )}
      {message && <p role="status" className="mt-3 text-sm text-stone-700">{message}</p>}
    </section>
  );
}
