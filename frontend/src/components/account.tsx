"use client";

import { createContext, useContext } from "react";

export interface Account {
  name: string | null;
  email: string | null;
}

/** The signed-in user, or null when sign-in is off. Set once by the root layout. */
export const AccountContext = createContext<Account | null>(null);

export const useAccount = (): Account | null => useContext(AccountContext);
