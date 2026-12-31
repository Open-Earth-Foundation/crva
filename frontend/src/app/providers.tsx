"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";

import { AccountContext, type Account } from "@/components/account";
import { i18n } from "@/i18n";

export function Providers({ children, account }: { children: ReactNode; account: Account | null }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <AccountContext.Provider value={account}>{children}</AccountContext.Provider>
      </QueryClientProvider>
    </I18nextProvider>
  );
}
