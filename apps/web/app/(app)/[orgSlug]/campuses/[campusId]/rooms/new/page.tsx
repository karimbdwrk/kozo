import { emptyRoomForm } from "@kozo/shared";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { getCampus } from "@/features/campuses/queries";
import { requireCentre, requirePermission } from "@/features/centres/queries";
import { createRoom } from "@/features/rooms/actions";
import { RoomForm } from "@/features/rooms/components/room-form";
import { t } from "@/lib/i18n";

async function NewRoom({ params }: { params: Promise<{ orgSlug: string; campusId: string }> }) {
  const { orgSlug, campusId } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "rooms", "create");

  if (!z.uuid().safeParse(campusId).success) notFound();
  const campus = await getCampus(centre.organization.id, campusId);
  if (!campus || campus.archived_at !== null) notFound();

  return (
    <>
      <h1 className="text-2xl font-semibold">
        {t("rooms.new.title").replace("{campus}", campus.name)}
      </h1>
      <RoomForm
        action={createRoom.bind(null, orgSlug, campus.id)}
        defaultValues={emptyRoomForm}
        submitLabel="rooms.actions.create"
      />
    </>
  );
}

export default function NewRoomPage({
  params,
}: PageProps<"/[orgSlug]/campuses/[campusId]/rooms/new">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <NewRoom params={params} />
      </Suspense>
    </main>
  );
}
