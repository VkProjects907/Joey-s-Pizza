"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export default function ResetPasswordPage() {
  const [email, setEmail] = useState("");
  const [method, setMethod] = useState("sms");
  const [requests, setRequests] = useState({});
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = requests[method];
  const coolingDown = Boolean(requests.sms?.seconds || requests.email?.seconds);

  useEffect(() => {
    if (!coolingDown) return;
    const timer = setInterval(() => {
      setRequests((previous) => Object.fromEntries(
        Object.entries(previous).map(([channel, item]) => [channel, { ...item, seconds: Math.max(0, item.seconds - 1) }]),
      ));
    }, 1000);
    return () => clearInterval(timer);
  }, [coolingDown]);

  async function send(action) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email, method, action, token: pending?.token,
          ...(action === "reset" && { code, password }),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      if (result.reset) {
        setDone(true);
        setRequests({});
        setCode("");
        setPassword("");
        setMessage("Password updated. You can sign in now.");
      } else {
        setRequests((previous) => ({ ...previous, [method]: { token: result.token, seconds: result.retryAfter } }));
        setCode("");
        setMessage(result.message);
      }
    } catch (error) {
      setMessage(error.message || "Could not process the request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-lg space-y-5 px-4 py-10">
      <h1 className="text-2xl font-bold">Reset password</h1>
      {!done && (
        <form className="space-y-5" onSubmit={(event) => {
          event.preventDefault();
          void send(pending ? "reset" : "send");
        }}>
          <label className="grid gap-2 text-sm">Account email
            <input className="input" type="email" autoComplete="email" maxLength={254} value={email} disabled={busy} onChange={(event) => {
              setEmail(event.target.value);
              setRequests({});
              setCode("");
              setMessage("");
            }} required />
          </label>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-semibold">Where should we send the code?</legend>
            {[["sms", "Text my verified phone"], ["email", "Email my account address"]].map(([channel, label]) => (
              <label className="flex items-center gap-2 text-sm" key={channel}>
                <input type="radio" name="method" checked={method === channel} disabled={busy} onChange={() => {
                  setMethod(channel);
                  setCode("");
                  setMessage("");
                }} />
                {label}
              </label>
            ))}
          </fieldset>
          {pending && <>
            <label className="grid gap-2 text-sm">Reset code
              <input className="input" autoComplete="one-time-code" inputMode={method === "sms" ? "numeric" : "text"} value={code} onChange={(event) => setCode(event.target.value)} required />
            </label>
            <label className="grid gap-2 text-sm">New password
              <input className="input" type="password" autoComplete="new-password" minLength={12} maxLength={72} value={password} onChange={(event) => setPassword(event.target.value)} required />
            </label>
          </>}
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={busy} className="rounded-lg bg-stone-900 px-4 py-2.5 font-semibold text-white disabled:opacity-50">
              {busy ? "Please wait…" : pending ? "Reset password" : "Send reset code"}
            </button>
            {pending && <button type="button" className="text-sm underline disabled:opacity-50" disabled={busy || pending.seconds > 0} onClick={() => void send("send")}>
              {pending.seconds > 0 ? `Resend in ${pending.seconds}s` : "Resend code"}
            </button>}
          </div>
        </form>
      )}
      {message && <p role="status" className="text-sm text-stone-700">{message}</p>}
      <Link className="text-sm text-blue-700 underline" href="/login">Back to sign in</Link>
    </section>
  );
}
