import { mailReady } from "./runtime.ts";

export type MailKind = "reset" | "verify";

/** Better Auth builds `/reset-password` and `/verify-email` on the site origin. The handlers live under `/api/auth`. */
export function authActionUrl(url: string): string {
  const parsed = new URL(url);
  if (parsed.pathname.startsWith("/api/auth/")) return parsed.toString();
  if (parsed.pathname === "/verify-email" || parsed.pathname.startsWith("/reset-password/")) {
    parsed.pathname = `/api/auth${parsed.pathname}`;
  }
  return parsed.toString();
}

export function accountLetter(kind: MailKind, url: string): { subject: string; text: string } {
  if (kind === "reset") {
    return {
      subject: "Reset your Sleet password",
      text: `A password reset was requested for this studio.\n\n${url}\n\nThe link expires in one hour. If you did not ask, ignore this message.`,
    };
  }
  return {
    subject: "Confirm your Sleet email",
    text: `Confirm this address to open the studio.\n\n${url}\n\nIf you did not create it, ignore this message.`,
  };
}

export async function sendAccountMail(input: { to: string; kind: MailKind; url: string }): Promise<void> {
  const letter = accountLetter(input.kind, input.url);
  await sendTextMail(input.to, letter);
}

export async function sendTextMail(to: string, letter: { subject: string; text: string }): Promise<void> {
  if (!mailReady(process.env)) throw new Error("Mail is not configured.");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.SLEET_MAIL_FROM,
      to: [to],
      subject: letter.subject,
      text: letter.text,
    }),
  });
  if (!response.ok) throw new Error("Mail was not accepted.");
}
