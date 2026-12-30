import Link from "next/link";

import { NotFoundView } from "@/components/not-found-view";
import { buttonVariants } from "@/components/ui/button";
import { t } from "@/lib/i18n";

// Unknown address anywhere on the site, or a centre the user cannot open.
export default function NotFound() {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <NotFoundView
        body={t("notFound.body")}
        action={
          <Link href="/" className={buttonVariants({ size: "lg", className: "px-4" })}>
            {t("notFound.home")}
          </Link>
        }
      />
    </main>
  );
}
