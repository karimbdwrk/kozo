"use client";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

// Removing someone from the centre asks for confirmation. Their account and
// their memberships in other centres are kept.
export function RemoveMemberButton({
  action,
  memberName,
}: {
  action: () => Promise<void>;
  memberName: string;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        {t("team.actions.remove")}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("team.remove.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("team.remove.description").replace("{name}", memberName)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("team.remove.cancel")}</AlertDialogCancel>
          <form action={action}>
            <Button type="submit" variant="destructive">
              {t("team.remove.confirm")}
            </Button>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
