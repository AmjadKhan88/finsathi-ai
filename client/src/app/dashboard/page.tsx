import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard/DashboardView";

export const metadata: Metadata = {
  title: "Dashboard",
  description:
    "Recorded PKR income, expenses, balance, savings rate and cash flow calculated by the FinSathi backend.",
};

export default function DashboardPage() {
  return <DashboardView />;
}
