import "server-only";
import { loadEventPaymentSettings } from "@/lib/admin/event-payment-store";
import { eventPaymentEmail, EVENT_PAYMENT_SENDER } from "@/lib/event-payment-settings";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import { eq, inArray, like, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { siteContent, leads, bookings } from "@/lib/db/schema";
import { getBooking, type Booking, type Lead } from "@/lib/store";
import { getNotificationRouting } from "@/lib/notification-routing-store";
import { recipientsForSource, type NotificationRecipients } from "@/lib/notification-routing";
import { paymentEmailContent, failedBookingEmailContent, type PaymentReceipt } from "@/lib/payment-email-content";
import { sendGmail, gmailAccountConfigured, GMAIL_SENDER, type GmailAccount } from "@/lib/gmail-send";
import { sendGmailSmtp } from "@/lib/gmail-smtp";
import { SITE_ORIGIN } from "@/lib/site";
export const EMAIL_CONFIG_KEY = "email-notifications:config";
export type EmailKind = "lead" | "booking" | "booking-failed" | "booking-failed-customer" | "payment" | "payment-customer" | "payment-receipt" | "payment-receipt-customer";
type EmailEntry = Lead | Booking | PaymentReceipt;
export type EmailConfig = { provider: "gmail" | "smtp" | "resend"; sender: string; host: string; port: number; user: string; secret: string; siteUrl?: string };
export type EmailState = { kind: EmailKind; entryId: string; state: "sending" | "sent" | "failed" | "unconfigured"; updatedAt: string; error?: string };
function key() {
 if (!process.env.SESSION_SECRET) throw new Error("Session secret is not configured.");
 return createHash("sha256").update(process.env.SESSION_SECRET).digest();
}
export function encryptEmailSecret(value: string) {
 const iv = randomBytes(12); const cipher = createCipheriv("aes-256-gcm", key(), iv);
 const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
 return [iv, cipher.getAuthTag(), data].map(part => part.toString("base64")).join(".");
}
function decryptEmailSecret(value: string) {
 const [iv, tag, data] = value.split(".").map(part => Buffer.from(part, "base64"));
 const cipher = createDecipheriv("aes-256-gcm", key(), iv); cipher.setAuthTag(tag);
 return Buffer.concat([cipher.update(data), cipher.final()]).toString("utf8");
}
export async function getEmailConfig(): Promise<EmailConfig | null> {
 const [row] = await getDb().select().from(siteContent).where(eq(siteContent.key, EMAIL_CONFIG_KEY)).limit(1);
 if (row) { const value = row.value as EmailConfig; return { ...value, secret: decryptEmailSecret(value.secret) }; }
 if (process.env.RESEND_API_KEY && process.env.EMAIL_FROM) return { provider: "resend", sender: process.env.EMAIL_FROM, host: "", port: 587, user: "", secret: process.env.RESEND_API_KEY };
 if (process.env.SMTP_USER && process.env.SMTP_PASSWORD) return { provider: process.env.SMTP_HOST ? "smtp" : "gmail", sender: process.env.EMAIL_FROM || process.env.SMTP_USER, host: process.env.SMTP_HOST || "smtp.gmail.com", port: Number(process.env.SMTP_PORT || 465), user: process.env.SMTP_USER, secret: process.env.SMTP_PASSWORD };
 return null;
}
// Each Gmail mailbox keeps its own App Password, so saving one mailbox in Settings never replaces the other.
export const gmailAppPasswordKey = (sender: string) => "email-notifications:gmail-app:" + sender.trim().toLowerCase();
export async function gmailAppPassword(account: GmailAccount): Promise<string | undefined> {
 const sender = GMAIL_SENDER[account];
 const keys = [gmailAppPasswordKey(sender), EMAIL_CONFIG_KEY];
 const rows = await getDb().select().from(siteContent).where(inArray(siteContent.key, keys));
 for (const key of keys) {
  const value = rows.find(row => row.key === key)?.value as EmailConfig | undefined;
  if (value?.provider === "gmail" && value.sender.trim().toLowerCase() === sender && value.secret) return decryptEmailSecret(value.secret);
 }
 return (account === "ashram" ? process.env.GMAIL_ASHRAM_APP_PASSWORD : process.env.GMAIL_BOOKINGS_APP_PASSWORD) || undefined;
}
export async function getEmailSummary() {
 try { const [config,routing] = await Promise.all([getEmailConfig(),getNotificationRouting()]); return { configured: !!config, recipient: routing.defaults.to.join(", "), provider: config?.provider || "gmail", sender: config?.sender || "", host: config?.host || "", port: config?.port || 587, user: config?.user || "", siteUrl: config?.siteUrl || "" }; }
 catch { return { configured: false, recipient: "", provider: "gmail", sender: "", host: "", port: 587, user: "", siteUrl: "" }; }
}
async function sendEmail(config: EmailConfig, recipients: NotificationRecipients, subject: string, text: string, replyTo?: string, idempotencyKey?: string) {
 if (config.provider === "resend") {
  const response = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + config.secret, "Content-Type": "application/json", ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}) }, body: JSON.stringify({ from: config.sender, to: recipients.to, ...(recipients.cc.length ? { cc: recipients.cc } : {}), ...(recipients.bcc.length ? { bcc: recipients.bcc } : {}), subject, text, ...(replyTo ? { reply_to: replyTo } : {}) }), signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error("Email provider rejected the message. Check sender verification and credentials.");
  return;
 }
 if (config.provider === "gmail") return sendGmailSmtp({ user: config.user || config.sender, pass: config.secret, from: config.sender, to: recipients.to, cc: recipients.cc, bcc: recipients.bcc, replyTo, subject, text });
 const transport = nodemailer.createTransport({
  host: config.host, port: config.port, secure: config.port === 465, requireTLS: true,
  auth: { user: config.user, pass: config.secret }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000,
  disableFileAccess: true, disableUrlAccess: true,
 });
 try {
  const result = await transport.sendMail({ from: { name: "Vinyasa Earth", address: config.sender }, to: recipients.to, cc: recipients.cc, bcc: recipients.bcc, subject, text, replyTo });
  if (!result.accepted?.length) throw new Error("Email was not accepted.");
 } finally { transport.close(); }
}
export async function sendAccountEmail(config: EmailConfig, recipient: string, subject: string, text: string, replyTo?: string, idempotencyKey?: string) {
 return sendEmail(config, {to:[recipient],cc:[],bcc:[]}, subject, text, replyTo, idempotencyKey);
}
export async function sendNotificationEmail(config: EmailConfig, subject: string, text: string, replyTo?: string, idempotencyKey?: string, source?: string) {
 const routing = await getNotificationRouting();
 return sendEmail(config, recipientsForSource(routing, source), subject, text, replyTo, idempotencyKey);
}
function messageFor(kind: EmailKind, entry: EmailEntry, origin: string, itemName?: string) {
 if (kind.startsWith("payment")) return { ...paymentEmailContent(entry as Booking | PaymentReceipt, kind.endsWith("customer"), itemName), replyTo: (entry as Booking | PaymentReceipt).guestEmail || undefined };
 if (kind.startsWith("booking-failed")) return { ...failedBookingEmailContent(entry as Booking, kind.endsWith("customer"), itemName), replyTo: (entry as Booking).guestEmail || undefined };
 const url = new URL(kind === "lead" ? "/admin/contact" : "/admin/bookings", origin).toString();
 if (kind === "lead") {
  const lead = entry as Lead;
  return { subject: "Vinyasa Earth: new " + lead.source + " enquiry", replyTo: lead.email, text: ["New website enquiry", "Reference: " + lead.id, "Form: " + lead.source, "Name: " + lead.name, "Email: " + lead.email, "Phone: " + (lead.phone || "Not supplied"), "", lead.message || "No message", "", "View entry: " + url].join("\n") };
 }
 const booking = entry as Booking;
 return { subject: "Vinyasa Earth: " + (kind === "payment" ? "payment confirmed" : "new booking") + " (" + booking.type + ")", replyTo: booking.guestEmail, text: ["Reference: " + booking.id, "Type: " + booking.type, "Stay / event: " + (itemName || booking.itemSlug), "Rooms / units: " + booking.rooms, "Guest: " + booking.guestName, "Email: " + booking.guestEmail, "Phone: " + booking.guestPhone, "Guests: " + booking.guests, "Check-in: " + (booking.checkIn || "—"), "Check-out: " + (booking.checkOut || "—"), "Event date: " + (booking.eventDate || "—"), "Total including GST: INR " + booking.amount.toFixed(2), "Payment status: " + booking.status, "Order: " + (booking.razorpayOrderId || "—"), "", "View entry: " + url].join("\n") };
}
export async function notifyEntry(kind: EmailKind, entry: EmailEntry) {
 if (kind.startsWith("payment") && "status" in entry && entry.status !== "paid") return;
 const kinds: EmailKind[] = kind === "booking-failed" ? ["booking-failed", "booking-failed-customer"] : kind === "payment" ? ["payment", "payment-customer"] : kind === "payment-receipt" ? ["payment-receipt", "payment-receipt-customer"] : [kind];
 await Promise.all(kinds.map(next => deliverNotification(next, entry)));
}
async function bookingItemName(entry: EmailEntry) {
 if (!("itemSlug" in entry)) return undefined;
 try { const { getCottages, getAllEvents } = await import("@/lib/cms"); return ((entry.type === "stay" ? await getCottages() : await getAllEvents()) as { slug: string; name: string }[]).find(item => item.slug === entry.itemSlug)?.name; } catch { return undefined; }
}
async function deliverNotification(kind: EmailKind, entry: EmailEntry) {
 const notificationKey = "notification:" + kind + ":" + entry.id;
 let claimed = false;
 try {
 const eventSlug = "type" in entry && entry.type === "event" ? entry.itemSlug : "eventSlug" in entry ? entry.eventSlug : undefined;
 const eventSettings = eventSlug && kind.endsWith("customer") ? await loadEventPaymentSettings(eventSlug) : null;
 if (eventSettings && !eventSettings.emailEnabled) return;
  const state: EmailState = { kind, entryId: entry.id, state: "sending", updatedAt: new Date().toISOString() };
  const result = await getDb().execute(sql`INSERT INTO site_content (key, value) VALUES (${notificationKey}, ${JSON.stringify(state)}::jsonb)
   ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
   WHERE site_content.value->>'state' <> 'sent' AND (site_content.value->>'state' <> 'sending' OR site_content.updated_at < now() - interval '2 minutes') RETURNING key`);
  const rows = Array.isArray(result) ? result : (result as { rows?: unknown[] }).rows || [];
  if (!rows.length) return;
  claimed = true;
    const gmailAccount: GmailAccount = kind === "lead"
      ? (["stay-enquiry", "work-from-farm"].includes((entry as Lead).source) ? "bookings" : "ashram")
      : (eventSlug || ("type" in entry && entry.type === "stay") ? "bookings" : "ashram");
  const appPassword = await gmailAppPassword(gmailAccount).catch(() => undefined);
  const usingGmailApi = !!appPassword || gmailAccountConfigured(gmailAccount);
  // Event mail may only go out through the shared config when it sends as the event sender.
  const usableConfig = (value: EmailConfig | null) => eventSlug && value?.sender.trim().toLowerCase() !== EVENT_PAYMENT_SENDER ? null : value;
  const config = usingGmailApi ? null : usableConfig(await getEmailConfig());
  if (!usingGmailApi && !config) { state.state = "unconfigured"; state.error = "Email setup is required in Settings."; }
  else {
   let mail = messageFor(kind, entry, config?.siteUrl || SITE_ORIGIN, await bookingItemName(entry));
   if(eventSettings) {
     const item = await bookingItemName(entry) || eventSlug || "Vinyasa event";
     const details = entry as Booking | PaymentReceipt;
     mail = {...eventPaymentEmail(eventSettings, kind.startsWith("booking-failed") ? "failed" : "success", item, {reference:details.id,amount:details.amount}),replyTo:details.guestEmail || undefined};
   }
   // Stay/event bookings and stay/Work from Farm enquiries send as bookings.vinyasaearth@gmail.com;
   // other enquiries send as vinyasa.ashram@gmail.com — each a real mailbox the team reads,
   // via the Gmail API, so the sender is genuine and a guest's reply lands there directly.
   const send = async (viaGmail: boolean, config: EmailConfig | null) => {
    if (kind.endsWith("customer")) {
      const email = (entry as Booking | PaymentReceipt).guestEmail;
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Customer email is missing.");
      if (viaGmail) {
        await sendGmail(gmailAccount, { to: [email], subject: mail.subject, text: mail.text });
      } else if (config) {
        // The sender address (config.sender, e.g. bookings@vinyasa.earth) has no inbox of its
        // own — Resend can only send from a domain address, it can't receive. Route a guest's
        // "Reply" to the mailbox the team actually reads, same as admin notifications for
        // their booking type already go to.
        const booked = entry as Booking | PaymentReceipt;
        const isStay = "type" in booked && booked.type === "stay";
        const routing = await getNotificationRouting();
        const replyTo = (isStay ? routing.stays?.to[0] : undefined) ?? routing.defaults.to[0] ?? config.sender;
        await sendAccountEmail(config, email, mail.subject, mail.text, replyTo, notificationKey);
      }
    } else if (viaGmail) {
      const routing = await getNotificationRouting();
      const recipients = recipientsForSource(routing, kind === "lead" ? (entry as Lead).source : undefined);
      await sendGmail(gmailAccount, { to: recipients.to, cc: recipients.cc, bcc: recipients.bcc, subject: mail.subject, text: mail.text, replyTo: mail.replyTo });
    } else if (config) {
      await sendNotificationEmail(config, mail.subject, mail.text, mail.replyTo, notificationKey, kind === "lead" ? (entry as Lead).source : undefined);
    }
   };
   let gmailError: unknown;
   try {
    try { await send(usingGmailApi, config); }
    catch (error) {
     if (!usingGmailApi) throw error;
     // The mailbox could not send: use a non-Gmail provider saved in Settings, if any. Another
     // Gmail mailbox is never used, so booking mail only ever leaves from the bookings inbox.
     gmailError = error;
     console.error("[email] Mailbox send failed, trying the Settings email provider", { kind, entryId: entry.id, account: gmailAccount, error: error instanceof Error ? error.message : String(error) });
     const backup = usableConfig(await getEmailConfig().catch(() => null));
     if (!backup || backup.provider === "gmail") throw error;
     await send(false, backup);
    }
    state.state = "sent";
   }
   catch (error) {
    console.error("[email] Delivery failed", { kind, entryId: entry.id, error: error instanceof Error ? error.message : String(error) });
    const failedWith = (prefix: string) => [gmailError, error].some(item => item instanceof Error && item.message.startsWith(prefix));
    state.state = "failed";
    state.error = kind.endsWith("customer") && !(entry as Booking | PaymentReceipt).guestEmail ? "Customer email is missing from this payment. Admin delivery is tracked separately."
     : failedWith("Gmail SMTP 535") ? "Google rejected the App Password for " + GMAIL_SENDER[gmailAccount] + ". Create a new App Password, save it in Settings for that address, then retry."
     : failedWith("Gmail token refresh failed") || failedWith("Gmail API is not configured") ? "Gmail sender " + GMAIL_SENDER[gmailAccount] + " is not connected. Save its App Password in Settings, then retry."
     : "Delivery failed. Check email settings and retry.";
   }
  }
  state.updatedAt = new Date().toISOString();
  await getDb().update(siteContent).set({ value: state, updatedAt: new Date() }).where(eq(siteContent.key, notificationKey));
 } catch {
  console.error("[email] Notification could not be completed", { kind, entryId: entry.id });
  if (claimed) try { await getDb().update(siteContent).set({ value: { kind, entryId: entry.id, state: "failed", updatedAt: new Date().toISOString(), error: "Check email configuration and retry." }, updatedAt: new Date() }).where(eq(siteContent.key, notificationKey)); } catch {}
 }
}
export async function retryNotification(kind: EmailKind, id: string) {
 if (kind.startsWith("payment-receipt")) {
  const [row] = await getDb().select().from(siteContent).where(eq(siteContent.key, "payment-receipt:" + id)).limit(1);
  if (!row) throw new Error("Payment receipt no longer exists.");
  await notifyEntry(kind, row.value as PaymentReceipt); return;
 }
 const entry = kind === "lead" ? (await getDb().select().from(leads).where(eq(leads.id, id)).limit(1))[0] : await getBooking(id);
 if (!entry) throw new Error("Entry no longer exists.");
 await notifyEntry(kind, kind === "lead" ? { ...entry, createdAt: (entry as typeof leads.$inferSelect).createdAt.toISOString() } as Lead : entry as Booking);
}
export type EmailStateWithContact = EmailState & { name?: string; email?: string };
/** Delivery states, each with the name and email of the person the entry belongs to. */
export async function listEmailStates(kinds?: EmailKind[]): Promise<EmailStateWithContact[]> {
 const db = getDb();
 const rows = await db.select().from(siteContent).where(like(siteContent.key, "notification:%"));
 const states = rows.map(row => row.value as EmailState).filter(row => !kinds || kinds.includes(row.kind)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
 const idsFor = (test: (kind: EmailKind) => boolean) => [...new Set(states.filter(state => test(state.kind)).map(state => state.entryId))];
 const leadIds = idsFor(kind => kind === "lead");
 const bookingIds = idsFor(kind => kind !== "lead" && !kind.startsWith("payment-receipt")).filter(id => /^[0-9a-f-]{36}$/i.test(id));
 const receiptKeys = idsFor(kind => kind.startsWith("payment-receipt")).map(id => "payment-receipt:" + id);
 const contacts = new Map<string, { name: string; email: string }>();
 try {
  const [leadRows, bookingRows, receiptRows] = await Promise.all([
   leadIds.length ? db.select({ id: leads.id, name: leads.name, email: leads.email }).from(leads).where(inArray(leads.id, leadIds)) : [],
   bookingIds.length ? db.select({ id: bookings.id, name: bookings.guestName, email: bookings.guestEmail }).from(bookings).where(inArray(bookings.id, bookingIds)) : [],
   receiptKeys.length ? db.select().from(siteContent).where(inArray(siteContent.key, receiptKeys)) : [],
  ]);
  for (const row of [...leadRows, ...bookingRows]) contacts.set(row.id, { name: row.name, email: row.email });
  for (const row of receiptRows) { const receipt = row.value as PaymentReceipt; contacts.set(receipt.id, { name: receipt.guestName, email: receipt.guestEmail }); }
 } catch (error) { console.error("[email] Could not load contact details for notifications", error instanceof Error ? error.message : error); }
 return states.map(state => ({ ...state, ...contacts.get(state.entryId) }));
}
