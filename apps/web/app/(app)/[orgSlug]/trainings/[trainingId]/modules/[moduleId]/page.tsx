import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";

import { requireCentre, requirePermission } from "@/features/centres/queries";
import { updateModule } from "@/features/planning/actions";
import { BackLink, CARD, PAGE_TITLE } from "@/features/planning/components/list-ui";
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
      <header className="grid gap-3">
        <BackLink href={`/${orgSlug}/trainings/${training.id}`}>
          {t("planning.modules.back").replace("{training}", training.name)}
        </BackLink>
        <h1 className={PAGE_TITLE}>{t("planning.modules.edit.title")}</h1>
      </header>
      <div className={`${CARD} p-4 sm:p-5`}>
        <ModuleForm
          action={updateModule.bind(null, orgSlug, training.id, module.id)}
          defaultValues={toModuleFormValues(module)}
          submitLabel="planning.actions.save"
        />
      </div>
    </>
  );
}

export default function EditModulePage({
  params,
}: PageProps<"/[orgSlug]/trainings/[trainingId]/modules/[moduleId]">) {
  return (
    <main className="mx-auto grid w-full max-w-2xl gap-6 px-4 py-6 sm:py-8">
      <Suspense fallback={<p>{t("common.loading")}</p>}>
        <EditModule params={params} />
      </Suspense>
    </main>
  );
}
