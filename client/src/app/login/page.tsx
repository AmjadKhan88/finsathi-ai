import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Sign in to FinSathi AI to see your PKR budgets, spending and money insights.",
};

export default function LoginPage() {
  return <LoginForm />;
}
