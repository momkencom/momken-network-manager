import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Momken Network Manager",
  description: "إدارة ومراقبة شبكات مزودي الإنترنت من منصة واحدة"
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ar" dir="rtl"><body>{children}</body></html>;
}
