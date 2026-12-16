"use client";

import type { ReactNode } from "react";

const dialogId = "elemental-application";

export function ElementalApplicationTrigger({ children }: { children: ReactNode }) {
  return (
    <button
      type="button"
      className="btn btn-accent"
      aria-haspopup="dialog"
      aria-controls={dialogId}
      onClick={() => {
        const dialog = document.getElementById(dialogId);
        if (dialog instanceof HTMLDialogElement && !dialog.open) {
          dialog.scrollTop = 0;
          dialog.showModal();
        }
      }}
    >
      {children}
    </button>
  );
}

export default function ElementalApplicationDialog({ children }: { children: ReactNode }) {
  return (
    <dialog
      id={dialogId}
      aria-labelledby="elemental-application-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-6xl overflow-y-auto overscroll-contain border border-line bg-surface p-0 text-foreground shadow-xl backdrop:bg-black/55"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-line bg-surface px-4 py-3 sm:px-8">
        <h2 id="elemental-application-title" className="font-display text-2xl italic">Elemental application</h2>
        <form method="dialog">
          <button type="submit" autoFocus className="btn btn-outline">Close</button>
        </form>
      </header>
      {children}
    </dialog>
  );
}
