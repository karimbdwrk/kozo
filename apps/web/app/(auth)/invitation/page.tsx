import { invitationLinkSchema } from "@kozo/shared";
import Link from "next/link";
import { Suspense } from "react";

import { acceptInvitation } from "@/features/auth/actions";
import { AuthCard } from "@/features/auth/components/auth-card";
import { PendingSubmitButton } from "@/features/auth/components/pending-submit-button";
import { t } from "@/lib/i18n";

// Opening the link does nothing by itself: the token is used on click only.
async function AcceptForm({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const parsed = invitationLinkSchema.safeParse({
    tokenHash: params.token_hash,
    type: params.type,
  });

  if (!parsed.success) {
    return (
      <div className="grid gap-4">
        <p role="alert" className="text-destructive text-sm">
          {t("auth.errors.linkInvalid")}
        </p>
        <Link href="/login" className="text-sm underline">
          {t("common.backToSignIn")}
        </Link>
      </div>
    );
  }

  return (
    <form action={acceptInvitation} className="grid gap-4">
      <input type="hidden" name="tokenHash" value={parsed.data.tokenHash} />
      <input type="hidden" name="type" value={parsed.data.type} />
      <p className="text-sm">{t("auth.invitation.steps")}</p>
      <PendingSubmitButton>{t("auth.invitation.submit")}</PendingSubmitButton>
    </form>
  );
}

export default function InvitationPage({ searchParams }: PageProps<"/invitation">) {
  return (
    <AuthCard title={t("auth.invitation.title")} description={t("auth.invitation.description")}>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <AcceptForm searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
