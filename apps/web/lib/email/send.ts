import "server-only";

import { z } from "zod";

// Transactional e-mails sent by Kozo itself (not by Supabase Auth), through the
// Resend API. Server-only: the API key never reaches the browser.
// Auth e-mails (confirmation, invitation, password reset) are sent by Supabase
// through the same Resend account, with the templates in supabase/templates.

const emailEnvSchema = z.object({
  RESEND_API_KEY: z.string().startsWith("re_"),
  // Example: "Kozo <noreply@your-domain.fr>" (domain verified in Resend).
  EMAIL_FROM: z.string().min(3),
});

const RESEND_URL = "https://api.resend.com/emails";

function readEmailEnv() {
  return emailEnvSchema.safeParse({
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    EMAIL_FROM: process.env.EMAIL_FROM,
  });
}

// Lets pages warn before an action that needs e-mails (e.g. invitations).
export function isEmailConfigured(): boolean {
  return readEmailEnv().success;
}

export type EmailMessage = { to: string; subject: string; html: string; text: string };

// Returns false instead of throwing: a missing notification must never block
// the action that triggered it. Logs never contain the recipient or content.
export async function sendEmail(message: EmailMessage): Promise<boolean> {
  const env = readEmailEnv();
  if (!env.success) {
    console.error("e-mail not sent: RESEND_API_KEY or EMAIL_FROM is not configured");
    return false;
  }

  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.data.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.data.EMAIL_FROM,
        to: [message.to],
        subject: message.subject,
        html: message.html,
        text: message.text,
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      console.error("e-mail not sent", { status: response.status });
      return false;
    }
    return true;
  } catch {
    console.error("e-mail not sent: network error or timeout");
    return false;
  }
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
