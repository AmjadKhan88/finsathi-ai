import type { Metadata } from "next";
import { ReportsView } from "@/components/analytics/ReportsView";

export const metadata: Metadata = { title: "Financial reports" };
export default function ReportsPage() { return <ReportsView />; }
