import { Suspense } from "react";

import { AuthCard } from "@/features/auth/components/auth-card";
import { SetPasswordForm } from "@/features/auth/components/set-password-form";
import { requireUser } from "@/lib/auth/guards";
import { t } from "@/lib/i18n";
import { readOwnName } from "@/lib/profile-name";

// The person's own name, pre-filled (set by the inviter, or at sign-up); they
// can correct it here. Read by the server: see lib/profile-name.ts.
async function Form() {
  const user = await requireUser();
  const name = await readOwnName(user.id);
  return <SetPasswordForm firstName={name.firstName} lastName={name.lastName} />;
}

// Reached from an invitation or password-reset link (the proxy requires a session).
export default function SetPasswordPage() {
  return (
    <AuthCard title={t("auth.setPassword.title")} description={t("auth.setPassword.description")}>
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <Form />
      </Suspense>
    </AuthCard>
  );
}
