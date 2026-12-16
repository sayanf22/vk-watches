import type { Metadata } from "next";
import { PaymentModesPage } from "@/components/admin/pages/ListsPages";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Payment modes · VK Watches Admin" };

export default function Page() {
  return <PaymentModesPage />;
}
