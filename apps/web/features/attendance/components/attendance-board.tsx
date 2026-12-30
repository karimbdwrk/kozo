"use client";

import { utcToLocal, type SessionAttendanceRow } from "@kozo/shared";
import { Check } from "lucide-react";
import QRCode from "qrcode";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { CARD } from "@/features/planning/components/list-ui";
import { t } from "@/lib/i18n";

import type { fetchAttendanceBoard } from "../actions";
import type { AttendanceBoard as Board } from "../queries";
import { AttestForm } from "./attest-form";
import { SendLinkButton } from "./send-link-button";

// Refreshed often enough to follow the QR code (new one every 15 s; the
// database also accepts the previous one) and the arrivals.
const POLL_MS = 3000;

const METHOD_KEYS: Record<string, string> = {
  qr: "attendance.method.qr",
  qr_geo: "attendance.method.qr_geo",
  email_link: "attendance.method.email_link",
  trainer_attested: "attendance.method.trainer_attested",
};

// Only what deserves the trainer's attention: in zone needs no badge (the
// method already says "QR code et position").
const GEO_KEYS: Record<string, string> = {
  out_of_zone: "attendance.geo.outOfZone",
  unavailable: "attendance.geo.unavailable",
  campus_unlocated: "attendance.geo.campusUnlocated",
};

const kilometres = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

function formatDistance(metres: number): string {
  return metres < 1000 ? `${metres} m` : `${kilometres.format(metres / 1000)} km`;
}

function GeoBadge({ learner }: { learner: SessionAttendanceRow }) {
  const key = learner.geo_status ? GEO_KEYS[learner.geo_status] : undefined;
  if (!key) return null;
  const text =
    learner.geo_status === "out_of_zone" && learner.geo_distance_m !== null
      ? t("attendance.geo.outOfZoneAt").replace(
          "{distance}",
          formatDistance(learner.geo_distance_m),
        )
      : t(key);
  return (
    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-300">
      {text}
    </span>
  );
}

function useQrImage(token: string | null) {
  const [image, setImage] = useState<{ token: string; src: string } | null>(null);
  useEffect(() => {
    if (!token) return;
    let active = true;
    QRCode.toString(token, { type: "svg", margin: 2, errorCorrectionLevel: "M" })
      .then((svg) => {
        if (active) setImage({ token, src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [token]);
  // Never show the image of a previous token.
  return image && image.token === token ? image.src : null;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters =
    parts.length > 1 ? `${parts[0]?.[0] ?? ""}${parts.at(-1)?.[0] ?? ""}` : (parts[0]?.[0] ?? "·");
  return letters.toLocaleUpperCase("fr-FR");
}

export function AttendanceBoard({
  initialBoard,
  timeZone,
  load,
  attest,
  sendLink,
}: {
  initialBoard: Board;
  timeZone: string;
  load: () => ReturnType<typeof fetchAttendanceBoard>;
  attest: (prev: ActionState, input: unknown) => Promise<ActionState>;
  // null when Kozo cannot send e-mails (not configured).
  sendLink: ((prev: ActionState, input: unknown) => Promise<ActionState>) | null;
}) {
  const [board, setBoard] = useState(initialBoard);
  const [failed, setFailed] = useState(false);
  const [attesting, setAttesting] = useState<string | null>(null);

  const refresh = useCallback(() => {
    load()
      .then((result) => {
        if ("board" in result) {
          setBoard(result.board);
          setFailed(false);
        } else {
          setFailed(true);
        }
      })
      .catch(() => setFailed(true));
  }, [load]);

  useEffect(() => {
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const { qr, learners } = board;
  const qrImage = useQrImage(qr.token);
  const now = qr.server_now;
  const time = (iso: string) => utcToLocal(iso, timeZone).time.replace(":", " h ");
  const presentCount = learners.filter((l) => l.recorded_at).length;
  const started = Date.parse(now) >= Date.parse(qr.window_opens_at);

  const closeForm = useCallback(() => setAttesting(null), []);
  const afterAttest = useCallback(() => {
    setAttesting(null);
    refresh();
  }, [refresh]);

  const ratio = learners.length > 0 ? presentCount / learners.length : 0;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start">
      <section aria-labelledby="qr-title" className={`${CARD} grid content-start gap-4 p-4 sm:p-5`}>
        <div className="flex items-center justify-between gap-3">
          <h3 id="qr-title" className="text-base font-semibold">
            {t("attendance.board.qrTitle")}
          </h3>
          {qr.token ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/10 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
              <span
                aria-hidden
                className="size-1.5 rounded-full bg-current motion-safe:animate-pulse"
              />
              {t("attendance.board.live")}
            </span>
          ) : null}
        </div>
        {qr.token ? (
          <>
            {qrImage ? (
              // eslint-disable-next-line @next/next/no-img-element -- generated data URL
              <img
                src={qrImage}
                alt={t("attendance.board.qrAlt")}
                className="ring-foreground/10 mx-auto aspect-square w-full max-w-sm rounded-xl bg-white ring-1"
              />
            ) : (
              <div
                className="bg-muted mx-auto aspect-square w-full max-w-sm rounded-xl"
                aria-hidden
              />
            )}
            <p className="text-sm leading-relaxed">{t("attendance.board.qrHint")}</p>
            <p className="text-muted-foreground text-sm">
              {t("attendance.board.closesAt").replace("{time}", time(qr.window_closes_at))}
            </p>
          </>
        ) : (
          <p className="text-muted-foreground text-sm leading-relaxed" role="status">
            {started
              ? t("attendance.board.closed").replace("{time}", time(qr.window_closes_at))
              : t("attendance.board.notOpen").replace("{time}", time(qr.window_opens_at))}
          </p>
        )}
        {failed ? <FormError error="attendance.board.refreshFailed" /> : null}
      </section>

      <section aria-labelledby="learners-title" className={CARD}>
        <div className="grid gap-2.5 px-4 pt-4 pb-3 sm:px-5">
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="learners-title" className="text-base font-semibold">
              {t("attendance.board.learnersHeading")}
            </h3>
            <p className="text-muted-foreground text-sm tabular-nums" aria-live="polite">
              {t("attendance.board.presentCount")
                .replace("{present}", String(presentCount))
                .replace("{total}", String(learners.length))}
            </p>
          </div>
          {learners.length > 0 ? (
            <div
              role="progressbar"
              aria-label={t("attendance.board.learnersHeading")}
              aria-valuemin={0}
              aria-valuemax={learners.length}
              aria-valuenow={presentCount}
              className="bg-foreground/10 h-1.5 overflow-hidden rounded-full"
            >
              <div
                className="h-full rounded-full bg-emerald-600 transition-[width] duration-500 ease-out motion-reduce:transition-none"
                style={{ width: `${ratio * 100}%` }}
              />
            </div>
          ) : null}
        </div>
        {learners.length === 0 ? (
          <p className="text-muted-foreground border-foreground/10 border-t px-4 py-4 text-sm sm:px-5">
            {t("attendance.board.noLearner")}
          </p>
        ) : (
          <ul className="divide-foreground/10 border-foreground/10 divide-y border-t">
            {learners.map((learner: SessionAttendanceRow) => {
              const name = learner.learner_name ?? t("attendance.board.unnamed");
              const present = learner.recorded_at !== null;
              return (
                <li key={learner.membership_id} className="grid gap-3 px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span
                      aria-hidden
                      className={`flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                        present
                          ? "bg-emerald-600/10 text-emerald-800 dark:text-emerald-300"
                          : "bg-foreground/[0.07] text-foreground"
                      }`}
                    >
                      {initials(name)}
                    </span>
                    <div className="grid min-w-0 flex-1 basis-40 gap-0.5">
                      <p className="font-medium [overflow-wrap:anywhere]">{name}</p>
                      {learner.recorded_at ? (
                        <p className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/10 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                            <Check aria-hidden className="size-3" />
                            {t("attendance.board.presentShort").replace(
                              "{time}",
                              time(learner.recorded_at),
                            )}
                          </span>
                          <span className="text-muted-foreground">
                            {t(METHOD_KEYS[learner.method ?? ""] ?? "attendance.method.qr")}
                          </span>
                          <GeoBadge learner={learner} />
                        </p>
                      ) : (
                        <p className="text-muted-foreground text-sm">
                          {learner.link_expires_at
                            ? t("attendance.link.pending").replace(
                                "{time}",
                                time(learner.link_expires_at),
                              )
                            : t("attendance.board.notYet")}
                        </p>
                      )}
                    </div>
                    {!present && started && attesting !== learner.membership_id ? (
                      <div className="flex flex-wrap items-start gap-2 max-sm:w-full max-sm:pl-12">
                        {sendLink ? (
                          <SendLinkButton
                            action={sendLink}
                            membershipId={learner.membership_id}
                            resend={learner.link_expires_at !== null}
                            onSent={refresh}
                          />
                        ) : null}
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setAttesting(learner.membership_id)}
                        >
                          {t("attendance.attest.open")}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                  {attesting === learner.membership_id ? (
                    <div className="bg-muted/40 ring-foreground/10 rounded-lg p-3 ring-1 sm:ml-12">
                      <AttestForm
                        action={attest}
                        membershipId={learner.membership_id}
                        learnerName={name}
                        onDone={afterAttest}
                        onCancel={closeForm}
                      />
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
