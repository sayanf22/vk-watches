import type { Metadata } from "next";
import { HomePage } from "@/components/admin/pages/HomePage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Home · VK Watches Admin" };

export default function Page() {
  return <HomePage />;
}
