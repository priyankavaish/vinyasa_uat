import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Image from "@/components/editorial/image";
import FormattedText from "@/components/editorial/formatted-text";
import { Icon } from "@/components/ui/icon";
import { plainText } from "@/lib/editorial/text";
import { resolvePageHref } from "@/lib/page-routing";
import { getPageSettings } from "@/lib/page-routing-store";

import { getResidentArtists } from "@/lib/resident-artists-store";
const safeHref = /^(?:https?:\/\/|\/(?![/\\]))/i;

type Props = { params: Promise<{ slug: string }> };

export const revalidate = 300;

async function getArtist(slug: string) {
  const { artists } = await getResidentArtists();
  return artists.find(artist => artist.slug === slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const artist = await getArtist(slug);
  if (!artist) return {};
  const description = artist.sections[0]?.lead || artist.sections[0]?.paragraphs[0];
  return {
    title: plainText(artist.profileName || artist.name) + " | Elemental",
    description: description ? plainText(description).slice(0, 160) : undefined,
  };
}

export default async function ElementalArtistPage({ params }: Props) {
  const { slug } = await params;
  const [artist, settings] = await Promise.all([getArtist(slug), getPageSettings()]);
  if (!artist) notFound();
  const name = artist.profileName || artist.name;
  const role = artist.profileRole || artist.role;
  const portrait = artist.profileImage || artist.image;

  return (
    <article>
      <header className="texture-linen bg-clay-surface">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 pb-12 pt-24 sm:px-8 sm:pb-16 sm:pt-28 md:grid-cols-2 lg:gap-16">
          <div>
            <Link href={resolvePageHref("/elemental#resident-artists", settings)} className="inline-flex items-center gap-2 text-sm font-semibold text-accent underline underline-offset-4">
              <Icon name="arrow-forward-outline" size={16} className="rotate-180" />
              Back to resident artists
            </Link>
            <h1 className="mt-5 font-display text-5xl italic leading-tight text-clay-ink sm:text-6xl">
              <FormattedText value={name} links={false} />
            </h1>
            {role && <p className="mt-3 text-lg text-accent"><FormattedText value={role} /></p>}
            {artist.location && <p className="mt-2 text-sm text-foreground-soft"><FormattedText value={artist.location} /></p>}
          </div>
          {portrait && (
            <div className="relative aspect-[4/3] overflow-hidden rounded-bl-[2rem] rounded-tr-[2rem] bg-surface">
              <Image src={portrait} alt={name} fill priority sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
            </div>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-4xl divide-y divide-line px-5 sm:px-8">
        {artist.sections.map((section, index) => (
          <section key={index} className="py-9 sm:py-12">
            <h2 className="font-display text-3xl italic leading-tight text-clay-ink sm:text-4xl"><FormattedText value={section.title} /></h2>
            {section.lead && <p className="mt-4 font-display text-xl italic text-accent"><FormattedText value={section.lead} /></p>}
            <div className="mt-4 space-y-4 leading-7 text-foreground-soft">
              {section.paragraphs.map((paragraph, i) => <p key={i} className="whitespace-pre-line"><FormattedText value={paragraph} /></p>)}
            </div>
            {section.artworks.length > 0 && (
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                {section.artworks.filter(work => work.image).map((work, i) => (
                  <figure key={i}>
                    <div className="relative aspect-[4/3] bg-clay-surface">
                      <Image src={work.image} alt={work.caption || plainText(section.title)} fill sizes="(min-width: 640px) 50vw, 100vw" className="object-contain" />
                    </div>
                    {work.caption && <figcaption className="mt-2 text-sm text-foreground-soft"><FormattedText value={work.caption} /></figcaption>}
                  </figure>
                ))}
              </div>
            )}
            {section.links.length > 0 && (
              <ul className="mt-6 space-y-3">
                {section.links.filter(link => safeHref.test(link.href)).map((link, i) => (
                  <li key={i}>
                    <a href={link.href} className="inline-flex items-center gap-2 font-medium text-accent underline underline-offset-4">
                      <FormattedText value={link.label} links={false} />
                      <Icon name="arrow-forward-outline" size={16} className="shrink-0" />
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </article>
  );
}
