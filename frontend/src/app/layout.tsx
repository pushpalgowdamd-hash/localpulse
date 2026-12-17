import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { Navbar } from "@/components/Navbar";
import { PageTransition } from "@/components/PageTransition";
import { StarfieldBackground } from "@/components/StarfieldBackground";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "LOCALPULSE — Chapparakallu Live Stock & Market Analytics",
  description:
    "Live neighborhood inventory discovery, WhatsApp pickup reservations, and hyperlocal demand intelligence.",
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} dark`}>
      <body className="min-h-screen bg-[#050507] text-[#F4F4F5] font-sans antialiased selection:bg-[#F4F4F5] selection:text-[#050507]">
        <StarfieldBackground />
        <Providers>
          <div className="relative z-10 min-h-screen flex flex-col">
            <Navbar />
            <main className="relative flex-1">
              <PageTransition>{children}</PageTransition>
            </main>
          </div>
        </Providers>
      </body>
    </html>
  );
}
