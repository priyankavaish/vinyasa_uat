import { z } from "zod";

export const residentCohorts = [
  { id: "june-2026", title: "Resident Artists June 2026" },
  { id: "february-2026", title: "Resident Artists February 2026" },
  { id: "june-2025", title: "Resident Artists June 2025" },
] as const;

const text = (max: number) => z.string().trim().max(max);
const link = text(2000).refine(value => !value || /^(?:https?:\/\/[^/\s\\][^\s\\]*|\/(?![/\\])[^\s\\]*)$/i.test(value), "Enter a website URL or a local path.");

export const residentArtistInput = z.object({
  cohort: z.enum(["june-2026", "february-2026", "june-2025"]),
  name: text(160).min(1, "Enter the artist’s name."),
  role: text(200),
  location: text(200),
  image: link,
  profileImage: link,
  href: link,
  sections: z.array(z.object({
    title: text(200).min(1),
    lead: text(2000),
    paragraphs: z.array(text(8000)).max(45),
    artworks: z.array(z.object({ image: link, caption: text(300) })).max(25),
    links: z.array(z.object({ href: link, label: text(300) })).max(25),
  })).max(20),
});

export type ResidentArtistInput = z.infer<typeof residentArtistInput>;
export type ResidentArtist = ResidentArtistInput & {
  id: string;
  slug: string;
  profileName?: string;
  profileRole?: string;
};

export function artistHref(artist: ResidentArtist) {
  return artist.slug ? "/elemental/artists/" + artist.slug : artist.href;
}
