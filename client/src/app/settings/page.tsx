import type { Metadata } from "next";
import { SettingsView } from "@/components/settings/SettingsView";

export const metadata: Metadata = {
  title: "Settings",
  description: "Manage your FinSathi AI workspace preferences and check the API system status.",
};

export default function SettingsPage() {
  return <SettingsView />;
}
