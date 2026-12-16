import type { Metadata } from "next";
import { HistoryPage } from "@/components/admin/pages/HistoryPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Login history · VK Watches Admin" };

export default function Page() {
  return <HistoryPage />;
}
