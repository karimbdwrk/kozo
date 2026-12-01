import { MEMBERSHIP_STATUSES, TEAM_PAGE_SIZE, teamQuerySchema, type TeamQuery } from "@kozo/shared";
import Link from "next/link";
import { Suspense } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { FormError } from "@/features/auth/components/form-error";
import { can, requireCentre, requirePermission } from "@/features/centres/queries";
import { cancelInvitation } from "@/features/team/actions";
import { SelectField } from "@/features/team/components/role-fields";
import { TeamTable, type SortLinks, type TeamRow } from "@/features/team/components/team-table";
import { listTeamMembers } from "@/features/team/queries";
import { isMessageKey, t } from "@/lib/i18n";

const LIST_ERRORS: Record<string, string> = {
  forbidden: "common.forbidden",
  generic: "common.genericError",
};

const NOTICES: Record<string, string> = {
  invited: "team.notices.invited",
  removed: "team.notices.removed",
  cancelled: "team.notices.cancelled",
  invitedEmailFailed: "team.notices.invitedEmailFailed",
};

function buildHref(base: string, query: TeamQuery, patch: Partial<TeamQuery>): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.page > 1) params.set("page", String(next.page));
  if (next.sort !== "last_name") params.set("sort", next.sort);
  if (next.dir !== "asc") params.set("dir", next.dir);
  if (next.status) params.set("status", next.status);
  if (next.q) params.set("q", next.q);
  const search = params.toString();
  return search ? `${base}?${search}` : base;
}

function sortLink(base: string, query: TeamQuery, field: keyof SortLinks) {
  const active = query.sort === field;
  return {
    href: buildHref(base, query, {
      sort: field,
      dir: active && query.dir === "asc" ? "desc" : "asc",
      page: 1,
    }),
    direction: active ? query.dir : null,
  };
}

async function TeamList({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "team", "read");

  const raw = await searchParams;
  const query = teamQuerySchema.parse(raw);
  const notice = typeof raw.notice === "string" ? NOTICES[raw.notice] : undefined;
  const errorKey = typeof raw.error === "string" ? (LIST_ERRORS[raw.error] ?? null) : null;

  const base = `/${orgSlug}/team`;
  const result = await listTeamMembers(centre.organization.id, query);

  const rows: TeamRow[] = (result?.rows ?? []).map((m) => ({
    id: m.id,
    name: [m.first_name, m.last_name].filter(Boolean).join(" "),
    email: m.email ?? "",
    roleName: m.role_name,
    roleSystemKey: m.role_system_key,
    status: m.status,
  }));
  const sortLinks: SortLinks = {
    last_name: sortLink(base, query, "last_name"),
    email: sortLink(base, query, "email"),
    role_name: sortLink(base, query, "role_name"),
    status: sortLink(base, query, "status"),
  };
  const total = result?.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / TEAM_PAGE_SIZE));

  return (
    <div className="grid gap-4">
      {notice && isMessageKey(notice) ? (
        <Alert role="status">
          <AlertDescription>{t(notice)}</AlertDescription>
        </Alert>
      ) : null}
      <FormError error={errorKey} />

      <div className="flex flex-wrap items-end justify-between gap-4">
        {/* GET form: filters live in the URL (shareable, back button works). */}
        <form method="get" action={base} className="flex flex-wrap items-end gap-3">
          <div className="grid gap-2">
            <label htmlFor="q" className="text-sm font-medium">
              {t("team.filters.search")}
            </label>
            <Input id="q" name="q" type="search" defaultValue={query.q ?? ""} className="w-64" />
          </div>
          <div className="w-44">
            <SelectField
              id="status"
              name="status"
              label={t("team.filters.status")}
              defaultValue={query.status ?? ""}
            >
              <option value="">{t("team.filters.allStatuses")}</option>
              {MEMBERSHIP_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`team.status.${s}`)}
                </option>
              ))}
            </SelectField>
          </div>
          <Button type="submit" variant="outline">
            {t("team.filters.apply")}
          </Button>
        </form>
        {can(centre, "team", "create") ? (
          <Link href={`${base}/invite`} className={buttonVariants()}>
            {t("team.actions.invite")}
          </Link>
        ) : null}
      </div>

      {result === null ? (
        <FormError error="common.genericError" />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground">
          {query.q || query.status ? t("team.list.noMatch") : t("team.list.empty")}
        </p>
      ) : (
        <>
          <TeamTable
            rows={rows}
            sortLinks={sortLinks}
            memberHref={base}
            cancelInvitation={
              can(centre, "team", "create") ? cancelInvitation.bind(null, orgSlug) : undefined
            }
          />
          <nav aria-label={t("team.list.pagination")} className="flex items-center gap-4 text-sm">
            {query.page > 1 ? (
              <Link
                href={buildHref(base, query, { page: query.page - 1 })}
                className="hover:underline"
              >
                {t("team.list.previous")}
              </Link>
            ) : null}
            <span className="text-muted-foreground">
              {t("team.list.pageOf")
                .replace("{page}", String(Math.min(query.page, pageCount)))
                .replace("{count}", String(pageCount))
                .replace("{total}", String(total))}
            </span>
            {query.page < pageCount ? (
              <Link
                href={buildHref(base, query, { page: query.page + 1 })}
                className="hover:underline"
              >
                {t("team.list.next")}
              </Link>
            ) : null}
          </nav>
        </>
      )}
    </div>
  );
}

export default function TeamPage({ params, searchParams }: PageProps<"/[orgSlug]/team">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">{t("team.list.title")}</h1>
        <p className="text-muted-foreground">{t("team.list.description")}</p>
      </div>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <TeamList params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
