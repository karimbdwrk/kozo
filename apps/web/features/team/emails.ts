import "server-only";

import { escapeHtml, type EmailMessage } from "@/lib/email/send";
import { t } from "@/lib/i18n";

// The invitation e-mail, sent by Kozo for every invitation (new or existing
// account). The button opens the /invitation page, which uses the one-time
// token only when the person clicks there.
export function invitationEmail(params: {
  to: string;
  centreName: string;
  acceptUrl: string;
  loginUrl: string;
}): EmailMessage {
  const centre = params.centreName;
  const subject = t("emails.invitation.subject").replace("{centre}", centre);
  const body = t("emails.invitation.body").replace("{centre}", centre);
  const button = t("emails.invitation.button");
  const steps = t("emails.invitation.steps");
  const existing = t("emails.invitation.existingAccount");
  const signIn = t("emails.invitation.signIn");
  const validity = t("emails.invitation.validity");
  const footer = t("emails.invitation.footer");
  const acceptUrl = escapeHtml(params.acceptUrl);
  const loginUrl = escapeHtml(params.loginUrl);

  const html = `<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;color:#171717;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:24px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px;">
          <tr><td>
            <p style="margin:0 0 24px;font-size:20px;font-weight:bold;">Kozo</p>
            <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escapeHtml(subject)}</h1>
            <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">${escapeHtml(body)}</p>
            <p style="margin:0 0 24px;font-size:16px;line-height:1.5;">${escapeHtml(steps)}</p>
            <p style="margin:0 0 24px;">
              <a href="${acceptUrl}" style="display:inline-block;background:#171717;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:12px 20px;border-radius:8px;">${escapeHtml(button)}</a>
            </p>
            <p style="margin:0 0 8px;font-size:13px;line-height:1.5;color:#525252;">${escapeHtml(validity)}</p>
            <p style="margin:0 0 24px;font-size:13px;line-height:1.5;color:#525252;">${escapeHtml(existing)} <a href="${loginUrl}" style="color:#525252;">${escapeHtml(signIn)}</a></p>
            <p style="margin:0;font-size:13px;line-height:1.5;color:#525252;">${escapeHtml(footer)}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

  const text = [
    subject,
    body,
    steps,
    `${button} : ${params.acceptUrl}`,
    validity,
    `${existing} ${signIn} : ${params.loginUrl}`,
    footer,
  ].join("\n\n");

  return { to: params.to, subject, html, text };
}
