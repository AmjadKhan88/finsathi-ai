import type { Metadata } from "next";
import { ImportsView } from "@/components/imports/ImportsView";

export const metadata: Metadata = {
  title: "Import Center",
  description:
    "Import CSV and PDF bank or wallet statements into FinSathi AI with duplicate checks and row-by-row review.",
};

export default function ImportsPage() {
  return <ImportsView />;
}
