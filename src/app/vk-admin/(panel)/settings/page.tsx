import type { Metadata } from "next";
import { SettingsPage } from "@/components/admin/pages/SettingsPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Settings · VK Watches Admin" };

export default function Page() {
  return <SettingsPage />;
}
