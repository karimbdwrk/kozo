import "server-only";

import { utcToLocal, type AttendanceLinkCreated } from "@kozo/shared";

import { escapeHtml, type EmailMessage } from "@/lib/email/send";
import { t } from "@/lib/i18n";

const hour = (iso: string, timeZone: string) => utcToLocal(iso, timeZone).time.replace(":", " h ");

// "Confirmez votre présence": sent when the learner cannot scan. The button
// opens /presence, which records nothing until the learner clicks there.
export function attendanceLinkEmail(link: AttendanceLinkCreated, confirmUrl: string): EmailMessage {
  const cours = link.module_name ? `${link.cohort_name} · ${link.module_name}` : link.cohort_name;
  const subject = t("emails.attendanceLink.subject").replace("{centre}", link.centre_name);
  const greeting = link.learner_first_name
    ? t("emails.attendanceLink.greetingName").replace("{name}", link.learner_first_name)
    : t("emails.attendanceLink.greeting");
  const body = t("emails.attendanceLink.body")
    .replace("{cours}", cours)
    .replace("{time}", hour(link.starts_at, link.time_zone));
  const button = t("emails.attendanceLink.button");
  const validity = t("emails.attendanceLink.validity").replace(
    "{time}",
    hour(link.expires_at, link.time_zone),
  );
  const footer = t("emails.attendanceLink.footer");
  const url = escapeHtml(confirmUrl);

  const html = `<!doctype html>
<html lang="fr">
  <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,Helvetica,sans-serif;color:#171717;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f5f5;padding:24px 12px;">
      <tr><td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:32px;">
          <tr><td>
            <p style="margin:0 0 24px;font-size:20px;font-weight:bold;">Kozo</p>
            <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escapeHtml(subject)}</h1>
            <p style="margin:0 0 16px;font-size:16px;line-height:1.5;">${escapeHtml(greeting)}</p>
            <p style="margin:0 0 24px;font-size:16px;line-height:1.5;">${escapeHtml(body)}</p>
            <p style="margin:0 0 24px;">
              <a href="${url}" style="display:inline-block;background:#171717;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;padding:12px 20px;border-radius:8px;">${escapeHtml(button)}</a>
            </p>
            <p style="margin:0 0 24px;font-size:13px;line-height:1.5;color:#525252;">${escapeHtml(validity)}</p>
            <p style="margin:0;font-size:13px;line-height:1.5;color:#525252;">${escapeHtml(footer)}</p>
          </td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;

  const text = [subject, greeting, body, `${button} : ${confirmUrl}`, validity, footer].join(
    "\n\n",
  );

  return { to: link.learner_email, subject, html, text };
}
