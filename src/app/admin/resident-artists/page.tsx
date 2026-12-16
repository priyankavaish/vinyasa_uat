import { redirect } from "next/navigation";
import ResidentArtistsManager from "@/components/admin/resident-artists-manager";
import { getSessionUser } from "@/lib/auth-server";
import { hasDb } from "@/lib/db";
import { readResidentArtists } from "@/lib/resident-artists-store";

export const dynamic = "force-dynamic";

export default async function ResidentArtistsAdminPage() {
  if (!await getSessionUser()) redirect("/admin/login");
  if (!hasDb()) return <p className="text-sm text-foreground-soft">Database not configured.</p>;
  return <ResidentArtistsManager initial={await readResidentArtists()} />;
}
