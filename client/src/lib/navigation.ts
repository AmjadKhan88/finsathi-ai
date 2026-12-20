import {
  ArrowLeftRight,
  Bot,
  Building2,
  FileUp,
  ChartNoAxesCombined,
  LayoutDashboard,
  Settings,
  Wallet,
} from "lucide-react";
import type { NavItem, RoadmapItem } from "@/types/navigation";

/**
 * Primary in-app navigation shared by the desktop sidebar and mobile drawer.
 */
export const navItems: NavItem[] = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: LayoutDashboard,
    description: "Backend-calculated income, expenses, balance and cash flow",
  },
  {
    label: "Transactions",
    href: "/transactions",
    icon: ArrowLeftRight,
    description: "Record and manage income and expenses in PKR",
  },
  {
    label: "Budgets",
    href: "/budgets",
    icon: Wallet,
    description: "Monthly category limits and progress",
  },
  {
    label: "Import Center",
    href: "/imports",
    icon: FileUp,
    description: "Import CSV and PDF statements with preview and confirmation",
  },
  {
    label: "AI Financial Agent",
    href: "/ai-agent",
    icon: Bot,
    description: "Ask questions in English or Urdu",
  },
  {
    label: "Business Finance",
    href: "/business",
    icon: Building2,
    description: "Business cash flow, invoices and payments",
  },
  {
    label: "Reports",
    href: "/reports",
    icon: ChartNoAxesCombined,
    description: "Monthly financial reports and CSV downloads",
  },
  {
    label: "Settings",
    href: "/settings",
    icon: Settings,
    description: "Account, workspace, language and system status",
  },
];

/** Milestones shown on the landing page. Reflects real progress honestly. */
export const roadmap: RoadmapItem[] = [
  {
    milestone: "M1",
    title: "Foundation",
    description:
      "Next.js and Express apps, PKR minor-unit money helpers, API envelope, health check and test setup.",
    status: "done",
  },
  {
    milestone: "M2",
    title: "Accounts & workspaces",
    description:
      "Email registration, secure sessions with rotating refresh tokens, and personal and business workspaces.",
    status: "done",
  },
  {
    milestone: "M3",
    title: "Transactions & dashboard",
    description:
      "Create, edit, filter and delete transactions in PKR, with monthly income, expenses, balance, savings rate and category breakdowns calculated by the backend.",
    status: "done",
  },
  {
    milestone: "M4",
    title: "Budgets & statement imports",
    description:
      "Set monthly category budgets, upload CSV and PDF statements, review possible duplicates, then confirm before saving.",
    status: "done",
  },
  {
    milestone: "M5",
    title: "Agentic AI assistant",
    description:
      "A server-side agent that answers with read-only financial tools and shows its work in English or Urdu.",
    status: "done",
  },
  {
    milestone: "M6",
    title: "Business finance & reports",
    description:
      "Track business invoices and payments, explore cash flow, and download monthly reports.",
    status: "done",
  },
];
