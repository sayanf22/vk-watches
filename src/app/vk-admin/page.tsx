import type { Metadata } from "next";
import { AdminLogin } from "@/components/admin/AdminLogin";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Sign in · VK Watches" };

export default function AdminLoginPage() {
  return <AdminLogin />;
}
