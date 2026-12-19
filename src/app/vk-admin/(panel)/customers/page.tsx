import type { Metadata } from "next";
import { CustomersPage } from "@/components/admin/pages/CustomersPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Customers · VK Watches Admin" };

export default function Page() {
  return <CustomersPage />;
}
