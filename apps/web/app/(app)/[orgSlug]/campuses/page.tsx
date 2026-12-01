import Link from "next/link";
import { Suspense } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { setCampusArchived } from "@/features/campuses/actions";
import { listCampuses, type Campus } from "@/features/campuses/queries";
import { can, requireCentre, requireRoleKind } from "@/features/centres/queries";
import { t } from "@/lib/i18n";

const LIST_ERRORS: Record<string, string> = {
  forbidden: "common.forbidden",
  nameTaken: "campuses.errors.restoreNameTaken",
  generic: "common.genericError",
};

function CampusRow({
  campus,
  orgSlug,
  canUpdate,
}: {
  campus: Campus;
  orgSlug: string;
  canUpdate: boolean;
}) {
  const archived = campus.archived_at !== null;
  return (
    <li className="flex flex-wrap items-start justify-between gap-4 rounded-lg border p-4">
      <div className="grid gap-1">
        <p className="font-medium">
          {campus.name}
          {archived ? (
            <span className="text-muted-foreground ml-2 text-sm font-normal">
              {t("campuses.list.archivedBadge")}
            </span>
          ) : null}
        </p>
        <p className="text-muted-foreground text-sm">
          {campus.address_line1}
          {campus.address_line2 ? `, ${campus.address_line2}` : ""} — {campus.postal_code}{" "}
          {campus.city}
        </p>
        {campus.latitude === null && !archived ? (
          <p className="text-destructive text-sm">{t("campuses.list.noPosition")}</p>
        ) : null}
      </div>
      <div className="flex gap-2">
        <Link
          href={`/${orgSlug}/campuses/${campus.id}/rooms`}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          {t("campuses.actions.rooms")}
        </Link>
        {canUpdate && !archived ? (
          <Link
            href={`/${orgSlug}/campuses/${campus.id}`}
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            {t("campuses.actions.edit")}
          </Link>
        ) : null}
        {canUpdate ? (
          <form action={setCampusArchived.bind(null, orgSlug, campus.id, !archived)}>
            <Button type="submit" variant="ghost" size="sm">
              {archived ? t("campuses.actions.restore") : t("campuses.actions.archive")}
            </Button>
          </form>
        ) : null}
      </div>
    </li>
  );
}

async function CampusList({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requireRoleKind(centre, ["staff"]);

  const { error } = await searchParams;
  const errorKey = typeof error === "string" ? (LIST_ERRORS[error] ?? null) : null;
  const campuses = await listCampuses(centre.organization.id);
  const canCreate = can(centre, "campuses", "create");
  const canUpdate = can(centre, "campuses", "update");

  return (
    <div className="grid gap-4">
      <FormError error={errorKey} />
      {canCreate ? (
        <div>
          <Link href={`/${orgSlug}/campuses/new`} className={buttonVariants()}>
            {t("campuses.actions.add")}
          </Link>
        </div>
      ) : null}
      {campuses === null ? (
        <FormError error="common.genericError" />
      ) : campuses.length === 0 ? (
        <p className="text-muted-foreground">{t("campuses.list.empty")}</p>
      ) : (
        <ul className="grid gap-3">
          {campuses.map((campus) => (
            <CampusRow key={campus.id} campus={campus} orgSlug={orgSlug} canUpdate={canUpdate} />
          ))}
        </ul>
      )}
    </div>
  );
}

export default function CampusesPage({ params, searchParams }: PageProps<"/[orgSlug]/campuses">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">{t("campuses.list.title")}</h1>
        <p className="text-muted-foreground">{t("campuses.list.description")}</p>
      </div>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <CampusList params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
