import type { Metadata } from "next";
import { TransactionsView } from "@/components/transactions/TransactionsView";

export const metadata: Metadata = {
  title: "Transactions",
  description:
    "Record, search, filter and manage PKR income and expenses in your FinSathi AI workspaces.",
};

export default function TransactionsPage() {
  return <TransactionsView />;
}
