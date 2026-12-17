import type { Metadata } from "next";
import Link from "next/link";
import Image from "@/components/editorial/image";
import FormattedText from "@/components/editorial/formatted-text";
import ElementalApplicationDialog, { ElementalApplicationTrigger } from "@/components/forms/elemental-application-dialog";
import ResidencyApplicationForm from "@/components/forms/residency-application-form";
import FamilyBookshelf from "@/components/sections/family-bookshelf";
import ResidentArtistsCarousel from "@/components/sections/resident-artists-carousel";
import { Icon } from "@/components/ui/icon";
import SectionEyebrow from "@/components/ui/section-eyebrow";
import { defaults } from "@/lib/editorial/defaults/elemental";
import ArtistProfile from "@/components/sections/artist-profile";
import ArtistProfileDialog, { ArtistProfileButton, ArtistProfileFromAddress } from "@/components/sections/artist-profile-dialog";
import { residentCohorts, type ResidentArtist } from "@/lib/resident-artists";
import { getResidentArtists } from "@/lib/resident-artists-store";
import { pageSeoMetadata } from "@/lib/editorial/seo";
import { getEditorial } from "@/lib/editorial/server";
import { resolvePageHref } from "@/lib/page-routing";
import { getPageSettings } from "@/lib/page-routing-store";

const scope = "app/(site)/elemental/page";
const sectionClass = "mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20";
const headingClass = "font-display text-3xl italic leading-tight sm:text-4xl";

type Copy = { paragraphs: string[]; highlights: string[] };

export const revalidate = 300;

export async function generateMetadata(): Promise<Metadata> {
  const { seo } = await getEditorial(scope, defaults);
  return pageSeoMetadata(seo, defaults.seo);
}

function ApplyNowButton() {
  return (
    <ElementalApplicationTrigger>
      <span className="inline-flex items-center gap-2">
        Apply now
        <span className="arrow-nudge" aria-hidden="true"><Icon name="arrow-forward-outline" size={16} /></span>
      </span>
    </ElementalApplicationTrigger>
  );
}

function SectionCopy({ paragraphs, highlights }: Copy) {
  return (
    <div className="mt-4 space-y-3 leading-7 text-foreground-soft">
      {paragraphs.map((text, index) => <p key={index}><FormattedText value={text} /></p>)}
      {highlights.length > 0 && (
        <ul className="list-disc space-y-2 pl-5 marker:text-accent">
          {highlights.map((text, index) => <li key={index}><FormattedText value={text} /></li>)}
        </ul>
      )}
    </div>
  );
}

function ArtistCard({ artist }: { artist: ResidentArtist }) {
  const href = artist.href;
  return (
    <div className="flex h-36 items-start gap-4 overflow-hidden border border-line bg-surface p-4">
      {artist.image && (
        <div className="relative size-20 shrink-0 overflow-hidden bg-clay-surface">
          <Image src={artist.image} alt="" fill sizes="80px" className="object-cover" />
        </div>
      )}
      <div className="min-w-0">
        <h3 className="truncate font-display text-xl italic"><FormattedText value={artist.name} links={false} /></h3>
        <p className="mt-1 line-clamp-2 text-sm text-foreground-soft"><FormattedText value={artist.role} /></p>
        {artist.slug ? (
          <ArtistProfileButton slug={artist.slug}>View artist profile<span className="sr-only">: <FormattedText value={artist.name} links={false} /></span></ArtistProfileButton>
        ) : href && /^(?:https?:\/\/|\/(?![/\\]))/i.test(href) && (
          <a href={href} className="mt-2 inline-block text-sm text-accent underline">View artist profile<span className="sr-only">: <FormattedText value={artist.name} links={false} /></span></a>
        )}
      </div>
    </div>
  );
}

export default async function ElementalPage() {
  const [content, directory, pageSettings] = await Promise.all([
    getEditorial(scope, defaults),
    getResidentArtists(),
    getPageSettings(),
  ]);
  const { hero, introduction, application, alumni } = content;
  const cohorts = residentCohorts.map(({ id, title }) => ({
    title,
    artists: directory.artists.filter(artist => artist.cohort === id),
  }));

  return (
    <div>
      <section className="texture-linen bg-clay-surface">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-14 pt-24 sm:px-8 sm:pb-20 sm:pt-32 lg:grid-cols-2">
          <div>
            <SectionEyebrow icon="leaf-outline"><FormattedText value={hero.eyebrow} /></SectionEyebrow>
            <h1 className="mt-4 font-display text-5xl italic leading-[1.04] text-clay-ink sm:text-6xl"><FormattedText value={hero.title} /></h1>
            <p className="mt-5 font-medium text-clay-ink">Programme · <FormattedText value={hero.duration} /><br /><FormattedText value={hero.location} /></p>
            <p className="mt-5 text-sm font-semibold uppercase tracking-[0.15em] text-accent"><FormattedText value={hero.theme} /></p>
            <p className="mt-2 max-w-lg leading-7 text-foreground-soft"><FormattedText value={hero.introduction} /></p>
            <blockquote className="mt-4 font-display text-xl italic text-clay-ink"><FormattedText value={hero.quote} /></blockquote>
            <div className="mt-7 flex flex-wrap gap-3">
              <ApplyNowButton />
              <Link href={resolvePageHref("/contact#contact-form", pageSettings)} className="btn btn-outline">Contact enquiry</Link>
            </div>
          </div>
          {hero.image && (
            <div className="relative aspect-[5/4] bg-surface">
              <Image src={hero.image} alt="Artists taking part in a movement session in the Himalayas" fill priority sizes="(min-width: 1024px) 50vw, 100vw" className="object-cover" />
            </div>
          )}
        </div>
      </section>

      <section id="elemental-introduction" aria-labelledby="elemental-intro-title" className={sectionClass + " grid scroll-mt-24 items-center gap-8 md:grid-cols-2 lg:gap-16"}>
        <div className="md:col-start-2 md:row-start-1">
          <h2 id="elemental-intro-title" className={headingClass}><FormattedText value={introduction.title} /></h2>
          <blockquote className="mt-4 font-display text-xl italic text-accent"><FormattedText value={introduction.quote} /></blockquote>
          <SectionCopy paragraphs={introduction.paragraphs} highlights={[]} />
        </div>
        <aside aria-labelledby="elemental-alumni-title" className="md:col-start-1 md:row-start-1">
          {alumni.image && (
            <div className="relative aspect-[3/2] overflow-hidden rounded-bl-[2rem] rounded-tr-[2rem]">
              <Image src={alumni.image} alt="Past Elemental residents" fill sizes="(min-width: 768px) 50vw, 100vw" className="object-cover" />
            </div>
          )}
          <h3 id="elemental-alumni-title" className="mt-5 font-display text-2xl italic">From past artists</h3>
          <blockquote className="mt-2 font-display text-xl italic text-accent"><FormattedText value={alumni.quote} /></blockquote>
        </aside>
      </section>

      <section className="texture-linen bg-secondary-surface">
        <div className={sectionClass}>
          <div className="divide-y divide-line border-y border-line">
            {content.residency.map((item, index) => (
              <article key={index} className={
                item.image
                  ? "grid items-center gap-6 py-7 md:gap-10 md:py-10 lg:gap-16 " +
                    (item.title === "Residency Structure"
                      ? "md:grid-cols-[3fr_2fr] md:[&>div:first-child]:order-last"
                      : "md:grid-cols-[2fr_3fr]")
                  : "grid items-baseline gap-1 py-6 md:grid-cols-[2fr_3fr] md:gap-10 lg:gap-16"
              }>
                {item.image ? (
                  <div className={`relative overflow-hidden rounded-bl-[2rem] rounded-tr-[2rem] ${
                    item.title === "Who Can Apply"
                      ? "aspect-[5/4] [&>img]:object-[50%_65%]"
                      : "aspect-[16/10]"
                  }`}>
                    <Image src={item.image} alt="" fill sizes="(min-width: 768px) 40vw, 100vw" className="object-cover" />
                  </div>
                ) : (
                  <h2 className={headingClass}><FormattedText value={item.title} /></h2>
                )}
                <div className="min-w-0 max-w-2xl">
                  {item.image && <h2 className={headingClass}><FormattedText value={item.title} /></h2>}
                  <SectionCopy {...item} />
                </div>
              </article>
            ))}
          </div>
          <div className="mt-7"><ApplyNowButton /></div>
        </div>
      </section>

      <ElementalApplicationDialog>
        <div className="grid lg:grid-cols-2">
          <div className="min-w-0 p-5 sm:p-8">
            <ResidencyApplicationForm source="elemental-application" options={{
              artPractices: [],
              successTitle: "Application received",
              successMessage: "Thank you for applying to Elemental. We’ll be in touch with next steps.",
            }} />
          </div>

          <section
            aria-labelledby="elemental-process-title"
            tabIndex={0}
            className="max-h-[min(24rem,55dvh)] min-w-0 overflow-y-auto overscroll-contain border-t border-line bg-clay-surface p-5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:p-8 lg:max-h-none lg:border-l lg:border-t-0 lg:[contain:size]"
          >
            <h3 id="elemental-process-title" className="font-display text-2xl italic">Application process</h3>
            <SectionCopy paragraphs={application.introduction} highlights={[]} />
            <ol className="mt-6 space-y-5">
              {application.steps.map((step, index) => (
                <li key={index} className="border-t border-line pt-4">
                  <h4 className="font-display text-lg italic"><FormattedText value={step.title} /></h4>
                  <SectionCopy {...step} />
                </li>
              ))}
            </ol>
          </section>
        </div>
      </ElementalApplicationDialog>


      <section className="bg-clay-surface">
        <div className={sectionClass}>
          <h2 className={headingClass}>Documentation and post residency</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {content.documentation.map((item, index) => (
              <article key={index} className="border border-line bg-surface p-5">
                <h3 className="font-display text-xl italic"><FormattedText value={item.title} /></h3>
                <p className="mt-2 leading-6 text-foreground-soft"><FormattedText value={item.description} /></p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <FamilyBookshelf
        section={{ id: "meet-the-facilitators", title: "Meet the facilitators" }}
        members={content.curators.map(({ name, role, image, paragraphs }) => {
          const [blurb = "", ...rest] = paragraphs.filter(Boolean);
          return { name, role, photo: image, framedPhoto: true, blurb, paragraphs: rest, since: "" };
        })}
      />



      <div id="resident-artists" className="scroll-mt-24 texture-linen bg-secondary-surface">
        <div className="mx-auto grid max-w-6xl gap-y-10 px-5 py-8 sm:px-8 sm:py-10 lg:grid-cols-3 lg:gap-x-6">
          {cohorts.map(({ title, artists }, index) => (
            <section key={title} aria-labelledby={`resident-artists-${index}`}>
              <h2 id={`resident-artists-${index}`} className={headingClass + " text-balance"}>{title}</h2>
              {artists.length > 0 && (
                <ResidentArtistsCarousel labelledBy={`resident-artists-${index}`}>
                  {artists.map(artist => <ArtistCard key={artist.id} artist={artist} />)}
                </ResidentArtistsCarousel>
              )}
            </section>
          ))}
        </div>
        {/* Profiles sit outside the carousel: its hidden slides are inert, and a dialog inside one could not open. */}
        {directory.artists.filter(artist => artist.slug).map(artist => (
          <ArtistProfileDialog key={artist.id} slug={artist.slug} label={residentCohorts.find(cohort => cohort.id === artist.cohort)?.title ?? "Resident artist"}>
            <ArtistProfile artist={artist} titleId={"artist-" + artist.slug + "-title"} />
          </ArtistProfileDialog>
        ))}
        <ArtistProfileFromAddress />
      </div>

      <div className="bg-clay-surface">
        <div className="mx-auto max-w-3xl px-5 py-14 sm:px-8 sm:py-20">
          <section>
            <h2 className={headingClass}>FAQs</h2>
            <div className="mt-5 divide-y divide-line border-y border-line">
              {content.faq.map(({ question, answer }, index) => (
                <details key={index} className="py-4">
                  <summary className="cursor-pointer font-medium"><FormattedText value={question} links={false} /></summary>
                  <p className="mt-2 leading-7 text-foreground-soft"><FormattedText value={answer} /></p>
                </details>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
