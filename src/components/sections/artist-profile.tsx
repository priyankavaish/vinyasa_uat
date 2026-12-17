import Image from "@/components/editorial/image";
import FormattedText from "@/components/editorial/formatted-text";
import { Icon } from "@/components/ui/icon";
import { plainText } from "@/lib/editorial/text";
import type { ResidentArtist } from "@/lib/resident-artists";

const safeHref = /^(?:https?:\/\/|\/(?![/\\]))/i;

/** A resident artist's full profile: portrait, introduction, sections, artworks and links. */
export default function ArtistProfile({ artist, titleId }: { artist: ResidentArtist; titleId: string }) {
  const name = artist.profileName || artist.name;
  const role = artist.profileRole || artist.role;
  const portrait = artist.profileImage || artist.image;

  return (
    <article>
      <header className="grid items-center gap-6 bg-clay-surface px-5 py-7 sm:px-8 md:grid-cols-[3fr_2fr] md:gap-10">
        <div className="min-w-0">
          <h2 id={titleId} className="font-display text-4xl italic leading-tight text-clay-ink sm:text-5xl">
            <FormattedText value={name} links={false} />
          </h2>
          {role && <p className="mt-3 text-lg text-accent"><FormattedText value={role} /></p>}
          {artist.location && <p className="mt-2 text-sm text-foreground-soft"><FormattedText value={artist.location} /></p>}
        </div>
        {portrait && (
          <div className="relative aspect-[4/3] overflow-hidden rounded-bl-[2rem] rounded-tr-[2rem] bg-surface">
            <Image src={portrait} alt={plainText(name)} fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" />
          </div>
        )}
      </header>

      <div className="divide-y divide-line px-5 sm:px-8">
        {artist.sections.map((section, index) => (
          <section key={index} className="py-7 sm:py-9">
            <h3 className="font-display text-2xl italic leading-tight text-clay-ink sm:text-3xl"><FormattedText value={section.title} /></h3>
            {section.lead && <p className="mt-4 font-display text-xl italic text-accent"><FormattedText value={section.lead} /></p>}
            <div className="mt-4 space-y-4 leading-7 text-foreground-soft">
              {section.paragraphs.map((paragraph, i) => <p key={i} className="whitespace-pre-line"><FormattedText value={paragraph} /></p>)}
            </div>
            {section.artworks.some(work => work.image) && (
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                {section.artworks.filter(work => work.image).map((work, i) => (
                  <figure key={i}>
                    <div className="relative aspect-[4/3] bg-clay-surface">
                      <Image src={work.image} alt={work.caption || plainText(section.title)} fill sizes="(min-width: 640px) 40vw, 100vw" className="object-contain" />
                    </div>
                    {work.caption && <figcaption className="mt-2 text-sm text-foreground-soft"><FormattedText value={work.caption} /></figcaption>}
                  </figure>
                ))}
              </div>
            )}
            {section.links.some(link => safeHref.test(link.href)) && (
              <ul className="mt-6 space-y-3">
                {section.links.filter(link => safeHref.test(link.href)).map((link, i) => (
                  <li key={i}>
                    <a href={link.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 font-medium text-accent underline underline-offset-4">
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
