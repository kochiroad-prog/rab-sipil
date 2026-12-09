import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "GoStruc — Estimasi RAB Konstruksi",
    template: "%s · GoStruc",
  },
  description:
    "GoStruc — platform estimasi RAB, AHSP, purchasing, dan manajemen proyek konstruksi & sipil.",
  applicationName: "GoStruc",
  appleWebApp: { title: "GoStruc", capable: true, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f1f2ee",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans text-slate-900">
        <div className="gs-backdrop" aria-hidden />
        {children}
      </body>
    </html>
  );
}
