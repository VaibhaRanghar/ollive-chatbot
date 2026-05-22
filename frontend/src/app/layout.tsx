import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ollive AI Chat — Intelligent Conversations",
  description: "AI-powered chatbot with inference logging, analytics dashboard, and multi-provider support. Built for Ollive AI.",
  keywords: ["AI", "chatbot", "Ollive", "inference logging", "analytics"],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🫒</text></svg>" />
      </head>
      <body>{children}</body>
    </html>
  );
}
