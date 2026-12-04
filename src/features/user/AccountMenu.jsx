"use client";

import Link from "next/link";
import { useState } from "react";
import { useDispatch } from "react-redux";
import { clearAddress, updateName } from "./userSlice";
import { clearCart } from "../cart/cartSlice";
import { clearGuestContact } from "../../utils/guestContact";

export default function AccountMenu({ user }) {
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const dispatch = useDispatch();

  async function handleLogout() {
    if (signingOut) return;
    setSigningOut(true);
    setError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error("Could not sign out.");
      dispatch(updateName(""));
      dispatch(clearCart());
      dispatch(clearAddress());
      clearGuestContact();
      window.location.replace("/");
    } catch {
      setError("Could not sign out. Try again.");
      setSigningOut(false);
    }
  }

  return (
    <div className="flex shrink-0 items-center gap-1 text-xs tracking-normal sm:gap-2">
      {user ? (
        <>
          <Link href="/account" className="rounded-lg px-2.5 py-2 font-medium text-stone-700 hover:bg-stone-100">Account</Link>
          {user.role === "admin" && <Link href="/admin" className="rounded-lg px-2.5 py-2 font-medium text-stone-700 hover:bg-stone-100">Admin</Link>}
          <button type="button" className="rounded-lg border border-stone-300 px-2.5 py-2 font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-60" onClick={handleLogout} disabled={signingOut}>
            {signingOut ? "Signing out…" : "Sign out"}
          </button>
          {error && <p role="alert" className="absolute right-3 top-full rounded-md bg-red-100 p-2 text-red-800">{error}</p>}
        </>
      ) : (
        <>
          <Link href="/login" className="rounded-lg px-2.5 py-2 font-medium text-stone-700 hover:bg-stone-100">Sign in</Link>
          <Link href="/signup" className="whitespace-nowrap rounded-lg bg-stone-900 px-2.5 py-2 font-medium text-white hover:bg-stone-700">Create account</Link>
        </>
      )}
    </div>
  );
}
