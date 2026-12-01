import Link from "next/link";
import { Suspense } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { ChangePasswordForm } from "@/features/account/components/change-password-form";
import { MyNameForm } from "@/features/account/components/my-name-form";
import { getMyProfile, hasVerifiedTotp, listMyCentres } from "@/features/account/queries";
import { SignOutButton } from "@/features/auth/components/sign-out-button";
import { roleLabel } from "@/features/team/role-label";
import { requireAal2 } from "@/lib/auth/guards";
import { isMessageKey, t } from "@/lib/i18n";

const NOTICES: Record<string, string> = {
  nameSaved: "account.notices.nameSaved",
  passwordChanged: "account.notices.passwordChanged",
};

async function Account({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAal2();
  const [profile, centres, totp, raw] = await Promise.all([
    getMyProfile(user.id),
    listMyCentres(user.id),
    hasVerifiedTotp(),
    searchParams,
  ]);
  const notice = typeof raw.notice === "string" ? NOTICES[raw.notice] : undefined;

  return (
    <div className="grid max-w-2xl gap-8">
      {notice && isMessageKey(notice) ? (
        <Alert role="status">
          <AlertDescription>{t(notice)}</AlertDescription>
        </Alert>
      ) : null}

      <section className="grid gap-3">
        <h2 className="text-lg font-medium">{t("account.sections.info")}</h2>
        <dl className="grid grid-cols-[10rem_1fr] gap-y-2 text-sm">
          <dt className="text-muted-foreground">{t("auth.fields.email")}</dt>
          <dd>{profile?.email ?? user.email}</dd>
        </dl>
        <MyNameForm
          defaultValues={{ firstName: profile?.firstName ?? "", lastName: profile?.lastName ?? "" }}
        />
      </section>

      <section className="grid gap-3">
        <h2 className="text-lg font-medium">{t("account.sections.password")}</h2>
        <ChangePasswordForm />
      </section>

      <section className="grid gap-2">
        <h2 className="text-lg font-medium">{t("account.sections.security")}</h2>
        <p className="text-sm">
          {totp ? t("account.security.totpOn") : t("account.security.totpOff")}
        </p>
        <p className="text-muted-foreground text-sm">{t("account.security.lostDevice")}</p>
      </section>

      <section className="grid gap-3">
        <h2 className="text-lg font-medium">{t("account.sections.centres")}</h2>
        {centres.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t("account.centres.empty")}</p>
        ) : (
          <ul className="grid gap-2">
            {centres.map((m) => (
              <li
                key={m.membershipId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
              >
                <div className="grid gap-0.5">
                  <span className="font-medium">
                    {m.centre?.name ?? t("account.centres.unavailable")}
                  </span>
                  <span className="text-muted-foreground">
                    {roleLabel(m.role)} · {t(`team.status.${m.status}`)}
                  </span>
                </div>
                {m.centre && m.status === "active" ? (
                  <Link href={`/${m.centre.slug}`} className="underline">
                    {t("account.centres.open")}
                  </Link>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div>
        <SignOutButton />
      </div>
    </div>
  );
}

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <main className="grid gap-6 px-4 py-6">
      <div className="grid gap-1">
        <Link href="/" className="text-muted-foreground text-sm hover:underline">
          {t("account.back")}
        </Link>
        <h1 className="text-2xl font-semibold">{t("account.title")}</h1>
      </div>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <Account searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
