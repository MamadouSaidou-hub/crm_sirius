import {
  Building2,
  Calculator,
  CalendarClock,
  Banknote,
  CheckSquare,
  Contact,
  KanbanSquare,
  LayoutDashboard,
  Percent,
  Settings,
  ShieldCheck,
  Target,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import type { UserRole } from "@/lib/types";

export type NavBadgeKind = "pending-renewals";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Roles allowed to see this item; undefined means everyone. */
  roles?: UserRole[];
  /** Match nested routes (e.g. /prospects/123) for active state. */
  matchNested?: boolean;
  /** Dynamic counter shown next to the label (fetched client-side). */
  badge?: NavBadgeKind;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Tableau de bord", href: "/dashboard", icon: LayoutDashboard },
  {
    label: "Prospects",
    href: "/prospects",
    icon: Users,
    matchNested: true,
  },
  { label: "Pipeline", href: "/prospects/kanban", icon: KanbanSquare },
  {
    label: "Clients",
    href: "/clients",
    icon: Contact,
    roles: ["super_admin", "admin", "gestionnaire"],
    matchNested: true,
  },
  {
    label: "Polices",
    href: "/policies",
    icon: ShieldCheck,
    roles: ["super_admin", "admin", "gestionnaire"],
  },
  {
    label: "Renouvellements",
    href: "/renewals",
    icon: CalendarClock,
    badge: "pending-renewals",
  },
  { label: "Nouvelle simulation", href: "/simulation", icon: Calculator },
  { label: "Tâches", href: "/tasks", icon: CheckSquare },
  { label: "Objectifs", href: "/performance", icon: Target },
  { label: "Paie", href: "/payroll", icon: Banknote },
  {
    label: "Conventions & taux",
    href: "/commissions",
    icon: Percent,
    roles: ["super_admin", "admin"],
  },
  {
    label: "Équipe",
    href: "/users",
    icon: UsersRound,
    roles: ["super_admin", "admin", "manager"],
  },
  {
    label: "Compagnies",
    href: "/partners",
    icon: Building2,
    roles: ["super_admin", "admin"],
  },
  { label: "Paramètres", href: "/settings", icon: Settings },
];

export { Settings as SettingsIcon };
