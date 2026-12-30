import { NotFoundView } from "@/components/not-found-view";
import { CentreHomeLink } from "@/features/centres/components/centre-home-link";
import { t } from "@/lib/i18n";

// Missing or archived item inside a centre, or one the user has no access to.
// Shown inside the centre layout, so the sidebar stays available.
export default function CentreNotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <NotFoundView body={t("notFound.centreBody")} action={<CentreHomeLink />} />
    </main>
  );
}
