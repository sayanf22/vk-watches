import type { Metadata } from "next";
import { OnlinePage } from "@/components/admin/pages/OnlinePage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Who's online · VK Watches Admin" };

export default function Page() {
  return <OnlinePage />;
}
