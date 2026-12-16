import type { Metadata } from "next";
import { CodesPage } from "@/components/admin/pages/CodesPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Access codes · VK Watches Admin" };

export default function Page() {
  return <CodesPage />;
}
