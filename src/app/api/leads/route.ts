import { notifyEntry } from "@/lib/email-notifications";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { leadSchema } from "@/lib/schemas";
import { createLead, listLeads } from "@/lib/store";
import { requireAdminSession } from "@/lib/auth";
import { hasDb } from "@/lib/db";
import { getEditorial } from "@/lib/editorial/server";
import { defaults as farmDefaults } from "@/lib/editorial/defaults/app__site__work_from_farm_page";
import { farmOffers, farmUnit, farmEnquiryMessage } from "@/lib/work-from-farm";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  if (!hasDb()) {
    return NextResponse.json(
      { error: "Messaging is temporarily unavailable. Please email priyanka6199@gmail.com." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const parsed = leadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please check the highlighted fields.", fieldErrors: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  try {
    const data = parsed.data;
    let farmMessage: string | undefined;
    if (data.source === "work-from-farm") {
      const content = await getEditorial("app/(site)/work-from-farm/page", farmDefaults);
      const offer = farmOffers(content.stays).find(stay => stay.id === data.farmStayId);
      if (!offer) return NextResponse.json({ error: "Please refresh to see the current Work from Farm stay options.", fieldErrors: { farmStayId: ["Please select a current accommodation option."] } }, { status: 400 });
      if (farmUnit(offer) === "cottage" && Number(data.guests) > Number(data.rooms) * 2) return NextResponse.json({ error: "Please add enough cottages for your guests.", fieldErrors: { rooms: ["Each cottage accommodates up to two guests."] } }, { status: 400 });
      farmMessage = farmEnquiryMessage(offer, { checkInDate: data.checkInDate!, checkOutDate: data.checkOutDate!, guests: data.guests!, rooms: data.rooms!, message: data.message });
    }
    const lead = await createLead({
      source: data.source,
      name: data.source === "volunteer" || data.source === "artist-residence" || data.source === "artist-unite" || data.source === "elemental-application" ? [data.name, data.lastName].filter(Boolean).join(" ") : data.name,
      email: data.email,
      phone: data.phone,
      message: data.source === "work-from-farm" ? farmMessage : data.source === "stay-enquiry"
        ? `Stay enquiry\nStay: ${data.stayType}\nDate to check: ${data.checkInDate}${data.checkOutDate ? ` to ${data.checkOutDate}` : ""}\nGuests: ${data.guests}${data.rooms ? ` (rooms: ${data.rooms})` : ""}\nReservation preference: ${data.reservePreference}\nIntention of visit: ${data.intentions?.length ? data.intentions.join(", ") : "Not specified"}`
        : data.source === "organizer"
        ? `Organizer enquiry\nProgram type: ${data.programType}`
        : data.source === "artist-unite"
        ? `Artist Unite application\nArtform: ${data.artPractice}\nPortfolio / URL: ${data.portfolio}`
        : data.source === "elemental-application"
        ? `Elemental application\nArtform: ${data.artPractice}\nPortfolio / URL: ${data.portfolio}`
        : data.source === "artist-residence"
        ? `Artist-in-Residence application\nArt practice: ${data.artPractice}\nPortfolio: ${data.portfolio}\nCountry: ${data.country}\n\nArea of Research/Enquiry:\n${data.researchInquiry}`
        : data.source === "volunteer"
        ? `Volunteering period days: ${[...new Set(data.volunteeringDates)].sort().join(", ")}\nVolunteering type: ${data.volunteeringType}${data.whatsapp ? `\nWhatsApp: ${data.whatsapp}` : ""}`
        : data.source === "contact" || data.source === "elemental-enquiry"
          ? `Subject: ${data.subject}${data.message ? `\n\n${data.message}` : ""}`
          : data.message,
    });
    revalidatePath("/admin/contact");
    await notifyEntry("lead", lead);
    return NextResponse.json({ lead });
  } catch (err) {
    console.error("[api/leads] failed to create lead", err);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  const unauthorized = await requireAdminSession(req);
  if (unauthorized) return unauthorized;
  const leads = await listLeads();
  return NextResponse.json({ leads });
}
