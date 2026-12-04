"use client";

import { useLinkStatus } from "next/link";

export default function CheckoutLinkStatus({ label, pendingLabel }) {
  const { pending } = useLinkStatus();
  return <span aria-live="polite">{pending ? pendingLabel : label}</span>;
}
