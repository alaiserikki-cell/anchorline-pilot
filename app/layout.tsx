import "./globals.css";
import type { ReactNode } from "react";

export const metadata = { title: "Anchorline Pilot", description: "News-driven paper-trading pilot for Anchorline Capital" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="top">
          <span className="brand"><i />Anchorline Capital · News-Driven Pilot</span>
          <nav>
            <a href="/">Overview</a>
            <a href="/karthik">Karthik (full)</a>
            <a href="/family/1">Family view</a>
            <a href="/anand">Mr Anand (summary)</a>
            <a href="/settings">Email settings</a>
            <a href="/about">About</a>
          </nav>
          <span className="tag">Paper account · no real money</span>
        </header>
        <main>{children}</main>
        <footer>Learning exercise. Prices are real, money is not. Nothing here is investment advice.</footer>
      </body>
    </html>
  );
}
