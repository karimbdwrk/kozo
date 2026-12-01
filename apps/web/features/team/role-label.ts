import { isMessageKey, t } from "@/lib/i18n";

// System roles are translated from the message files; custom roles show the
// name the centre gave them.
export function roleLabel(role: { system_key: string | null; name: string }): string {
  const key = role.system_key ? `roles.${role.system_key}` : null;
  return key && isMessageKey(key) ? t(key) : role.name;
}
