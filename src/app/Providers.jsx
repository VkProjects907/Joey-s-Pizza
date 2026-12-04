"use client";

import StoreProvider from "./StoreProvider";

export default function Providers({ children, accountName }) {
  return <StoreProvider accountName={accountName}>{children}</StoreProvider>;
}
