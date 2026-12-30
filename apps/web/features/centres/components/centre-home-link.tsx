"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { buttonVariants } from "@/components/ui/button";
import { t } from "@/lib/i18n";

// not-found pages receive no params: read the centre from the URL.
export function CentreHomeLink() {
  const params = useParams<{ orgSlug?: string }>();
  const href = params.orgSlug ? `/${params.orgSlug}` : "/";
  return (
    <Link href={href} className={buttonVariants({ size: "lg", className: "px-4" })}>
      {t("notFound.centreHome")}
    </Link>
  );
}
