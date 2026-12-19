import type { Metadata } from "next";
import { MoneyPage } from "@/components/admin/money/MoneyPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Money Manager · VK Watches Admin" };

export default function Page() {
  return <MoneyPage />;
}
