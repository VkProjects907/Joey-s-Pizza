import { configureStore } from "@reduxjs/toolkit";

import cartReducer from "./features/cart/cartSlice";
import userReducer from "./features/user/userSlice";

export const makeStore = (accountName = "") => {
  return configureStore({
    preloadedState: { user: { ...userReducer(undefined, { type: "init" }), username: accountName } },
    reducer: {
      cart: cartReducer,
      user: userReducer,
    },
  });
};
