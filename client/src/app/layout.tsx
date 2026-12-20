import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SessionProvider } from "@/context/SessionProvider";
import { ToastProvider } from "@/context/ToastProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "FinSathi AI — Your Money. Your Intelligence. Your Control.",
    template: "%s · FinSathi AI",
  },
  description:
    "FinSathi AI is an agentic financial assistant for Pakistani individuals and small businesses: track income and expenses in PKR, import CSV and PDF statements, manage monthly budgets, and ask explainable questions in English or Urdu.",
  applicationName: "FinSathi AI",
  keywords: [
    "FinSathi AI",
    "personal finance Pakistan",
    "PKR budget tracker",
    "AI financial assistant",
    "Urdu finance assistant",
    "small business finance",
  ],
};

export const viewport: Viewport = {
  themeColor: "#059669",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-slate-50 text-slate-900 antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-emerald-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
        >
          Skip to main content
        </a>
        <ToastProvider><SessionProvider>{children}</SessionProvider></ToastProvider>
      </body>
    </html>
  );
}
