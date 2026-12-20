import type { Metadata } from "next";
import { BudgetsView } from "@/components/budgets/BudgetsView";

export const metadata: Metadata = {
  title: "Budgets",
  description: "Manage monthly PKR category budgets and track progress.",
};

export default function BudgetsPage() {
  return <BudgetsView />;
}
