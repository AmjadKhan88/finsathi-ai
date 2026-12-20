import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = {
  title: "Create account",
  description:
    "Create your FinSathi AI account to track income, expenses and budgets in PKR with an AI money companion.",
};

export default function RegisterPage() {
  return <RegisterForm />;
}
