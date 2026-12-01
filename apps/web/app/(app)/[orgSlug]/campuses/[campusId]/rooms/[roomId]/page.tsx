import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { requireCentre, requirePermission } from "@/features/centres/queries";
import { updateRoom } from "@/features/rooms/actions";
import { RoomForm } from "@/features/rooms/components/room-form";
import { getRoom, toRoomFormValues } from "@/features/rooms/queries";
import { t } from "@/lib/i18n";

async function EditRoom({
  params,
}: {
  params: Promise<{ orgSlug: string; campusId: string; roomId: string }>;
}) {
  const { orgSlug, campusId, roomId } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "rooms", "update");

  if (!z.uuid().safeParse(campusId).success || !z.uuid().safeParse(roomId).success) notFound();
  const room = await getRoom(centre.organization.id, campusId, roomId);
  if (!room || room.archived_at !== null) notFound();

  return (
    <RoomForm
      action={updateRoom.bind(null, orgSlug, room.campus_id, room.id)}
      defaultValues={toRoomFormValues(room)}
      submitLabel="rooms.actions.save"
    />
  );
}

export default function EditRoomPage({
  params,
}: PageProps<"/[orgSlug]/campuses/[campusId]/rooms/[roomId]">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <h1 className="text-2xl font-semibold">{t("rooms.edit.title")}</h1>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <EditRoom params={params} />
      </Suspense>
    </main>
  );
}
