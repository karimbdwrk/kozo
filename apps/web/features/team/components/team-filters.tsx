"use client";

import { MEMBERSHIP_STATUSES } from "@kozo/shared";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";

import { SelectField } from "./role-fields";

// GET form: filters live in the URL (shareable, back button works).
// Choosing a status applies it at once; the button is for the search text
// (Enter works too), and keeps the form usable without JavaScript.
export function TeamFilters({ action, q, status }: { action: string; q: string; status: string }) {
  return (
    <form method="get" action={action} role="search" className="flex flex-wrap items-end gap-3">
      <div className="grid w-full gap-2 sm:w-72">
        <label htmlFor="q" className="text-sm font-medium">
          {t("team.filters.search")}
        </label>
        <Input id="q" name="q" type="search" defaultValue={q} />
      </div>
      <div className="w-40">
        <SelectField
          id="status"
          name="status"
          label={t("team.filters.status")}
          defaultValue={status}
          onChange={(event) => event.currentTarget.form?.requestSubmit()}
        >
          <option value="">{t("team.filters.allStatuses")}</option>
          {MEMBERSHIP_STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(`team.status.${s}`)}
            </option>
          ))}
        </SelectField>
      </div>
      <Button type="submit" variant="outline">
        {t("team.filters.apply")}
      </Button>
    </form>
  );
}
