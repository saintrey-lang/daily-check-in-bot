import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Golden Spatula | Prismatic Tour Command Center",
  description: "Manage Prismatic Tour check-ins, community activity, and Golden Spatula reports.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
