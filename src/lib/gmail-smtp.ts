import "server-only";
import nodemailer from "nodemailer";

// Sends as a Gmail mailbox with its Google App Password over SMTP (smtp.gmail.com:465).
// An App Password keeps working until the Gmail password changes; nobody has to renew a token.
// Nodemailer cannot open the connection on Cloudflare Workers, so there the SMTP exchange
// runs over a Workers TCP socket. Everywhere else (local dev, tests) Nodemailer sends it.
export type GmailSmtpMail = { user: string; pass: string; from: string; to: string[]; cc?: string[]; bcc?: string[]; replyTo?: string; subject: string; text: string };

const onWorkers = () => typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers";
const clean = (value: string) => value.replace(/[\r\n]+/g, " ").trim();

function encodeHeader(value: string): string {
  return /^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function buildMessage(mail: GmailSmtpMail): string {
  const headers = [
    `From: "Vinyasa Earth" <${clean(mail.from)}>`,
    `To: ${mail.to.map(clean).join(", ")}`,
    ...(mail.cc?.length ? [`Cc: ${mail.cc.map(clean).join(", ")}`] : []),
    ...(mail.replyTo && mail.replyTo !== mail.from ? [`Reply-To: ${clean(mail.replyTo)}`] : []),
    `Subject: ${encodeHeader(clean(mail.subject))}`,
    `Date: ${new Date().toUTCString()}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ];
  const body = Buffer.from(mail.text.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64").replace(/.{1,76}/g, line => line + "\r\n");
  return headers.join("\r\n") + "\r\n\r\n" + body;
}

async function sendOverSocket(mail: GmailSmtpMail) {
  const { connect } = await import(/* webpackIgnore: true */ "cloudflare:sockets" as string) as { connect: (address: { hostname: string; port: number }, options: { secureTransport: "on" }) => { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array>; close(): Promise<void> } };
  const socket = connect({ hostname: "smtp.gmail.com", port: 465 }, { secureTransport: "on" });
  const writer = socket.writable.getWriter();
  const reader = socket.readable.getReader();
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();
  let buffer = "";
  const reply = async () => {
    for (;;) {
      const lines = buffer.split("\r\n");
      const last = lines.slice(0, -1).findIndex(line => /^\d{3} /.test(line));
      if (last >= 0) {
        buffer = lines.slice(last + 1).join("\r\n");
        return { code: Number(lines[last].slice(0, 3)), text: lines.slice(0, last + 1).join(" ") };
      }
      const { value, done } = await reader.read();
      if (done) throw new Error("Gmail SMTP closed the connection.");
      buffer += decoder.decode(value, { stream: true });
    }
  };
  const command = async (line: string | null, expected: number) => {
    if (line !== null) await writer.write(encoder.encode(line + "\r\n"));
    const response = await reply();
    if (response.code !== expected) throw new Error("Gmail SMTP " + response.code + ": " + response.text.slice(0, 200));
  };
  const timeout = setTimeout(() => { void socket.close().catch(() => {}); }, 20_000);
  try {
    await command(null, 220);
    await command("EHLO vinyasa.earth", 250);
    await command("AUTH PLAIN " + Buffer.from("\0" + mail.user + "\0" + mail.pass, "utf8").toString("base64"), 235);
    await command(`MAIL FROM:<${clean(mail.from)}>`, 250);
    for (const recipient of [...mail.to, ...(mail.cc ?? []), ...(mail.bcc ?? [])]) await command(`RCPT TO:<${clean(recipient)}>`, 250);
    await command("DATA", 354);
    await command(buildMessage(mail) + ".", 250);
    await writer.write(encoder.encode("QUIT\r\n")).catch(() => {});
  } finally {
    clearTimeout(timeout);
    await socket.close().catch(() => {});
  }
}

export async function sendGmailSmtp(mail: GmailSmtpMail): Promise<void> {
  const pass = mail.pass.replace(/\s/g, "");
  if (onWorkers()) return sendOverSocket({ ...mail, pass });
  const transport = nodemailer.createTransport({ service: "gmail", auth: { user: mail.user, pass }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 10000, disableFileAccess: true, disableUrlAccess: true });
  try {
    const result = await transport.sendMail({ from: { name: "Vinyasa Earth", address: mail.from }, to: mail.to, cc: mail.cc, bcc: mail.bcc, subject: mail.subject, text: mail.text, replyTo: mail.replyTo });
    if (!result.accepted?.length) throw new Error("Email was not accepted.");
  } finally { transport.close(); }
}
