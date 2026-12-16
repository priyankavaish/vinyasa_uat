import "server-only";
import { unstable_cache } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { getDb, hasDb } from "@/lib/db";
import { siteContent } from "@/lib/db/schema";
import { getEditorial } from "@/lib/editorial/server";
import { plainText } from "@/lib/editorial/text";
import { june2026Artists, february2026Artists, june2025Artists } from "@/lib/editorial/defaults/elemental";
import { elementalArtistProfiles } from "@/lib/editorial/defaults/elemental-artist-profiles";
import { residentCohorts, type ResidentArtist, type ResidentArtistInput } from "./resident-artists";

const key = "elemental:resident-artists";
const cohortDefaults = [june2026Artists, february2026Artists, june2025Artists];
type Directory = { revision: string; artists: ResidentArtist[] };

async function loadLegacyArtists(): Promise<Directory> {
  const [cohorts, profiles] = await Promise.all([
    Promise.all(residentCohorts.map(({ id }, index) => getEditorial("app/(site)/elemental/" + id, cohortDefaults[index]))),
    getEditorial("app/(site)/elemental/artist-profiles", elementalArtistProfiles),
  ]);
  const profilesBySlug = new Map(profiles.map(profile => [profile.slug, profile]));
  const usedSlugs = new Set<string>();
  const artists = cohorts.flatMap((cohort, index) => cohort.map((artist, position): ResidentArtist => {
    const href = artist.href ?? "";
    const match = href.trim().split(/[?#]/, 1)[0].match(/^(?:https?:\/\/(?:www\.)?vinyasa\.earth)?\/(?:elemental\/(?:artists\/)?)?([a-z0-9-]+)\/?$/i);
    const profile = match ? profilesBySlug.get(match[1]) : undefined;
    const slug = profile && !usedSlugs.has(profile.slug) ? profile.slug : "";
    if (slug) usedSlugs.add(slug);
    return {
      id: residentCohorts[index].id + "-" + position,
      cohort: residentCohorts[index].id,
      slug,
      name: artist.name,
      role: artist.role,
      image: artist.image,
      href,
      location: profile?.location ?? "",
      profileImage: profile?.image ?? "",
      sections: profile?.sections ?? [],
      ...(profile && { profileName: profile.name, profileRole: profile.role }),
    };
  }));
  return { revision: "", artists };
}

export async function readResidentArtists(): Promise<Directory> {
  if (hasDb()) {
    const [row] = await getDb().select({ value: siteContent.value }).from(siteContent).where(eq(siteContent.key, key));
    if (row) return row.value as Directory;
  }
  return loadLegacyArtists();
}

export const getResidentArtists = unstable_cache(readResidentArtists, ["elemental:resident-artists:v1"], { tags: ["content"] });

export async function writeResidentArtist(revision: string, id: string, input: ResidentArtistInput | null) {
  const current = await readResidentArtists();
  if (current.revision !== revision) throw new Error("The artist list changed. Reload it and try again.");
  const previous = current.artists.find(artist => artist.id === id);
  if (id && !previous) throw new Error("This artist no longer exists.");

  let artists = current.artists;
  if (input) {
    const base = plainText(input.name).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80).replace(/-$/, "") || "artist";
    const used = new Set(artists.filter(artist => artist.id !== id).map(artist => artist.slug));
    let slug = previous?.slug || base;
    for (let suffix = 2; used.has(slug); suffix++) slug = base + "-" + suffix;
    const artist: ResidentArtist = { ...input, id: previous?.id ?? crypto.randomUUID(), slug };
    if (previous?.profileName && input.name === previous.name) artist.profileName = previous.profileName;
    if (previous?.profileRole && input.role === previous.role) artist.profileRole = previous.profileRole;
    artists = previous ? artists.map(entry => entry.id === id ? artist : entry) : [...artists, artist];
  } else {
    artists = artists.filter(artist => artist.id !== id);
  }

  const updated = { revision: crypto.randomUUID(), artists };
  const db = getDb();
  const rows = revision
    ? await db.update(siteContent).set({ value: updated, updatedAt: new Date() })
      .where(and(eq(siteContent.key, key), sql`${siteContent.value}->>'revision' = ${revision}`)).returning({ key: siteContent.key })
    : await db.insert(siteContent).values({ key, value: updated })
      .onConflictDoNothing().returning({ key: siteContent.key });
  if (!rows.length) throw new Error("The artist list changed. Reload it and try again.");
  return updated;
}
