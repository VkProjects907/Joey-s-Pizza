"use client";

import { useState } from "react";
import { Provider } from "react-redux";
import { makeStore } from "../store";

export default function StoreProvider({ children, accountName }) {
  const [{ store, serverState }] = useState(() => {
    const store = makeStore(accountName);
    return { store, serverState: store.getState() };
  });

  return <Provider store={store} serverState={serverState}>{children}</Provider>;
}
