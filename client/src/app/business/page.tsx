import type { Metadata } from "next";
import { BusinessView } from "@/components/business/BusinessView";

export const metadata: Metadata = {
  title: "Business",
  description:
    "View business revenue, expenses, cash flow, invoices and payments.",
};

export default function BusinessPage() {
  return <BusinessView />;
}
