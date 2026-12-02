"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { totpCodeSchema } from "@kozo/shared";
import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";

import { Button, buttonVariants } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { confirmMfaEnrollment, startMfaEnrollment } from "@/features/auth/actions";
import { t } from "@/lib/i18n";

import { FormError } from "./form-error";
import { FormField } from "./form-field";
import { useServerAction } from "./use-server-action";

type Enrollment = { factorId: string; qrCode: string; secret: string };

export function MfaEnroll() {
  const [enrollment, setEnrollment] = useState<Enrollment | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [starting, startTransition] = useTransition();

  const start = () => {
    startTransition(async () => {
      const result: ActionState = await startMfaEnrollment();
      const data = result.data;
      if (result.error || !data?.factorId || !data.qrCode || !data.secret) {
        setStartError(result.error ?? "common.genericError");
        return;
      }
      setStartError(null);
      setEnrollment({ factorId: data.factorId, qrCode: data.qrCode, secret: data.secret });
    });
  };

  if (!enrollment) {
    return (
      <div className="grid gap-6">
        <section className="grid gap-3 rounded-lg border p-4" aria-labelledby="kozo-app-title">
          <h2 id="kozo-app-title" className="font-medium">
            {t("auth.mfaEnroll.kozoApp.title")}
          </h2>
          <ol className="grid list-decimal gap-1 pl-5 text-sm">
            <li>{t("auth.mfaEnroll.kozoApp.step1")}</li>
            <li>{t("auth.mfaEnroll.kozoApp.step2")}</li>
            <li>{t("auth.mfaEnroll.kozoApp.step3")}</li>
          </ol>
          <ContinueAfterApp />
        </section>
        <section className="grid gap-3" aria-labelledby="other-app-title">
          <h2 id="other-app-title" className="font-medium">
            {t("auth.mfaEnroll.otherApp.title")}
          </h2>
          <FormError error={startError} />
          <p className="text-sm">{t("auth.mfaEnroll.step1")}</p>
          <Button type="button" variant="outline" onClick={start} disabled={starting}>
            {starting ? t("common.loading") : t("auth.mfaEnroll.start")}
          </Button>
        </section>
      </div>
    );
  }

  return <MfaEnrollConfirm enrollment={enrollment} />;
}

// The app enrolls the factor on the phone, which signs this browser out
// (Supabase revokes other sessions). A plain link: the session may already be
// gone, so no Server Action here. If the app has not finished yet, the proxy
// simply brings the user back to this page.
function ContinueAfterApp() {
  return (
    <Link href="/login" prefetch={false} className={buttonVariants()}>
      {t("auth.mfaEnroll.kozoApp.continue")}
    </Link>
  );
}

function MfaEnrollConfirm({ enrollment }: { enrollment: Enrollment }) {
  const { state, submit, pending } = useServerAction(confirmMfaEnrollment);
  const form = useForm({
    resolver: zodResolver(totpCodeSchema),
    defaultValues: { code: "" },
  });

  return (
    <div className="grid gap-4">
      <p className="text-sm">{t("auth.mfaEnroll.step2")}</p>
      <Image
        src={enrollment.qrCode}
        alt={t("auth.mfaEnroll.qrAlt")}
        width={192}
        height={192}
        unoptimized
        className="mx-auto rounded-md bg-white p-2"
      />
      <div className="grid gap-1">
        <p className="text-muted-foreground text-sm">{t("auth.mfaEnroll.manualKey")}</p>
        <code className="bg-muted rounded-md px-2 py-1 font-mono text-sm break-all select-all">
          {enrollment.secret}
        </code>
      </div>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={form.handleSubmit((values) =>
          submit({ ...values, factorId: enrollment.factorId }),
        )}
      >
        <FormError error={state.error} />
        <FormField
          id="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          label={t("auth.fields.totpCode")}
          hint={t("auth.mfaEnroll.step3")}
          error={form.formState.errors.code?.message ?? state.fieldErrors?.code}
          {...form.register("code")}
        />
        <Button type="submit" disabled={pending}>
          {pending ? t("common.loading") : t("auth.mfaEnroll.submit")}
        </Button>
      </form>
    </div>
  );
}
