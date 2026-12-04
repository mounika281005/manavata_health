import type { Metadata } from "next";
import "./globals.css";
import "leaflet/dist/leaflet.css";
import { AppShell } from "@/components/app-shell";
import { DemoModeProvider } from "@/services/demo/demo-mode";

export const metadata: Metadata = {
  title: "Manavata Health | Community Impact Management",
  description: "Health services and community impact management for Manavata.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><DemoModeProvider><AppShell>{children}</AppShell></DemoModeProvider></body></html>;
}
