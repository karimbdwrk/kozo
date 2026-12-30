import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { ChangePasswordForm } from "@/features/account/components/change-password-form";
import { MyNameForm } from "@/features/account/components/my-name-form";
import { getMyProfile, hasVerifiedTotp, listMyCentres } from "@/features/account/queries";
import { signOut } from "@/features/auth/actions";
import { roleLabel } from "@/features/team/role-label";
import { requireAal2 } from "@/lib/auth/guards";
import { isMessageKey, t } from "@/lib/i18n";

const NOTICES: Record<string, string> = {
  nameSaved: "account.notices.nameSaved",
  passwordChanged: "account.notices.passwordChanged",
};

// Pressed feedback is instant (no delay on the way in), and only colour
// changes: nothing moves, so it needs no reduced-motion variant.
const ROW_FEEDBACK =
  "transition-colors duration-150 hover:bg-muted/60 active:bg-muted active:duration-0 focus-visible:bg-muted/60 focus-visible:outline-none";

function initials(firstName: string, lastName: string, email: string): string {
  const fromName = `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`;
  return (fromName || email.charAt(0)).toLocaleUpperCase("fr-FR");
}

// One group of the page, like a section of the system settings: a small
// heading above, the content in a single card below.
function Group({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="grid gap-2">
      <h2 id={id} className="text-muted-foreground px-1 text-sm font-medium">
        {title}
      </h2>
      <div className="bg-card ring-foreground/10 overflow-hidden rounded-xl ring-1">{children}</div>
      {description ? (
        <p className="text-muted-foreground px-1 text-sm leading-relaxed">{description}</p>
      ) : null}
    </section>
  );
}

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
  const firstName = profile?.firstName ?? "";
  const lastName = profile?.lastName ?? "";
  const email = profile?.email || user.email || "";
  const fullName = `${firstName} ${lastName}`.trim();

  return (
    <div className="grid gap-8">
      <header className="grid gap-5">
        <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em] sm:text-3xl">
          {t("account.title")}
        </h1>
        <div className="flex items-center gap-4">
          <span
            aria-hidden
            className="bg-primary text-primary-foreground grid size-14 shrink-0 place-items-center rounded-full text-lg font-semibold tracking-wide"
          >
            {initials(firstName, lastName, email)}
          </span>
          <div className="grid min-w-0 gap-0.5">
            {fullName ? <p className="truncate text-lg font-medium">{fullName}</p> : null}
            <p className="text-muted-foreground truncate text-sm">{email}</p>
          </div>
        </div>
      </header>

      {notice && isMessageKey(notice) ? (
        <Alert role="status">
          <AlertDescription>{t(notice)}</AlertDescription>
        </Alert>
      ) : null}

      <Group id="account-info" title={t("account.sections.info")}>
        <dl className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b px-4 py-3 text-sm">
          <dt className="text-muted-foreground">{t("auth.fields.email")}</dt>
          <dd className="min-w-0 truncate">{email}</dd>
        </dl>
        <div className="p-4">
          <MyNameForm defaultValues={{ firstName, lastName }} />
        </div>
      </Group>

      <Group id="account-password" title={t("account.sections.password")}>
        <div className="p-4">
          <ChangePasswordForm />
        </div>
      </Group>

      <Group
        id="account-security"
        title={t("account.sections.security")}
        description={t("account.security.lostDevice")}
      >
        <div className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
          <span>{t("account.security.totpLabel")}</span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${
              totp
                ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                : "bg-muted text-muted-foreground"
            }`}
          >
            <span
              aria-hidden
              className={`size-1.5 rounded-full ${totp ? "bg-emerald-600" : "bg-muted-foreground"}`}
            />
            {totp ? t("account.security.on") : t("account.security.off")}
          </span>
        </div>
      </Group>

      <Group id="account-centres" title={t("account.sections.centres")}>
        {centres.length === 0 ? (
          <p className="text-muted-foreground px-4 py-3 text-sm">{t("account.centres.empty")}</p>
        ) : (
          <ul className="divide-y">
            {centres.map((m) => {
              const details = (
                <span className="grid min-w-0 gap-0.5">
                  <span className="truncate font-medium">
                    {m.centre?.name ?? t("account.centres.unavailable")}
                  </span>
                  <span className="text-muted-foreground truncate">
                    {roleLabel(m.role)} · {t(`team.status.${m.status}`)}
                  </span>
                </span>
              );
              return (
                <li key={m.membershipId}>
                  {m.centre && m.status === "active" ? (
                    <Link
                      href={`/${m.centre.slug}`}
                      className={`flex items-center justify-between gap-4 px-4 py-3 text-sm ${ROW_FEEDBACK}`}
                    >
                      {details}
                      <span aria-hidden className="text-muted-foreground text-lg leading-none">
                        ›
                      </span>
                    </Link>
                  ) : (
                    <div className="px-4 py-3 text-sm">{details}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Group>

      <form
        action={signOut}
        className="bg-card ring-foreground/10 overflow-hidden rounded-xl ring-1"
      >
        <button
          type="submit"
          className={`text-destructive w-full px-4 py-3 text-center text-sm font-medium ${ROW_FEEDBACK}`}
        >
          {t("common.signOut")}
        </button>
      </form>
    </div>
  );
}

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    // Light grey page behind white cards: the groups stand out without heavy borders.
    <div className="bg-muted/50 flex-1">
      <main className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-8 sm:py-12">
        <nav>
          <Link
            href="/"
            className="text-muted-foreground hover:text-foreground text-sm transition-colors"
          >
            {t("account.back")}
          </Link>
        </nav>
        <Suspense fallback={<p>{t("common.loading")}</p>}>
          <Account searchParams={searchParams} />
        </Suspense>
      </main>
    </div>
  );
}
