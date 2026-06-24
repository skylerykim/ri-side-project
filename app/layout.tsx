import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "BLISS Validation Portal",
  description:
    "Retrieve analytical data from BLISS, apply the validated predictive model and local specification criteria, and get a clear pass/fail determination.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
