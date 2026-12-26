import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
  weight: ["500", "600", "700", "800"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const title = "Abacus Pricing Calculator (Pilot) | St. Louis Creations";
const description =
  "Free pricing calculator for 3D printing and laser engraving jobs. Price single parts or full plates with real per-order fees, shipping, scrap, labor, overhead and bulk tiers. Runs entirely in your browser.";

export const metadata: Metadata = {
  title,
  description,
  metadataBase: new URL("https://abacus.stlouiscreations.com"),
  alternates: { canonical: "/" },
  icons: { icon: "/brand/logo.png", apple: "/brand/logo.png" },
  openGraph: {
    type: "website",
    siteName: "St. Louis Creations",
    title,
    description,
    locale: "en_US",
    images: [{ url: "/brand/logo.png", width: 2000, height: 2000, alt: "St. Louis Creations logo" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#2563EB",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="scroll-smooth">
      <body className={`${jakarta.variable} ${inter.variable} font-body antialiased bg-background text-text`}>
        {children}
      </body>
    </html>
  );
}
