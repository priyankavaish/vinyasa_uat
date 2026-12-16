"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import ImageField from "@/components/admin/image-field";
import { saveResidentArtist } from "@/lib/admin/resident-artist-actions";
import { compressImage } from "@/lib/image-compress";
import { artistHref, residentCohorts, type ResidentArtist, type ResidentArtistInput } from "@/lib/resident-artists";

type Directory = { revision: string; artists: ResidentArtist[] };
type Draft = ResidentArtistInput & { id: string };
type Section = ResidentArtistInput["sections"][number];

const inputClass = "mt-1 w-full border border-line bg-background px-3 py-2.5 text-sm focus:border-accent focus:outline-none";
const emptySection = (title: string): Section => ({ title, lead: "", paragraphs: [], artworks: [], links: [] });

export default function ResidentArtistsManager({ initial }: { initial: Directory }) {
  const router = useRouter();
  const [directory, setDirectory] = useState(initial);
  const [cohort, setCohort] = useState(residentCohorts[0].id as Draft["cohort"]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [cardBusy, setCardBusy] = useState(false);
  const [portraitBusy, setPortraitBusy] = useState(false);
  const busy = saving || uploading || cardBusy || portraitBusy;

  function open(artist?: ResidentArtist) {
    setError("");
    setMessage("");
    setDraft(artist ? structuredClone(artist) : {
      id: "", cohort, name: "", role: "", location: "", image: "", profileImage: "", href: "", sections: [],
    });
  }

  function update(fields: Partial<Draft>) {
    setDraft(current => current && { ...current, ...fields });
  }

  function editSection(index: number, changes: Partial<Section>) {
    setDraft(current => current && {
      ...current,
      sections: current.sections.map((section, position) => position === index ? { ...section, ...changes } : section),
    });
  }

  async function uploadAttachment(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setError("");
    try {
      const pdf = file.type === "application/pdf" || (!file.type && /\.pdf$/i.test(file.name));
      if (!pdf && !file.type.startsWith("image/")) throw new Error("Choose a PDF or image.");
      if (pdf && file.size > 4 * 1024 * 1024) throw new Error("Choose a PDF smaller than 4 MB.");
      const form = new FormData();
      form.append("kind", "resident-artist");
      form.append("file", pdf ? new File([file], file.name, { type: "application/pdf" }) : await compressImage(file));
      const response = await fetch("/api/admin/upload", { method: "POST", body: form });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.url) throw new Error(result.error || "Upload failed.");
      const label = file.name.replace(/\.[^.]+$/, "").slice(0, 300);
      setDraft(current => {
        if (!current) return current;
        const sections = [...current.sections];
        const index = sections.findIndex(section => section.title === "Profile attachments");
        const section = index === -1 ? emptySection("Profile attachments") : sections[index];
        const updated = pdf
          ? { ...section, links: [...section.links, { label, href: result.url }] }
          : { ...section, artworks: [...section.artworks, { caption: label, image: result.url }] };
        if (index === -1) sections.push(updated);
        else sections[index] = updated;
        return { ...current, sections };
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function commit(id: string, value: Draft | null) {
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const result = await saveResidentArtist(directory.revision, id, value);
      if (!result.directory) throw new Error(result.error);
      setDirectory(result.directory);
      if (value) setCohort(value.cohort);
      setDraft(null);
      setMessage(value ? "Artist saved." : "Artist removed.");
      router.refresh();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The artist could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || busy) return;
    const fields = new FormData(event.currentTarget);
    const bio = String(fields.get("bio") ?? "").trim().split(/\n\s*\n/).filter(Boolean);
    const sections = draft.sections.map((section, position) => {
      const title = fields.get("sectionTitle-" + position);
      if (title === null) return section;
      return {
        ...section,
        title: String(title),
        lead: String(fields.get("sectionLead-" + position) ?? ""),
        paragraphs: String(fields.get("sectionBody-" + position) ?? "").trim().split(/\n\s*\n/).filter(Boolean),
      };
    });
    const index = draft.sections.findIndex(section => section.title === "About the Artist");
    const about = index < 0 ? emptySection("About the Artist") : sections[index];
    const updated = { ...about, lead: String(fields.get("bioLead") ?? ""), paragraphs: bio };
    if (index < 0) {
      if (bio.length || updated.lead.trim()) sections.unshift(updated);
    } else {
      sections[index] = updated;
    }
    void commit(draft.id, { ...draft, sections });
  }

  const rows = directory.artists.filter(artist => artist.cohort === cohort);
  const bio = draft?.sections.find(section => section.title === "About the Artist");

  return (
    <div className="space-y-6 pt-8 lg:pt-0">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-display text-3xl italic">Resident Artists</h1>
        {!draft && <button className="btn btn-accent" type="button" disabled={busy} onClick={() => open()}>Add artist</button>}
      </header>
      {message && <p role="status" className="text-sm font-medium text-accent">{message}</p>}
      {error && <p role="alert" className="border border-accent/40 bg-surface p-3 text-sm text-accent">{error}</p>}

      {draft ? (
        <form onSubmit={submit} className="space-y-6 border border-line bg-white p-5 sm:p-7">
          <h2 className="font-display text-2xl italic">{draft.id ? "Edit artist" : "Add artist"}</h2>
          <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Name<input required maxLength={160} value={draft.name} onChange={e => update({ name: e.target.value })} className={inputClass} /></label>
            <label className="text-sm font-medium">Residency batch<select value={draft.cohort} onChange={e => update({ cohort: e.target.value as Draft["cohort"] })} className={inputClass}>{residentCohorts.map(batch => <option key={batch.id} value={batch.id}>{batch.title}</option>)}</select></label>
            <label className="text-sm font-medium">Art practice / role<input maxLength={200} value={draft.role} onChange={e => update({ role: e.target.value })} className={inputClass} /></label>
            <label className="text-sm font-medium">Location<input maxLength={200} value={draft.location} onChange={e => update({ location: e.target.value })} className={inputClass} /></label>
          </fieldset>
          <div className="grid gap-5 sm:grid-cols-2">
            <ImageField label="Artist card photo" value={draft.image} onChange={image => update({ image })} onBusyChange={setCardBusy} />
            <ImageField label="Profile photo" value={draft.profileImage} onChange={profileImage => update({ profileImage })} onBusyChange={setPortraitBusy} />
          </div>
          <fieldset disabled={busy} className="space-y-4">
            <label className="block text-sm font-medium">Bio headline<input name="bioLead" maxLength={2000} defaultValue={bio?.lead} className={inputClass} /></label>
            <label className="block text-sm font-medium">Bio<textarea name="bio" rows={7} defaultValue={bio?.paragraphs.join("\n\n")} className={inputClass} /></label>
          </fieldset>

          {draft.sections.some(section => section.title !== "About the Artist" && section.title !== "Profile attachments") && (
            <details className="border-t border-line pt-4">
              <summary className="cursor-pointer font-medium text-accent">Showcase and other profile text</summary>
              <fieldset disabled={busy} className="mt-4 space-y-5">
                {draft.sections.map((section, index) => section.title === "About the Artist" || section.title === "Profile attachments" ? null : (
                  <div key={index} className="space-y-3 border-b border-line pb-4">
                    <label className="block text-sm font-medium">Section heading<input name={"sectionTitle-" + index} maxLength={200} defaultValue={section.title} className={inputClass} /></label>
                    <label className="block text-sm font-medium">Lead<input name={"sectionLead-" + index} maxLength={2000} defaultValue={section.lead} className={inputClass} /></label>
                    <label className="block text-sm font-medium">Text<textarea name={"sectionBody-" + index} rows={4} defaultValue={section.paragraphs.join("\n\n")} className={inputClass} /></label>
                  </div>
                ))}
              </fieldset>
            </details>
          )}

          <fieldset disabled={busy} className="space-y-3 border-t border-line pt-5">
            <legend className="px-1 font-medium">Profile attachments</legend>
            <label className="block text-sm">Upload a PDF or image
              <input aria-label="Upload a PDF or image" type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/gif,image/avif" onChange={uploadAttachment} className="mt-2 block w-full text-sm" />
            </label>
            <p className="text-xs text-foreground-soft">PDFs up to 4 MB. Save the artist to publish attachments.</p>
            {uploading && <p role="status" className="text-sm">Uploading attachment…</p>}
            {draft.sections.map((section, index) => (
              <div key={index} className="space-y-2">
                {section.artworks.map((artwork, i) => (
                  <div key={"image-" + i} className="flex flex-wrap items-center gap-2">
                    <a className="text-sm text-accent underline" href={artwork.image} target="_blank" rel="noreferrer">View image</a>
                    <input aria-label="Image caption" maxLength={300} value={artwork.caption} onChange={e => editSection(index, { artworks: section.artworks.map((item, j) => j === i ? { ...item, caption: e.target.value } : item) })} className="min-w-0 flex-1 border border-line px-3 py-2 text-sm" />
                    <button type="button" className="text-sm text-accent underline" onClick={() => editSection(index, { artworks: section.artworks.filter((_, j) => j !== i) })}>Remove image</button>
                  </div>
                ))}
                {section.links.map((link, i) => (
                  <div key={"link-" + i} className="flex flex-wrap items-center gap-2">
                    <a className="text-sm text-accent underline" href={link.href} target="_blank" rel="noreferrer">Open attachment</a>
                    <input aria-label="Attachment name" maxLength={300} value={link.label} onChange={e => editSection(index, { links: section.links.map((item, j) => j === i ? { ...item, label: e.target.value } : item) })} className="min-w-0 flex-1 border border-line px-3 py-2 text-sm" />
                    <button type="button" className="text-sm text-accent underline" onClick={() => editSection(index, { links: section.links.filter((_, j) => j !== i) })}>Remove attachment</button>
                  </div>
                ))}
              </div>
            ))}
          </fieldset>
          <div className="flex flex-wrap gap-3 border-t border-line pt-5">
            <button type="submit" className="btn btn-accent" disabled={busy}>{saving ? "Saving…" : "Save artist"}</button>
            <button type="button" className="btn btn-outline" disabled={busy} onClick={() => { setDraft(null); setError(""); }}>Cancel</button>
          </div>
        </form>
      ) : (
        <section className="border border-line bg-white p-5">
          <label className="block max-w-sm text-sm font-medium">Residency batch<select className={inputClass} value={cohort} onChange={e => setCohort(e.target.value as Draft["cohort"])}>{residentCohorts.map(batch => <option key={batch.id} value={batch.id}>{batch.title}</option>)}</select></label>
          <ul className="mt-5 divide-y divide-line border-y border-line">
            {rows.map(artist => (
              <li key={artist.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div><p className="font-medium">{artist.name}</p>{artist.role && <p className="text-sm text-foreground-soft">{artist.role}</p>}</div>
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  {artist.slug && <a className="underline" href={artistHref(artist)} target="_blank" rel="noreferrer">View profile</a>}
                  <button type="button" className="text-accent underline" disabled={busy} onClick={() => open(artist)}>Edit</button>
                  <button type="button" className="text-accent underline" disabled={busy} onClick={() => { if (window.confirm("Remove " + artist.name + " from Resident Artists?")) void commit(artist.id, null); }}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
          {rows.length === 0 && <p className="mt-4 text-sm text-foreground-soft">No artists in this batch yet.</p>}
        </section>
      )}
    </div>
  );
}
