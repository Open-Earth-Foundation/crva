import "@open-earth-foundation/gds-tokens/css";
import "@open-earth-foundation/gds-tokens/fonts.css";
import "@open-earth-foundation/gds-react/styles.css";
import "./globals.css";

import type { Metadata } from "next";
import type { ReactNode } from "react";

import { currentAccount } from "@/lib/auth";

import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "CRVA · GCoM Digital Service",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const account = await currentAccount();
  return (
    <html lang="en" data-gds-tool="risk-assessment">
      <body>
        <Providers account={account}>{children}</Providers>
      </body>
    </html>
  );
}
