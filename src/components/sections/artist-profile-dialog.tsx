"use client";

import { useEffect, type ReactNode } from "react";

export const artistDialogId = (slug: string) => "artist-" + slug;

function openArtistDialog(slug: string) {
  const dialog = document.getElementById(artistDialogId(slug));
  if (dialog instanceof HTMLDialogElement && !dialog.open) {
    dialog.scrollTop = 0;
    dialog.showModal();
    history.replaceState(null, "", "#" + artistDialogId(slug));
  }
}

export function ArtistProfileButton({ slug, children }: { slug: string; children: ReactNode }) {
  return (
    <button type="button" className="mt-2 inline-block text-sm text-accent underline" aria-haspopup="dialog" aria-controls={artistDialogId(slug)} onClick={() => openArtistDialog(slug)}>
      {children}
    </button>
  );
}

/** Opens the artist named in the address (#artist-<slug>), so shared and old profile links still land on the profile. */
export function ArtistProfileFromAddress() {
  useEffect(() => {
    const open = () => {
      const match = window.location.hash.match(/^#artist-([a-z0-9-]+)$/i);
      if (match) openArtistDialog(match[1]);
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, []);
  return null;
}

export default function ArtistProfileDialog({ slug, label, children }: { slug: string; label: string; children: ReactNode }) {
  const id = artistDialogId(slug);
  return (
    <dialog
      id={id}
      aria-labelledby={id + "-title"}
      onClose={() => { if (window.location.hash === "#" + id) history.replaceState(null, "", window.location.pathname + window.location.search); }}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-4xl overflow-y-auto overscroll-contain border border-line bg-surface p-0 text-foreground shadow-xl backdrop:bg-black/55"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3 sm:px-8">
        <p className="truncate text-sm font-semibold uppercase tracking-[0.15em] text-accent">{label}</p>
        <form method="dialog">
          <button type="submit" autoFocus className="btn btn-outline">Close</button>
        </form>
      </div>
      {children}
    </dialog>
  );
}
