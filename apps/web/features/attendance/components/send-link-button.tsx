"use client";

import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import type { ActionState } from "@/features/auth/action-state";
import { FormError } from "@/features/auth/components/form-error";
import { useServerAction } from "@/features/auth/components/use-server-action";
import { t } from "@/lib/i18n";

// "Envoyer un lien par e-mail" for one learner who cannot scan.
export function SendLinkButton({
  action,
  membershipId,
  resend,
  onSent,
}: {
  action: (prev: ActionState, input: unknown) => Promise<ActionState>;
  membershipId: string;
  // A link already works: sending again replaces it.
  resend: boolean;
  onSent: () => void;
}) {
  const { state, submit, pending } = useServerAction(action);
  const sent = state.data?.linkSent === membershipId;

  useEffect(() => {
    if (sent) onSent();
  }, [sent, onSent]);

  return (
    <span className="grid gap-1">
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={pending}
        onClick={() => submit({ membershipId })}
      >
        {pending
          ? t("attendance.link.sending")
          : resend
            ? t("attendance.link.resend")
            : t("attendance.link.send")}
      </Button>
      <FormError error={state.error} />
    </span>
  );
}
