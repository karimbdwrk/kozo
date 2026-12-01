import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { Button, buttonVariants } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { getCampus } from "@/features/campuses/queries";
import { can, requireCentre, requireRoleKind } from "@/features/centres/queries";
import { setRoomArchived } from "@/features/rooms/actions";
import { listRooms, type Room } from "@/features/rooms/queries";
import { t } from "@/lib/i18n";

const LIST_ERRORS: Record<string, string> = {
  nameTaken: "rooms.errors.restoreNameTaken",
  generic: "common.genericError",
};

function RoomRow({
  room,
  basePath,
  orgSlug,
  canUpdate,
}: {
  room: Room;
  basePath: string;
  orgSlug: string;
  canUpdate: boolean;
}) {
  const archived = room.archived_at !== null;
  const details = [
    room.capacity === null
      ? null
      : t("rooms.list.capacity").replace("{count}", String(room.capacity)),
    room.is_accessible ? t("rooms.list.accessible") : null,
  ].filter(Boolean);

  return (
    <li className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4">
      <div className="grid gap-1">
        <p className="font-medium">
          {room.name}
          {archived ? (
            <span className="text-muted-foreground ml-2 text-sm font-normal">
              {t("rooms.list.archivedBadge")}
            </span>
          ) : null}
        </p>
        {details.length > 0 ? (
          <p className="text-muted-foreground text-sm">{details.join(" · ")}</p>
        ) : null}
      </div>
      {canUpdate ? (
        <div className="flex gap-2">
          {archived ? null : (
            <Link
              href={`${basePath}/${room.id}`}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {t("rooms.actions.edit")}
            </Link>
          )}
          <form action={setRoomArchived.bind(null, orgSlug, room.campus_id, room.id, !archived)}>
            <Button type="submit" variant="ghost" size="sm">
              {archived ? t("rooms.actions.restore") : t("rooms.actions.archive")}
            </Button>
          </form>
        </div>
      ) : null}
    </li>
  );
}

async function RoomList({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string; campusId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug, campusId } = await params;
  const centre = await requireCentre(orgSlug);
  requireRoleKind(centre, ["staff"]);

  if (!z.uuid().safeParse(campusId).success) notFound();
  const campus = await getCampus(centre.organization.id, campusId);
  if (!campus) notFound();

  const { error } = await searchParams;
  const errorKey = typeof error === "string" ? (LIST_ERRORS[error] ?? null) : null;
  const rooms = await listRooms(centre.organization.id, campus.id);
  const campusArchived = campus.archived_at !== null;
  const canCreate = can(centre, "rooms", "create") && !campusArchived;
  const canUpdate = can(centre, "rooms", "update");
  const basePath = `/${orgSlug}/campuses/${campus.id}/rooms`;

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <Link
          href={`/${orgSlug}/campuses`}
          className="text-muted-foreground text-sm hover:underline"
        >
          {t("rooms.list.back")}
        </Link>
        <h1 className="text-2xl font-semibold">
          {t("rooms.list.title").replace("{campus}", campus.name)}
        </h1>
        {campusArchived ? (
          <p className="text-muted-foreground">{t("rooms.list.campusArchived")}</p>
        ) : null}
      </div>
      <FormError error={errorKey} />
      {canCreate ? (
        <div>
          <Link href={`${basePath}/new`} className={buttonVariants()}>
            {t("rooms.actions.add")}
          </Link>
        </div>
      ) : null}
      {rooms === null ? (
        <FormError error="common.genericError" />
      ) : rooms.length === 0 ? (
        <p className="text-muted-foreground">{t("rooms.list.empty")}</p>
      ) : (
        <ul className="grid gap-3">
          {rooms.map((room) => (
            <RoomRow
              key={room.id}
              room={room}
              basePath={basePath}
              orgSlug={orgSlug}
              canUpdate={canUpdate}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

export default function RoomsPage({
  params,
  searchParams,
}: PageProps<"/[orgSlug]/campuses/[campusId]/rooms">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <RoomList params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
