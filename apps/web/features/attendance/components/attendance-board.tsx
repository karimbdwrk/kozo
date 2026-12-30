"use client";

import { utcToLocal, type SessionAttendanceRow } from "@kozo/shared";
import QRCode from "qrcode";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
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
    <span className="rounded border border-amber-600 px-2 py-0.5 text-xs font-medium text-amber-800">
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

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section aria-labelledby="qr-title" className="grid content-start gap-4">
        <h2 id="qr-title" className="text-lg font-semibold">
          {t("attendance.board.qrTitle")}
        </h2>
        {qr.token ? (
          <>
            {qrImage ? (
              // eslint-disable-next-line @next/next/no-img-element -- generated data URL
              <img
                src={qrImage}
                alt={t("attendance.board.qrAlt")}
                className="aspect-square w-full max-w-md rounded-lg border bg-white"
              />
            ) : (
              <div className="aspect-square w-full max-w-md rounded-lg border" aria-hidden />
            )}
            <p className="text-base">{t("attendance.board.qrHint")}</p>
            <p className="text-muted-foreground text-sm">
              {t("attendance.board.closesAt").replace("{time}", time(qr.window_closes_at))}
            </p>
          </>
        ) : (
          <p className="text-base" role="status">
            {started
              ? t("attendance.board.closed").replace("{time}", time(qr.window_closes_at))
              : t("attendance.board.notOpen").replace("{time}", time(qr.window_opens_at))}
          </p>
        )}
        {failed ? <FormError error="attendance.board.refreshFailed" /> : null}
      </section>

      <section aria-labelledby="learners-title" className="grid content-start gap-4">
        <h2 id="learners-title" className="text-lg font-semibold">
          {t("attendance.board.learnersTitle")
            .replace("{present}", String(presentCount))
            .replace("{total}", String(learners.length))}
        </h2>
        {learners.length === 0 ? (
          <p className="text-muted-foreground">{t("attendance.board.noLearner")}</p>
        ) : (
          <ul className="grid gap-2" aria-live="polite">
            {learners.map((learner: SessionAttendanceRow) => {
              const name = learner.learner_name ?? t("attendance.board.unnamed");
              return (
                <li key={learner.membership_id} className="grid gap-3 rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium">{name}</span>
                    {learner.recorded_at ? (
                      <span className="flex flex-wrap items-center gap-2 text-sm">
                        {t("attendance.board.presentAt")
                          .replace("{time}", time(learner.recorded_at))
                          .replace(
                            "{method}",
                            t(METHOD_KEYS[learner.method ?? ""] ?? "attendance.method.qr"),
                          )}
                        <GeoBadge learner={learner} />
                      </span>
                    ) : (
                      <span className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm">
                        {learner.link_expires_at
                          ? t("attendance.link.pending").replace(
                              "{time}",
                              time(learner.link_expires_at),
                            )
                          : t("attendance.board.notYet")}
                        {started && sendLink ? (
                          <SendLinkButton
                            action={sendLink}
                            membershipId={learner.membership_id}
                            resend={learner.link_expires_at !== null}
                            onSent={refresh}
                          />
                        ) : null}
                        {started && attesting !== learner.membership_id ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setAttesting(learner.membership_id)}
                          >
                            {t("attendance.attest.open")}
                          </Button>
                        ) : null}
                      </span>
                    )}
                  </div>
                  {attesting === learner.membership_id ? (
                    <AttestForm
                      action={attest}
                      membershipId={learner.membership_id}
                      learnerName={name}
                      onDone={afterAttest}
                      onCancel={closeForm}
                    />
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
