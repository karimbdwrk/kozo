"use client";

import { createColumnHelper, tableFeatures, useTable } from "@tanstack/react-table";
import Link from "next/link";
import { useMemo } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { t } from "@/lib/i18n";

import { roleLabel } from "../role-label";
import { CancelInvitationButton } from "./cancel-invitation-button";
import { StatusBadge } from "./status-badge";

export type TeamRow = {
  id: string;
  name: string;
  email: string;
  roleName: string;
  roleSystemKey: string | null;
  status: "invited" | "active" | "suspended";
};

type SortField = "last_name" | "email" | "role_name" | "status";
export type SortLinks = Record<SortField, { href: string; direction: "asc" | "desc" | null }>;

// Sorting and pagination happen on the server (URL params): the table only
// renders the current page. Header links switch the sort.
const features = tableFeatures({});
const helper = createColumnHelper<typeof features, TeamRow>();

function SortHeader({ label, link }: { label: string; link: SortLinks[SortField] }) {
  const arrow = link.direction === "asc" ? " ↑" : link.direction === "desc" ? " ↓" : "";
  return (
    <Link href={link.href} className="hover:underline" scroll={false}>
      {label}
      {arrow ? <span aria-hidden="true">{arrow}</span> : null}
      {link.direction ? (
        <span className="sr-only">
          {link.direction === "asc" ? t("team.list.sortedAsc") : t("team.list.sortedDesc")}
        </span>
      ) : null}
    </Link>
  );
}

function initials(name: string, email: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const fromName =
    parts.length > 1 ? `${parts[0]?.[0] ?? ""}${parts.at(-1)?.[0] ?? ""}` : (parts[0]?.[0] ?? "");
  return (fromName || email.charAt(0)).toLocaleUpperCase("fr-FR");
}

// Columns that give way on small screens: their content then shows under the
// name, so nothing is lost and the table never overflows the screen.
const COLUMN_CLASS: Record<string, string> = {
  // Table cells do not wrap by default: the name and e-mail may, on a phone.
  name: "w-full whitespace-normal",
  roleName: "hidden sm:table-cell",
  // On a phone, cancelling an invitation is done from the member's page.
  actions: "hidden text-right sm:table-cell",
};

export function TeamTable({
  rows,
  sortLinks,
  memberHref,
  cancelInvitation,
}: {
  rows: TeamRow[];
  sortLinks: SortLinks;
  memberHref: string;
  // Bound server action (centre already set); absent without team:create.
  cancelInvitation?: ((membershipId: string) => Promise<void>) | undefined;
}) {
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor("name", {
          header: () => <SortHeader label={t("team.columns.name")} link={sortLinks.last_name} />,
          cell: (info) => {
            const member = info.row.original;
            const role = roleLabel({ name: member.roleName, system_key: member.roleSystemKey });
            return (
              <span className="flex min-w-0 items-center gap-3">
                <span
                  aria-hidden
                  className="bg-muted text-muted-foreground grid size-9 shrink-0 place-items-center rounded-full text-xs font-semibold"
                >
                  {initials(member.name, member.email)}
                </span>
                <span className="grid min-w-0 gap-0.5">
                  {/* The link covers the whole row (::after), so the row is the target. */}
                  <Link
                    href={`${memberHref}/${member.id}`}
                    className="focus-visible:after:ring-ring font-medium [overflow-wrap:anywhere] outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset"
                  >
                    {member.name || t("team.list.noName")}
                  </Link>
                  <span className="text-muted-foreground text-xs [overflow-wrap:anywhere]">
                    {member.email}
                    <span className="sm:hidden"> · {role}</span>
                  </span>
                </span>
              </span>
            );
          },
        }),
        helper.accessor("roleName", {
          header: () => <SortHeader label={t("team.columns.role")} link={sortLinks.role_name} />,
          cell: (info) =>
            roleLabel({ name: info.getValue(), system_key: info.row.original.roleSystemKey }),
        }),
        helper.accessor("status", {
          header: () => <SortHeader label={t("team.columns.status")} link={sortLinks.status} />,
          cell: (info) => <StatusBadge status={info.getValue()} />,
        }),
        helper.display({
          id: "actions",
          header: () => <span className="sr-only">{t("team.columns.actions")}</span>,
          cell: (info) =>
            cancelInvitation && info.row.original.status === "invited" ? (
              // Above the row link, so the button keeps its own click.
              <span className="relative z-10">
                <CancelInvitationButton
                  size="sm"
                  email={info.row.original.email}
                  action={cancelInvitation.bind(null, info.row.original.id)}
                />
              </span>
            ) : null,
        }),
      ]),
    [sortLinks, memberHref, cancelInvitation],
  );

  const table = useTable({ features, columns, data: rows });

  return (
    <div className="ring-foreground/10 overflow-hidden rounded-xl ring-1">
      <Table>
        <TableHeader className="bg-muted/40">
          {table.getHeaderGroups().map((group) => (
            <TableRow key={group.id} className="hover:bg-transparent">
              {group.headers.map((header) => (
                <TableHead
                  key={header.id}
                  scope="col"
                  className={`text-muted-foreground px-4 text-xs font-medium ${COLUMN_CLASS[header.column.id] ?? ""}`}
                >
                  {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.map((row) => (
            // Pressed feedback is instant; only the colour changes.
            <TableRow
              key={row.id}
              className="active:bg-muted relative cursor-pointer active:duration-0"
            >
              {row.getAllCells().map((cell) => (
                <TableCell
                  key={cell.id}
                  className={`px-4 py-3 ${COLUMN_CLASS[cell.column.id] ?? ""}`}
                >
                  <table.FlexRender cell={cell} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
