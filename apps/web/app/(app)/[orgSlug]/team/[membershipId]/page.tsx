import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { FormError } from "@/features/auth/components/form-error";
import { listTrainerCampuses } from "@/features/campuses/trainer-queries";
import { can, requireCentre, requirePermission } from "@/features/centres/queries";
import {
  cancelInvitation,
  changeMemberRole,
  removeMember,
  resendInvitation,
  setMemberSuspended,
  updateMemberName,
} from "@/features/team/actions";
import { CancelInvitationButton } from "@/features/team/components/cancel-invitation-button";
import { ChangeRoleForm } from "@/features/team/components/change-role-form";
import { MemberNameForm } from "@/features/team/components/member-name-form";
import { RemoveMemberButton } from "@/features/team/components/remove-member-button";
import { getTeamMember, listAssignableRoles, listScopes } from "@/features/team/queries";
import { roleLabel } from "@/features/team/role-label";
import { isMessageKey, t } from "@/lib/i18n";

const ERRORS: Record<string, string> = {
  forbidden: "common.forbidden",
  notInvited: "team.errors.notInvited",
  rateLimited: "auth.errors.tooManyRequests",
  generic: "common.genericError",
  removeRefused: "team.errors.removeRefused",
  emailFailed: "team.errors.emailFailed",
  emailNotConfigured: "team.errors.emailNotConfigured",
};

const NOTICES: Record<string, string> = {
  resent: "team.notices.resent",
  roleChanged: "team.notices.roleChanged",
  nameSaved: "team.notices.nameSaved",
};

async function Member({
  params,
  searchParams,
}: {
  params: Promise<{ orgSlug: string; membershipId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { orgSlug, membershipId } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "team", "read");

  if (!z.uuid().safeParse(membershipId).success) notFound();
  const member = await getTeamMember(centre.organization.id, membershipId);
  if (!member) notFound();

  const raw = await searchParams;
  const error = typeof raw.error === "string" ? raw.error : null;
  const errorKey = error ? (ERRORS[error] ?? (isMessageKey(error) ? error : null)) : null;
  const notice = typeof raw.notice === "string" ? NOTICES[raw.notice] : undefined;

  const canUpdate = can(centre, "team", "update");
  const canCreate = can(centre, "team", "create");
  const canDelete = can(centre, "team", "delete");

  const [roles, scopes] = canUpdate
    ? await Promise.all([listAssignableRoles(centre.organization.id), listScopes(centre)])
    : [[], { companies: [], funders: [] }];
  const campuses =
    member.role_kind === "trainer"
      ? await listTrainerCampuses(centre.organization.id, [member.id])
      : null;
  const canManageCampuses = can(centre, "campuses", "update");
  // The current role may be one the caller cannot hand out: then no form.
  const canChangeRole = canUpdate && roles.some((r) => r.id === member.role_id);

  const name =
    [member.first_name, member.last_name].filter(Boolean).join(" ") || member.email || "";

  return (
    <div className="grid max-w-2xl gap-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">{name}</h1>
        <p className="text-muted-foreground">{member.email}</p>
      </div>

      {notice && isMessageKey(notice) ? (
        <Alert role="status">
          <AlertDescription>{t(notice)}</AlertDescription>
        </Alert>
      ) : null}
      <FormError error={errorKey} />

      <dl className="grid grid-cols-[10rem_1fr] gap-y-2 text-sm">
        <dt className="text-muted-foreground">{t("team.columns.role")}</dt>
        <dd>{roleLabel({ name: member.role_name, system_key: member.role_system_key })}</dd>
        <dt className="text-muted-foreground">{t("team.columns.status")}</dt>
        <dd>{t(`team.status.${member.status}`)}</dd>
        {campuses ? (
          <>
            <dt className="text-muted-foreground">{t("team.member.campuses")}</dt>
            <dd>
              {campuses.length === 0 ? (
                <span className="text-muted-foreground">{t("team.member.noCampus")}</span>
              ) : (
                campuses.map((campus, index) => (
                  <span key={campus.id}>
                    {index > 0 ? ", " : ""}
                    {canManageCampuses ? (
                      <Link href={`/${orgSlug}/campuses/${campus.id}`} className="underline">
                        {campus.name}
                      </Link>
                    ) : (
                      campus.name
                    )}
                  </span>
                ))
              )}
              {canManageCampuses ? (
                <p className="text-muted-foreground mt-1">{t("team.member.campusesHint")}</p>
              ) : null}
            </dd>
          </>
        ) : null}
      </dl>

      {canChangeRole ? (
        <section className="grid gap-3">
          <h2 className="font-medium">{t("team.member.infoSection")}</h2>
          <MemberNameForm
            action={updateMemberName.bind(null, orgSlug, member.id)}
            defaultValues={{
              firstName: member.first_name ?? "",
              lastName: member.last_name ?? "",
            }}
          />
        </section>
      ) : null}

      {canChangeRole ? (
        <section className="grid gap-3">
          <h2 className="font-medium">{t("team.member.roleSection")}</h2>
          <ChangeRoleForm
            action={changeMemberRole.bind(null, orgSlug, member.id)}
            roles={roles}
            companies={scopes.companies}
            funders={scopes.funders}
            defaultValues={{
              roleId: member.role_id,
              companyId: member.company_id ?? "",
              funderId: member.funder_id ?? "",
            }}
          />
        </section>
      ) : null}

      <section className="flex flex-wrap gap-3">
        {canCreate && member.status === "invited" ? (
          <form action={resendInvitation.bind(null, orgSlug, member.id)}>
            <Button type="submit" variant="outline">
              {t("team.actions.resend")}
            </Button>
          </form>
        ) : null}
        {canUpdate && member.status === "active" ? (
          <form action={setMemberSuspended.bind(null, orgSlug, member.id, true)}>
            <Button type="submit" variant="outline">
              {t("team.actions.suspend")}
            </Button>
          </form>
        ) : null}
        {canUpdate && member.status === "suspended" ? (
          <form action={setMemberSuspended.bind(null, orgSlug, member.id, false)}>
            <Button type="submit" variant="outline">
              {t("team.actions.reactivate")}
            </Button>
          </form>
        ) : null}
        {canCreate && member.status === "invited" ? (
          <CancelInvitationButton
            action={cancelInvitation.bind(null, orgSlug, member.id)}
            email={member.email ?? ""}
          />
        ) : null}
        {canDelete && member.status !== "invited" ? (
          <RemoveMemberButton
            action={removeMember.bind(null, orgSlug, member.id)}
            memberName={name}
          />
        ) : null}
      </section>

      <Link href={`/${orgSlug}/team`} className="text-muted-foreground text-sm hover:underline">
        {t("team.actions.backToTeam")}
      </Link>
    </div>
  );
}

export default function MemberPage({
  params,
  searchParams,
}: PageProps<"/[orgSlug]/team/[membershipId]">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <Member params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
