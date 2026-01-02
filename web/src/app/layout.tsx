import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Biz-in-a-Box",
  description: "Your AI-powered business operating system",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen">
        {children}
      </body>
    </html>
  );
}

