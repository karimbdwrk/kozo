import "server-only";

import { escapeHtml, type EmailMessage } from "@/lib/email/send";
import { t } from "@/lib/i18n";

// Sent to someone who already had a Kozo account and was added to a centre
// (new accounts receive the Supabase invitation e-mail instead).
export function addedToCentreEmail(params: {
  to: string;
  centreName: string;
  loginUrl: string;
  setPasswordUrl: string;
}): EmailMessage {
  const subject = t("emails.addedToCentre.subject").replace("{centre}", params.centreName);
  const body = t("emails.addedToCentre.body").replace("{centre}", params.centreName);
  const button = t("emails.addedToCentre.button");
  const noPassword = t("emails.addedToCentre.noPassword");
  const setPassword = t("emails.addedToCentre.setPassword");
  const footer = t("emails.addedToCentre.footer");
  const url = escapeHtml(params.loginUrl);
  const passwordUrl = escapeHtml(params.setPasswordUrl);

  const html = `<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;color:#171717;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:24px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px;">
          <tr><td>
            <p style="margin:0 0 24px;font-size:20px;font-weight:bold;">Kozo</p>
            <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escapeHtml(subject)}</h1>
            <p style="margin:0 0 24px;font-size:16px;line-height:1.5;">${escapeHtml(body)}</p>
            <p style="margin:0 0 24px;">
              <a href="${url}" style="display:inline-block;background:#171717;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:12px 20px;border-radius:8px;">${escapeHtml(button)}</a>
            </p>
            <p style="margin:0 0 24px;font-size:14px;line-height:1.5;">${escapeHtml(noPassword)} <a href="${passwordUrl}" style="color:#171717;">${escapeHtml(setPassword)}</a></p>
            <p style="margin:0;font-size:13px;line-height:1.5;color:#525252;">${escapeHtml(footer)}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

  const text = `${subject}\n\n${body}\n\n${button} : ${params.loginUrl}\n\n${noPassword} ${setPassword} : ${params.setPasswordUrl}\n\n${footer}`;
  return { to: params.to, subject, html, text };
}
