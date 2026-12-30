import { ChevronLeft } from "lucide-react";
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
      <header className="grid gap-3">
        <Link
          href={`/${orgSlug}/trainings/${training.id}`}
          className="text-muted-foreground hover:text-foreground -ml-1 inline-flex w-fit max-w-full items-center gap-0.5 rounded-md py-1 pr-2 text-sm transition-colors duration-150"
        >
          <ChevronLeft aria-hidden className="size-4 shrink-0" />
          <span className="truncate">
            {t("planning.modules.back").replace("{training}", training.name)}
          </span>
        </Link>
        <h1 className="text-2xl leading-tight font-semibold tracking-[-0.02em] sm:text-3xl">
          {t("planning.modules.edit.title")}
        </h1>
      </header>
      <div className="bg-card ring-foreground/10 rounded-xl p-4 ring-1 sm:p-5">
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
