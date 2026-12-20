import type { Route } from "next";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  href: Route;
  icon: LucideIcon;
  description: string;
  /** True while the page still shows fictional sample data rather than real API data. */
  preview?: boolean;
}

export interface RoadmapItem {
  milestone: string;
  title: string;
  description: string;
  status: "done" | "next" | "planned";
}
