import { attendanceLinkInfoSchema, attendanceLinkTokenSchema, utcToLocal } from "@kozo/shared";
import type { Metadata } from "next";
import { Suspense } from "react";
import { z } from "zod";

import { confirmAttendanceLink } from "@/features/attendance/link-actions";
import { AuthCard } from "@/features/auth/components/auth-card";
import { FormError } from "@/features/auth/components/form-error";
import { PendingSubmitButton } from "@/features/auth/components/pending-submit-button";
import { t } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";

// The link carries a one-time token: never indexed, never sent to other sites.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const ERRORS: Record<string, string> = {
  attendance_link_invalid: "attendance.confirm.invalid",
  attendance_link_used: "attendance.confirm.used",
  attendance_link_expired: "attendance.confirm.expired",
  attendance_link_revoked: "attendance.confirm.revoked",
  attendance_not_enrolled: "attendance.confirm.notEnrolled",
  network: "common.genericError",
};

const MESSAGES: Record<string, string> = {
  invalid: "attendance.confirm.invalid",
  expired: "attendance.confirm.expired",
  revoked: "attendance.confirm.revoked",
};

async function Confirm({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const token = attendanceLinkTokenSchema.safeParse(params.token);
  const errorKey = typeof params.error === "string" ? ERRORS[params.error] : undefined;
  if (!token.success) return <p role="alert">{t("attendance.confirm.invalid")}</p>;

  // Opening the page only reads: nothing is recorded before the click.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("attendance_email_link_info", {
    p_token: token.data,
  });
  const parsed = z.array(attendanceLinkInfoSchema).length(1).safeParse(data);
  if (error || !parsed.success) return <FormError error="common.genericError" />;
  const info = parsed.data[0] as z.infer<typeof attendanceLinkInfoSchema>;

  if (info.status === "used" || info.status === "already_recorded") {
    return (
      <p role="status" className="text-base font-medium">
        {t("attendance.confirm.done")}
      </p>
    );
  }
  if (info.status !== "valid") {
    return (
      <div className="grid gap-3">
        <FormError error={errorKey ?? null} />
        <p role="alert">{t(MESSAGES[info.status] ?? "attendance.confirm.invalid")}</p>
      </div>
    );
  }

  const timeZone = info.time_zone ?? "Europe/Paris";
  const hour = (iso: string | null) =>
    iso ? utcToLocal(iso, timeZone).time.replace(":", " h ") : "";
  const cours = info.module_name ? `${info.cohort_name} · ${info.module_name}` : info.cohort_name;
  return (
    <form action={confirmAttendanceLink} className="grid gap-4">
      <FormError error={errorKey ?? null} />
      <input type="hidden" name="token" value={token.data} />
      <p className="text-base">
        {(info.learner_first_name
          ? t("attendance.confirm.introName").replace("{name}", info.learner_first_name)
          : t("attendance.confirm.intro")
        )
          .replace("{cours}", cours ?? "")
          .replace("{time}", hour(info.starts_at))
          .replace("{centre}", info.centre_name ?? "")}
      </p>
      <PendingSubmitButton>{t("attendance.confirm.submit")}</PendingSubmitButton>
      <p className="text-muted-foreground text-sm">
        {t("attendance.confirm.validity").replace("{time}", hour(info.expires_at))}
      </p>
    </form>
  );
}

export default function PresencePage({ searchParams }: PageProps<"/presence">) {
  return (
    <AuthCard title={t("attendance.confirm.title")}>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <Confirm searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
