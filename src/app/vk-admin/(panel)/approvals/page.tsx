import type { Metadata } from "next";
import { ApprovalsPage } from "@/components/admin/pages/ApprovalsPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Approvals · VK Watches Admin" };

export default function Page() {
  return <ApprovalsPage />;
}
