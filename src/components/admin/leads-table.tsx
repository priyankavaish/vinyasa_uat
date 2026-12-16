"use client";

import { useRouter } from "next/navigation";
import { Fragment, useMemo, useState } from "react";
import ArtistEscapeReview from "@/components/admin/artist-escape-review";
import EnquiryReplyForm from "@/components/admin/enquiry-reply-form";
import type {EnquiryReply} from "@/lib/enquiry-replies";
import type { ArtistReviewStatus } from "@/lib/artist-escape-booking";
import type { Lead } from "@/lib/store";
import Pager, { paginate } from "@/components/admin/pager";

const SOURCES = ["all", "contact", "volunteer", "corporate", "newsletter", "artist-escape", "artist-residence", "artist-unite", "elemental-enquiry", "elemental-application", "organizer", "stay-enquiry", "work-from-farm"] as const;

const sourceLabels: Record<string, string> = {
  "work-from-farm": "Work from Farm",
  "elemental-enquiry": "Elemental enquiry",
  "elemental-application": "Elemental application",
};

export default function LeadsTable({ leads, replies = [], artistReviewStatuses = {} }: { leads: Lead[]; replies?: EnquiryReply[]; artistReviewStatuses?: Record<string, ArtistReviewStatus> }) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof SOURCES)[number]>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const [updatedStatuses, setUpdatedStatuses] = useState<Record<string, ArtistReviewStatus>>({});
  const [page, setPage] = useState(1);

  const rows = useMemo(
    () => (filter === "all" ? leads : leads.filter((l) => l.source === filter)),
    [leads, filter]
  );
  const { current, pageCount, offset, visible } = paginate(rows, page, 15);

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        {SOURCES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => { setFilter(s); setPage(1); setOpenId(null); }}
            className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.1em] capitalize ${
              filter === s
                ? "border-accent bg-accent text-white"
                : "border-line bg-white text-foreground-soft"
            }`}
          >
            {sourceLabels[s] ?? s}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line bg-white p-10 text-center text-sm text-foreground-soft">
          No queries in this view.
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-line bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#f4efe6] text-xs uppercase tracking-[0.06em] text-foreground-soft">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Source</th>
                <th className="hidden px-4 py-3 sm:table-cell">Email</th>
                <th className="hidden px-4 py-3 md:table-cell">Received</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {visible.map((l) => {
                const open = openId === l.id;
                const status = updatedStatuses[l.id] ?? artistReviewStatuses[l.id] ?? "Pending review";
                return (
                  <Fragment key={l.id}>
                    <tr
                      className="cursor-pointer border-t border-line hover:bg-[#faf7f0]"
                      onClick={() => setOpenId(open ? null : l.id)}
                    >
                      <td className="px-4 py-3 font-medium">{l.name}</td>
                      <td className="px-4 py-3 capitalize">
                        {sourceLabels[l.source] ?? l.source}
                        {l.source === "artist-escape" && (
                          <span className="mt-1 block w-fit rounded-full border border-line px-2 py-0.5 text-xs font-semibold text-foreground">
                            {status}
                          </span>
                        )}
                      </td>
                      <td className="hidden px-4 py-3 text-foreground-soft sm:table-cell">{l.email}</td>
                      <td className="hidden px-4 py-3 text-xs text-muted md:table-cell">
                        {new Date(l.createdAt).toLocaleString("en-IN")}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-accent">
                        <button type="button" onClick={event=>{event.stopPropagation();setOpenId(open?null:l.id);}} aria-expanded={open}>{open ? "Hide" : "View / Reply"}</button>
                      </td>
                    </tr>
                    {open && (
                      <tr className="border-t border-line bg-[#faf7f0]">
                        <td colSpan={5} className="px-4 py-4">
                          <dl className="grid gap-3 sm:grid-cols-2">
                            <Detail label="Name" value={l.name} />
                            <Detail label="Source" value={sourceLabels[l.source] ?? l.source} />
                            <Detail label="Email" value={<a href={`mailto:${l.email}`} className="text-accent underline">{l.email}</a>} />
                            <Detail label="Phone" value={l.phone ? <a href={`tel:${l.phone}`} className="text-accent underline">{l.phone}</a> : "—"} />
                            <Detail label="Received" value={new Date(l.createdAt).toLocaleString("en-IN")} />
                          </dl>
                          <div className="mt-3">
                            <p className="text-[12px] font-bold uppercase tracking-[0.14em] text-muted">
                              Message
                            </p>
                            <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                              {(l.source === "artist-escape" && l.message ? linkArtistPortfolio(l.message) : l.message) || "— no message —"}
                            </p>
                          </div>
                          {l.source === "artist-escape" && <ArtistEscapeReview leadId={l.id} onStatusChange={(status) => { setUpdatedStatuses((current) => ({ ...current, [l.id]: status })); router.refresh(); }} />}
                          <EnquiryReplyForm lead={l} replies={replies.filter(reply=>reply.leadId===l.id)} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pager label="queries" total={rows.length} offset={offset} shown={visible.length} current={current} pageCount={pageCount} onPage={(next) => { setPage(next); setOpenId(null); }} />
    </div>
  );
}

function linkArtistPortfolio(message: string) {
  const match = /^Portfolio: (https?:\/\/\S+)[ \t]*$/im.exec(message);
  if (!match) return message;

  const url = match[1];
  if (!URL.canParse(url)) return message;

  const start = match.index + "Portfolio: ".length;
  return (
    <>
      {message.slice(0, start)}
      <a href={url} target="_blank" rel="noopener noreferrer" className="break-all text-accent underline">
        {url}
      </a>
      {message.slice(start + url.length)}
    </>
  );
}

function Detail({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[12px] font-bold uppercase tracking-[0.14em] text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm capitalize-none">{value}</dd>
    </div>
  );
}
