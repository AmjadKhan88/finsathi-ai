import type { Metadata } from "next";
import { AiAgentView } from "@/components/ai/AiAgentView";

export const metadata: Metadata = {
  title: "AI Agent",
  description:
    "Ask FinSathi AI about your recorded spending, budgets and savings.",
};

export default function AiAgentPage() {
  return <AiAgentView />;
}
