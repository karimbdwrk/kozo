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

export function CancelInvitationButton({
  action,
  email,
  size = "default",
}: {
  action: () => Promise<void>;
  email: string;
  size?: "default" | "sm";
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="outline" size={size} />}>
        {t("team.actions.cancelInvitation")}
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t("team.cancel.title")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t("team.cancel.description").replace("{email}", email)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("team.cancel.back")}</AlertDialogCancel>
          <form action={action}>
            <Button type="submit" variant="destructive">
              {t("team.cancel.confirm")}
            </Button>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
