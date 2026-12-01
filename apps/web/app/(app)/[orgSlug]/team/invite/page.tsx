import Link from "next/link";
import { Suspense } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { requireCentre, requirePermission } from "@/features/centres/queries";
import { inviteMember } from "@/features/team/actions";
import { InviteMemberForm } from "@/features/team/components/invite-member-form";
import { listAssignableRoles, listScopes } from "@/features/team/queries";
import { isEmailConfigured } from "@/lib/email/send";
import { t } from "@/lib/i18n";

async function Invite({ params }: { params: Promise<{ orgSlug: string }> }) {
  const { orgSlug } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "team", "create");

  const [roles, scopes] = await Promise.all([
    listAssignableRoles(centre.organization.id),
    listScopes(centre),
  ]);

  return (
    <>
      {isEmailConfigured() ? null : (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{t("team.invite.emailNotConfigured")}</AlertDescription>
        </Alert>
      )}
      <InviteMemberForm
        action={inviteMember.bind(null, orgSlug)}
        roles={roles}
        companies={scopes.companies}
        funders={scopes.funders}
      />
      <Link href={`/${orgSlug}/team`} className="text-muted-foreground text-sm hover:underline">
        {t("team.actions.backToTeam")}
      </Link>
    </>
  );
}

export default function InvitePage({ params }: PageProps<"/[orgSlug]/team/invite">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">{t("team.invite.title")}</h1>
        <p className="text-muted-foreground max-w-xl">{t("team.invite.description")}</p>
      </div>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <Invite params={params} />
      </Suspense>
    </main>
  );
}
