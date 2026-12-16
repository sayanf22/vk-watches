import {
  Boxes,
  History,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  Radio,
  ReceiptIndianRupee,
  Settings,
  Tags,
  Undo2,
  UserCheck,
  Users,
  Wallet,
  Warehouse,
  Watch,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/admin/db";

export const ADMIN_BASE = "/vk-admin";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  roles: Role[];
  group: "Control" | "Products & stock" | "Sales";
}

const ALL: Role[] = ["super", "staff", "accounts"];
const SUPER: Role[] = ["super"];
const STAFF: Role[] = ["super", "staff"];
const ACCOUNTS: Role[] = ["super", "accounts"];

export const NAV: NavItem[] = [
  { href: `${ADMIN_BASE}/home`, label: "Home", icon: LayoutDashboard, roles: ALL, group: "Control" },
  { href: `${ADMIN_BASE}/approvals`, label: "Approvals", icon: UserCheck, roles: SUPER, group: "Control" },
  { href: `${ADMIN_BASE}/online`, label: "Who's online", icon: Radio, roles: SUPER, group: "Control" },
  { href: `${ADMIN_BASE}/codes`, label: "Access codes", icon: KeyRound, roles: SUPER, group: "Control" },
  { href: `${ADMIN_BASE}/team`, label: "Team logins", icon: Users, roles: SUPER, group: "Control" },
  { href: `${ADMIN_BASE}/history`, label: "Login history", icon: History, roles: SUPER, group: "Control" },
  { href: `${ADMIN_BASE}/products`, label: "Products", icon: Watch, roles: STAFF, group: "Products & stock" },
  { href: `${ADMIN_BASE}/stock`, label: "Stock", icon: Boxes, roles: STAFF, group: "Products & stock" },
  { href: `${ADMIN_BASE}/warehouses`, label: "Warehouses", icon: Warehouse, roles: STAFF, group: "Products & stock" },
  { href: `${ADMIN_BASE}/categories`, label: "Categories & brands", icon: Tags, roles: STAFF, group: "Products & stock" },
  { href: `${ADMIN_BASE}/sales`, label: "Sales", icon: ReceiptIndianRupee, roles: ACCOUNTS, group: "Sales" },
  { href: `${ADMIN_BASE}/returns`, label: "Goods returns", icon: Undo2, roles: ACCOUNTS, group: "Sales" },
  { href: `${ADMIN_BASE}/payment-modes`, label: "Payment modes", icon: Wallet, roles: ACCOUNTS, group: "Sales" },
  { href: `${ADMIN_BASE}/settings`, label: "Settings", icon: Settings, roles: SUPER, group: "Control" },
  { href: `${ADMIN_BASE}/help`, label: "Help", icon: LifeBuoy, roles: ALL, group: "Control" },
];

export const navFor = (role: Role) => NAV.filter((n) => n.roles.includes(role));
export const canOpen = (role: Role, path: string) =>
  NAV.some((n) => n.roles.includes(role) && (path === n.href || path.startsWith(`${n.href}/`)));
