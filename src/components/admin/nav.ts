import {
  Boxes,
  History,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  PiggyBank,
  Radio,
  ReceiptIndianRupee,
  Settings,
  Tags,
  Undo2,
  Users,
  UsersRound,
  Wallet,
  Warehouse,
  Watch,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/admin/db";

export const ADMIN_BASE = "/vk-admin";

export type NavGroup = "Control" | "Products & stock" | "Sales & money";
export const NAV_GROUPS: NavGroup[] = ["Control", "Sales & money", "Products & stock"];

export interface NavItem {
  href: string;
  label: string;
  /** Short label for the phone's bottom bar. */
  short: string;
  icon: LucideIcon;
  roles: Role[];
  group: NavGroup;
}

const ALL: Role[] = ["super", "staff", "accounts"];
const SUPER: Role[] = ["super"];
const STAFF: Role[] = ["super", "staff"];
const ACCOUNTS: Role[] = ["super", "accounts"];

export const NAV: NavItem[] = [
  { href: `${ADMIN_BASE}/home`, label: "Home", short: "Home", icon: LayoutDashboard, roles: ALL, group: "Control" },
  { href: `${ADMIN_BASE}/online`, label: "Who's online", short: "Online", icon: Radio, roles: SUPER, group: "Control" },
  { href: `${ADMIN_BASE}/codes`, label: "Access codes", short: "Codes", icon: KeyRound, roles: SUPER, group: "Control" },
  { href: `${ADMIN_BASE}/team`, label: "Team logins", short: "Team", icon: Users, roles: SUPER, group: "Control" },
  { href: `${ADMIN_BASE}/history`, label: "Login history", short: "History", icon: History, roles: SUPER, group: "Control" },
  { href: `${ADMIN_BASE}/settings`, label: "Settings", short: "Settings", icon: Settings, roles: SUPER, group: "Control" },
  { href: `${ADMIN_BASE}/help`, label: "Help", short: "Help", icon: LifeBuoy, roles: ALL, group: "Control" },
  { href: `${ADMIN_BASE}/sales`, label: "Sales", short: "Sales", icon: ReceiptIndianRupee, roles: ACCOUNTS, group: "Sales & money" },
  { href: `${ADMIN_BASE}/customers`, label: "Customers", short: "Customers", icon: UsersRound, roles: ACCOUNTS, group: "Sales & money" },
  { href: `${ADMIN_BASE}/returns`, label: "Goods returns", short: "Returns", icon: Undo2, roles: ACCOUNTS, group: "Sales & money" },
  { href: `${ADMIN_BASE}/money`, label: "Money Manager", short: "Money", icon: PiggyBank, roles: ACCOUNTS, group: "Sales & money" },
  { href: `${ADMIN_BASE}/payment-modes`, label: "Payment modes", short: "Payments", icon: Wallet, roles: ACCOUNTS, group: "Sales & money" },
  { href: `${ADMIN_BASE}/products`, label: "Products", short: "Products", icon: Watch, roles: STAFF, group: "Products & stock" },
  { href: `${ADMIN_BASE}/stock`, label: "Stock", short: "Stock", icon: Boxes, roles: STAFF, group: "Products & stock" },
  { href: `${ADMIN_BASE}/warehouses`, label: "Warehouses", short: "Warehouses", icon: Warehouse, roles: STAFF, group: "Products & stock" },
  { href: `${ADMIN_BASE}/categories`, label: "Categories & brands", short: "Brands", icon: Tags, roles: STAFF, group: "Products & stock" },
];

export const navFor = (role: Role) => NAV.filter((n) => n.roles.includes(role));
export const canOpen = (role: Role, path: string) =>
  NAV.some((n) => n.roles.includes(role) && (path === n.href || path.startsWith(`${n.href}/`)));

/** The four most-used pages per role, shown in the phone's bottom bar. The rest sit under "More". */
export const BOTTOM: Record<Role, string[]> = {
  super: ["home", "sales", "customers", "money"],
  accounts: ["home", "sales", "customers", "money"],
  staff: ["home", "products", "stock", "categories"],
};
