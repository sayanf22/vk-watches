import type { Metadata } from "next";
import { TeamPage } from "@/components/admin/pages/TeamPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Team logins · VK Watches Admin" };

export default function Page() {
  return <TeamPage />;
}
