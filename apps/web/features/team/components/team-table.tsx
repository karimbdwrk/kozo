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

const STATUS_CLASS: Record<TeamRow["status"], string> = {
  active: "text-foreground",
  invited: "text-muted-foreground",
  suspended: "text-destructive",
};

export function TeamTable({
  rows,
  sortLinks,
  memberHref,
}: {
  rows: TeamRow[];
  sortLinks: SortLinks;
  memberHref: string;
}) {
  const columns = useMemo(
    () =>
      helper.columns([
        helper.accessor("name", {
          header: () => <SortHeader label={t("team.columns.name")} link={sortLinks.last_name} />,
          cell: (info) => (
            <Link
              href={`${memberHref}/${info.row.original.id}`}
              className="font-medium hover:underline"
            >
              {info.getValue() || t("team.list.noName")}
            </Link>
          ),
        }),
        helper.accessor("email", {
          header: () => <SortHeader label={t("team.columns.email")} link={sortLinks.email} />,
          cell: (info) => info.getValue(),
        }),
        helper.accessor("roleName", {
          header: () => <SortHeader label={t("team.columns.role")} link={sortLinks.role_name} />,
          cell: (info) =>
            roleLabel({ name: info.getValue(), system_key: info.row.original.roleSystemKey }),
        }),
        helper.accessor("status", {
          header: () => <SortHeader label={t("team.columns.status")} link={sortLinks.status} />,
          cell: (info) => (
            <span className={STATUS_CLASS[info.getValue()]}>
              {t(`team.status.${info.getValue()}`)}
            </span>
          ),
        }),
      ]),
    [sortLinks, memberHref],
  );

  const table = useTable({ features, columns, data: rows });

  return (
    <Table>
      <TableHeader>
        {table.getHeaderGroups().map((group) => (
          <TableRow key={group.id}>
            {group.headers.map((header) => (
              <TableHead key={header.id} scope="col">
                {header.isPlaceholder ? null : <table.FlexRender header={header} />}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {table.getRowModel().rows.map((row) => (
          <TableRow key={row.id}>
            {row.getAllCells().map((cell) => (
              <TableCell key={cell.id}>
                <table.FlexRender cell={cell} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
