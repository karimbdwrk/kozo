import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { attestAttendance, fetchAttendanceBoard } from "@/features/attendance/actions";
import { canRunAttendance } from "@/features/attendance/access";
import { AttendanceBoard } from "@/features/attendance/components/attendance-board";
import { getAttendanceBoard, getAttendanceSession } from "@/features/attendance/queries";
import { FormError } from "@/features/auth/components/form-error";
import { requireCentre } from "@/features/centres/queries";
import { formatDay } from "@/features/planning/components/page-messages";
import { getPlanningSettings } from "@/features/planning/session-queries";
import { t } from "@/lib/i18n";

async function Board({ params }: { params: Promise<{ orgSlug: string; sessionId: string }> }) {
  const { orgSlug, sessionId } = await params;
  const centre = await requireCentre(orgSlug);
  if (!canRunAttendance(centre)) notFound();
  if (!z.uuid().safeParse(sessionId).success) notFound();

  const { timeZone } = await getPlanningSettings(centre.organization.id);
  const session = await getAttendanceSession(centre.organization.id, sessionId, timeZone);
  if (!session) notFound();
  const board = await getAttendanceBoard(sessionId);

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <Link
          href={`/${orgSlug}/attendance`}
          className="text-muted-foreground text-sm hover:underline"
        >
          {t("attendance.board.back")}
        </Link>
        <h1 className="text-2xl font-semibold">{session.title}</h1>
        <p className="text-muted-foreground">
          {t("attendance.board.when")
            .replace("{date}", formatDay(session.date))
            .replace("{start}", session.startTime.replace(":", " h "))
            .replace("{end}", session.endTime.replace(":", " h "))
            .replace("{cohort}", session.cohortName)}
        </p>
      </div>
      {session.cancelled ? (
        <p role="status">{t("attendance.board.cancelled")}</p>
      ) : board ? (
        <AttendanceBoard
          initialBoard={board}
          timeZone={timeZone}
          load={fetchAttendanceBoard.bind(null, orgSlug, sessionId)}
          attest={attestAttendance.bind(null, orgSlug, sessionId)}
        />
      ) : (
        <FormError error="common.genericError" />
      )}
    </div>
  );
}

export default function AttendanceBoardPage({
  params,
}: PageProps<"/[orgSlug]/attendance/[sessionId]">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <Board params={params} />
      </Suspense>
    </main>
  );
}
