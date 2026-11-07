import type { Metadata } from "next";
import { Fraunces, JetBrains_Mono } from "next/font/google";
import "leaflet/dist/leaflet.css";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-fraunces",
  style: ["normal", "italic"],
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
});

export const metadata: Metadata = {
  title: "Camac — Exposed cameras, mapped",
  description:
    "A field guide to what is already publicly indexed: OSINT mapping of exposed IP cameras in France. Public sources or a fictitious lab dataset. No device is accessed by this tool.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${fraunces.variable} ${jetbrains.variable}`}>
      <head>
        {/* General Sans — not on Google Fonts, served by Fontshare */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600,700&display=swap"
        />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
