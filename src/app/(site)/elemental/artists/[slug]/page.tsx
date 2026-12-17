import { permanentRedirect } from "next/navigation";
import { resolvePageHref } from "@/lib/page-routing";
import { getPageSettings } from "@/lib/page-routing-store";

// Artist profiles now open as a dialog on the Elemental page. Old profile links land there with the profile open.
export default async function ElementalArtistPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const settings = await getPageSettings();
  permanentRedirect(resolvePageHref("/elemental", settings) + "#artist-" + encodeURIComponent(slug));
}
