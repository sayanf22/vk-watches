import type { Metadata } from "next";
import { HelpPage } from "@/components/admin/pages/HelpPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Help · VK Watches Admin" };

export default function Page() {
  return <HelpPage />;
}
