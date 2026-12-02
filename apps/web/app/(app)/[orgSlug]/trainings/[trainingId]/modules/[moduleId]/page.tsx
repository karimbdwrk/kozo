import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { requireCentre, requirePermission } from "@/features/centres/queries";
import { updateModule } from "@/features/planning/actions";
import { ModuleForm } from "@/features/planning/components/module-form";
import { getModule, getTraining, toModuleFormValues } from "@/features/planning/queries";
import { t } from "@/lib/i18n";

async function EditModule({
  params,
}: {
  params: Promise<{ orgSlug: string; trainingId: string; moduleId: string }>;
}) {
  const { orgSlug, trainingId, moduleId } = await params;
  const centre = await requireCentre(orgSlug);
  requirePermission(centre, "planning", "update");

  if (!z.uuid().safeParse(trainingId).success || !z.uuid().safeParse(moduleId).success) notFound();
  const [training, module] = await Promise.all([
    getTraining(centre.organization.id, trainingId),
    getModule(centre.organization.id, trainingId, moduleId),
  ]);
  if (!training || !module || module.archived_at !== null) notFound();

  return (
    <>
      <Link
        href={`/${orgSlug}/trainings/${training.id}`}
        className="text-muted-foreground text-sm hover:underline"
      >
        {t("planning.modules.back").replace("{training}", training.name)}
      </Link>
      <h1 className="text-2xl font-semibold">{t("planning.modules.edit.title")}</h1>
      <ModuleForm
        action={updateModule.bind(null, orgSlug, training.id, module.id)}
        defaultValues={toModuleFormValues(module)}
        submitLabel="planning.actions.save"
      />
    </>
  );
}

export default function EditModulePage({
  params,
}: PageProps<"/[orgSlug]/trainings/[trainingId]/modules/[moduleId]">) {
  return (
    <main className="grid gap-4 px-4 py-6">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <EditModule params={params} />
      </Suspense>
    </main>
  );
}
