import type { Metadata } from "next";

import Providers from "./Providers";
import AppLayout from "../ui/AppLayout";
import { getCurrentUser } from "../../lib/auth";

import "./globals.css";

export const metadata: Metadata = {
  title: "Joey's Pizza",
  description: "Fresh pizza, made for you.",
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const user = await getCurrentUser().catch(() => null);
  const account = user ? { name: user.name, role: user.role } : null;

  return (
    <html lang="en">
      <body>
        <Providers accountName={account?.name ?? ""}>
          <AppLayout account={account}>{children}</AppLayout>
        </Providers>
      </body>
    </html>
  );
}
