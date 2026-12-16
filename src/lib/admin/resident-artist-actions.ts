"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { getSessionUser } from "@/lib/auth-server";
import { residentArtistInput } from "@/lib/resident-artists";
import { writeResidentArtist } from "@/lib/resident-artists-store";

export async function saveResidentArtist(revision: string, id: string, value: unknown) {
  if (!await getSessionUser()) throw new Error("Sign in to manage resident artists.");
  try {
    if (!id && value === null) return { error: "Choose an artist to remove." } as const;
    const parsed = value === null ? null : residentArtistInput.safeParse(value);
    if (parsed && !parsed.success) return { error: parsed.error.issues[0].message } as const;
    const directory = await writeResidentArtist(revision, id, parsed?.data ?? null);
    revalidateTag("content");
    revalidatePath("/elemental");
    revalidatePath("/elemental/artists/[slug]", "page");
    return { directory } as const;
  } catch (error) {
    return { error: error instanceof Error ? error.message : "The artist could not be saved." } as const;
  }
}
