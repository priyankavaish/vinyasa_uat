"use client";
import FormattedText from "@/components/editorial/formatted-text";

import { defaults as editorialDefaults } from "@/lib/editorial/defaults/components_sections_family_bookshelf";
import { useEditorial } from "@/components/editorial/provider";

import { useState } from "react";
import Image from "@/components/editorial/image";
import Link from "next/link";
import SectionEyebrow from "@/components/ui/section-eyebrow";
import { Reveal } from "@/components/ui/reveal";

export type FamilyMember = {
  name: string;
  role: string;
  photo: string;
  position?: string;
  blurb: string;
  paragraphs?: string[];
  framedPhoto?: boolean;
  since: string;
};

export default function FamilyBookshelf({ members, hero = false, section }: { members: FamilyMember[]; hero?: boolean; section?: { id: string; title: string } }) {
  const content = useEditorial("components/sections/family-bookshelf", editorialDefaults);
  const [expandedMembers, setExpandedMembers] = useState<string[]>([]);
  const Heading = hero ? "h1" : "h2";
  const sectionId = section?.id ?? "family";
  const gridClass = section ? "mt-8 md:grid-cols-2 sm:mt-10" : "mt-12 md:grid-cols-3 sm:mt-16";
  const bioWidth = section ? "max-w-[58ch]" : "max-w-[42ch]";

  return (
    <section
      id={sectionId}
      className={`texture-linen relative overflow-hidden ${hero ? "organic-section bg-surface pb-14 pt-28 sm:pb-20 sm:pt-32" : section ? "organic-section bg-surface py-10 sm:py-12" : "organic-section bg-surface py-16 sm:py-20"}`}
    >
      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <Reveal variant="fade" className="mx-auto max-w-2xl text-center">
          {!section && <SectionEyebrow icon="people-outline" className="justify-center"><FormattedText value={content.text_1} /></SectionEyebrow>}
          <Heading className="mt-3 font-display text-3xl italic leading-[1.15] text-clay-ink sm:text-4xl">
            {section ? section.title : <><FormattedText value={content.text_2} />{" "}
            <span className="not-italic text-accent"><FormattedText value={content.text_3} /></span></>}
          </Heading>
          {!section && <p className="mx-auto mt-5 max-w-[52ch] leading-relaxed text-foreground-soft"><FormattedText value={content.text_4} /></p>}
        </Reveal>

        <div className={["grid grid-cols-1 divide-y divide-clay-ink/15 md:divide-x md:divide-y-0", gridClass].join(" ")}>
          {members.map((member, i) => (
            <Reveal
              key={member.name}
              variant="up"
              delay={i * 120}
              className={["grid min-w-0 grid-cols-1 justify-items-center px-5 text-center first:pt-0 md:row-span-5 md:grid-rows-subgrid md:px-6 md:py-0 lg:px-8", section ? "py-6" : "py-10"].join(" ")}
            >
              <div className={section ? "relative mx-auto size-36 lg:size-40" : "relative mx-auto h-40 w-40 lg:h-48 lg:w-48"}>
                <span
                  aria-hidden
                  className="absolute -bottom-3 -right-3 h-full w-full border border-clay-ink/15 bg-background"
                  style={{ borderRadius: "38% 62% 63% 37% / 41% 44% 56% 59%", rotate: `${(i - 1) * 9}deg` }}
                />
                <span
                  aria-hidden
                  className="absolute inset-0 bg-accent shadow-[0_20px_40px_-16px_rgba(143,59,49,0.55)]"
                  style={{ borderRadius: "38% 62% 63% 37% / 41% 44% 56% 59%", rotate: `${(i - 1) * 9}deg` }}
                />
                <div
                  className={member.framedPhoto ? "group relative h-full w-full overflow-hidden" : "group relative h-full w-full p-4"}
                  style={member.framedPhoto ? { borderRadius: "38% 62% 63% 37% / 41% 44% 56% 59%" } : undefined}
                >
                  <Image
                    src={member.photo}
                    alt={member.name}
                    fill
                    sizes={section ? "(min-width: 1024px) 160px, 144px" : "(min-width: 1024px) 192px, 160px"}
                    className={member.framedPhoto ? "object-cover object-[center_60%]" : "object-contain object-bottom transition-transform duration-500 group-hover:scale-105"}
                  />
                </div>
              </div>

              <span className="mt-7 self-center text-[11px] font-bold uppercase leading-relaxed tracking-[0.14em] text-accent"><FormattedText value={member.role} /></span>
              <h3 className="mt-2 font-display text-2xl leading-tight text-clay-ink"><FormattedText value={member.name} /></h3>
              <div id={sectionId + "-bio-" + i} className={"mt-4 w-full self-start text-pretty text-left text-sm leading-[1.8] text-foreground-soft " + bioWidth}>
                <p className={member.blurb.length > 160 && !expandedMembers.includes(member.name) ? "line-clamp-3" : undefined}><FormattedText value={member.blurb} /></p>
                {expandedMembers.includes(member.name) && member.paragraphs?.map((paragraph, index) => (
                  <p key={index} className="mt-3 whitespace-pre-line"><FormattedText value={paragraph} /></p>
                ))}
              </div>
              <div className={"w-full self-start text-left " + bioWidth}>
                {(member.blurb.length > 160 || !!member.paragraphs?.length) && (
                  <button
                    type="button"
                    aria-expanded={expandedMembers.includes(member.name)}
                    aria-controls={sectionId + "-bio-" + i}
                    aria-label={`${expandedMembers.includes(member.name) ? "Read less" : "Read more"} about ${member.name}`}
                    onClick={() => setExpandedMembers((current) => current.includes(member.name) ? current.filter((name) => name !== member.name) : [...current, member.name])}
                    className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-accent underline decoration-accent/40 underline-offset-4 hover:decoration-accent focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent"
                  >
                    <FormattedText value={expandedMembers.includes(member.name) ? "Read less" : "Read more"} links={false} />
                  </button>
                )}
              </div>
            </Reveal>
          ))}
        </div>

        {!section && <div className="mt-16 text-center">
          <Link href={content.href_5} className="btn btn-accent inline-flex"><FormattedText value={content.text_6} links={false} /></Link>
        </div>}
      </div>
    </section>
  );
}
