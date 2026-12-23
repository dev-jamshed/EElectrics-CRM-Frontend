import type { ColumnDef } from "@tanstack/react-table";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Edit,
  Eye,
  FileText,
  Link2,
  ListChecks,
  Mail,
  MapPin,
  Paperclip,
  Phone,
  Receipt,
  RefreshCcw,
  Send,
  UserRound
} from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AttachmentCarouselModal, toCarouselItemsFromDocument, type CarouselAttachmentItem } from "@/components/attachment-carousel-modal";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { DataTable } from "@/components/data-table";
import { PdfPreviewDialog } from "@/components/pdf-preview-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  BulkEditDocumentsDialog,
  BulkRecordActionButtons,
  useBulkDocumentMutations
} from "@/features/documents/bulk-edit-documents-dialog";
import { crmApi } from "@/lib/api";
import { cn, currency, displayName, documentTypeLabel, hasDocumentRevisionActivity, plainTextFromHtml } from "@/lib/utils";
import type { DocumentRecord } from "@/types/crm";

type ActivityKind = "CREATED" | "SAVED" | "SENT" | "CONFIRMED" | "PAID" | "CANCELLED";

type LatestActivity = {
  kind: ActivityKind;
  label: string;
  detail: string;
  at: string;
};

export function OverviewPage() {
  const [bulkRows, setBulkRows] = useState<DocumentRecord[]>([]);
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [clearTableSelection, setClearTableSelection] = useState<(() => void) | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);
  const [attachmentViewer, setAttachmentViewer] = useState<{
    title: string;
    items: CarouselAttachmentItem[];
    index: number;
  } | null>(null);

  const { data = [], isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ["documents", "workflow-overview"],
    queryFn: () => crmApi.documents()
  });

  const { updateMutation: bulkUpdateMutation, deleteMutation: bulkDeleteMutation } = useBulkDocumentMutations({
    onUpdated: () => {
      setBulkEditOpen(false);
      clearTableSelection?.();
    },
    onDeleted: () => {
      setBulkDeleteOpen(false);
      clearTableSelection?.();
    }
  });

  const records = Array.isArray(data)
    ? [...data].sort((left, right) => activityTimestamp(right) - activityTimestamp(left))
    : [];
  const savedCount = records.filter((record) => latestActivity(record).kind === "SAVED").length;
  const sentCount = records.filter((record) => latestActivity(record).kind === "SENT").length;
  const completedCount = records.filter((record) => ["CONFIRMED", "PAID"].includes(latestActivity(record).kind)).length;
  const typeCounts = connectedCounts(records);

  const columns: ColumnDef<DocumentRecord>[] = [
    {
      id: "document",
      header: "Document",
      accessorFn: (row) => `${row.documentNo} ${row.caseFile?.serialNo ?? "Standalone"}`,
      cell: ({ row }) => {
        const doc = row.original;
        return (
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1">
              <Link to={`/documents/${doc.id}`} className="font-semibold text-primary hover:underline">
                {doc.documentNo}
              </Link>
              {hasDocumentRevisionActivity(doc) ? (
                <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                  Rev {doc.revisionNo}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-1">
              <TypeBadge type={doc.type} />
              <span className="rounded-md bg-secondary px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                #{doc.caseFile?.serialNo ?? "-"}
              </span>
            </div>
          </div>
        );
      }
    },
    {
      header: "Client & Job",
      accessorFn: (row) =>
        `${displayName(row.client)} ${row.client?.email ?? ""} ${plainTextFromHtml(row.jobTitle)} ${row.postalCode ?? ""}`,
      cell: ({ row }) => {
        const doc = row.original;
        const clientLabel = displayName(doc.client);
        const locationSummary = [doc.postalCode, doc.addressLine].filter(Boolean).join(" · ");
        return (
          <div className="flex min-w-0 max-w-[240px] items-start gap-2">
            <span className="mt-0.5 hidden h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary text-xs font-bold text-foreground/80 xl:flex">
              {clientInitials(clientLabel)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold text-foreground">{clientLabel}</div>
              <div className="mt-0.5 line-clamp-1 break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">
                {plainTextFromHtml(doc.jobTitle) || doc.client?.email || "No description"}
              </div>
              {locationSummary ? (
                <div className="mt-0.5 truncate text-[11px] text-muted-foreground/80">{locationSummary}</div>
              ) : null}
            </div>
          </div>
        );
      }
    },
    {
      id: "activity",
      header: "Latest Activity",
      accessorFn: (row) => latestActivity(row).kind,
      cell: ({ row }) => {
        const doc = row.original;
        const activity = latestActivity(doc);
        return (
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1">
              <ActivityBadge kind={activity.kind} label={activity.label} />
              <EmailBadge status={normalizeEmailStatus(doc.emailStatus)} />
            </div>
            <div className="truncate text-[11px] text-muted-foreground">
              {formatDateTime(activity.at)}
            </div>
          </div>
        );
      }
    },
    {
      id: "workflowStatus",
      header: "Workflow & Case",
      accessorFn: (row) => workflowStatus(row).key,
      cell: ({ row }) => {
        const doc = row.original;
        const workflow = workflowStatus(doc);
        return (
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-1">
              <StatusBadge status={workflow.key} label={workflow.label} />
            </div>
            <ConnectedTypeSummary records={connectedRecordsFor(doc, records)} />
          </div>
        );
      }
    },
    {
      header: "Amount",
      accessorFn: (row) => Number(row.total ?? row.price ?? 0),
      cell: ({ row }) => {
        const doc = row.original;
        const total = Number(doc.total ?? doc.price ?? 0);
        const paid = Number(doc.paidAmount ?? 0);
        const isPartial = paid > 0 && paid < total;
        return (
          <div className="whitespace-nowrap">
            <div className="font-semibold tabular-nums text-foreground">
              {doc.type === "BOOKING" && total === 0 ? "-" : currency(total)}
            </div>
            {isPartial ? (
              <div className="mt-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                Paid {currency(paid)}
              </div>
            ) : null}
          </div>
        );
      }
    },
    {
      id: "actions",
      header: "Action",
      enableSorting: false,
      cell: ({ row }) => {
        const doc = row.original;
        return (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Preview PDF for ${doc.documentNo}`}
              className="h-8 w-8 rounded-xl text-muted-foreground hover:bg-secondary hover:text-foreground"
              onClick={() => setPreviewDoc(doc)}
            >
              <Eye className="h-4 w-4" />
            </Button>
            <Button asChild size="sm" variant="ghost" className="h-8 rounded-xl px-2 font-semibold text-primary hover:bg-primary/10 hover:text-primary">
              <Link to={`/documents/${doc.id}`}>
                Open <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        );
      }
    }
  ];

  return (
    <div className="mx-auto max-w-[1540px] space-y-5 overflow-x-hidden">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary">
            <Activity className="h-3.5 w-3.5" /> Live Workflow
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Overview</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Latest saved, sent, confirmed and paid activity across bookings, invoices and quotations.
          </p>
        </div>
        <Button type="button" variant="outline" className="h-10 self-start rounded-xl border-border/70 bg-card shadow-sm sm:self-auto" onClick={() => refetch()} loading={isFetching}>
          <RefreshCcw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <SummaryMetric
          icon={FileText}
          label="All Records"
          value={records.length}
          caption={`${typeCounts.BOOKING} B · ${typeCounts.INVOICE} I · ${typeCounts.QUOTATION} Q`}
        />
        <SummaryMetric icon={Clock3} label="Saved Drafts" value={savedCount} caption="Waiting to be sent" tone="amber" />
        <SummaryMetric icon={Send} label="Latest Sent" value={sentCount} caption="Awaiting client response" tone="blue" />
        <SummaryMetric icon={CheckCircle2} label="Completed" value={completedCount} caption="Confirmed or paid" tone="green" />
      </section>

      <section className="rounded-3xl border border-border/50 bg-card/75 p-3 shadow-apple backdrop-blur-xl sm:p-5">
        <div className="mb-4 flex flex-col gap-2 px-1 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <CalendarClock className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-foreground">Latest Workflow Activity</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Click any row to inspect client info, line items, notes, and connected records.
              </p>
            </div>
          </div>
          <span className="self-start rounded-full border border-border/60 bg-secondary/60 px-3 py-1 text-[11px] font-medium text-muted-foreground sm:self-auto">
            Sorted by newest activity
          </span>
        </div>

        {isLoading ? (
          <div className="rounded-2xl border border-dashed border-border/70 bg-background/60 py-16 text-center text-sm text-muted-foreground">
            Loading latest workflow...
          </div>
        ) : isError ? (
          <div className="rounded-2xl border border-dashed border-primary/30 bg-primary/5 py-16 text-center text-sm text-muted-foreground">
            Unable to load workflow records. Use Refresh to try again.
          </div>
        ) : (
          <DataTable
            data={records}
            columns={columns}
            searchPlaceholder="Search document, client, postcode or job"
            dateFilter={{ label: "Latest activity date", getValue: (record) => latestActivity(record).at }}
            filters={[
              {
                id: "type",
                label: "All types",
                options: [
                  { label: "Bookings", value: "BOOKING" },
                  { label: "Invoices", value: "INVOICE" },
                  { label: "Quotations", value: "QUOTATION" }
                ]
              },
              {
                id: "activity",
                label: "All activity",
                options: [
                  { label: "Created", value: "CREATED" },
                  { label: "Saved", value: "SAVED" },
                  { label: "Sent", value: "SENT" },
                  { label: "Confirmed", value: "CONFIRMED" },
                  { label: "Paid", value: "PAID" },
                  { label: "Cancelled", value: "CANCELLED" }
                ]
              }
            ]}
            getMobileTitle={(record) => (
              <span className="flex items-center gap-2">
                <span className="font-bold text-primary">{record.documentNo}</span>
                <span className="truncate font-semibold text-foreground">{displayName(record.client)}</span>
              </span>
            )}
            getMobileDescription={(record) => {
              const title = plainTextFromHtml(record.jobTitle) || "No description";
              return record.postalCode ? `${title} · ${record.postalCode}` : title;
            }}
            getMobileMeta={(record) => <TypeBadge type={record.type} />}
            getMobileHref={(record) => `/documents/${record.id}`}
            getMobileActions={(record) => (
              <Button type="button" size="sm" variant="ghost" className="h-9 rounded-xl px-3 text-muted-foreground" onClick={() => setPreviewDoc(record)}>
                <Eye className="mr-1 h-4 w-4" /> PDF
              </Button>
            )}
            getRowId={(record) => record.id}
            enableSelection
            renderBulkActions={({ selectedRows, clearSelection }) => (
              <BulkRecordActionButtons
                onEdit={() => {
                  setBulkRows(selectedRows);
                  setClearTableSelection(() => clearSelection);
                  setBulkEditOpen(true);
                }}
                onDelete={() => {
                  setBulkRows(selectedRows);
                  setClearTableSelection(() => clearSelection);
                  setBulkDeleteOpen(true);
                }}
              />
            )}
            renderExpandedRow={(record) => (
              <WorkflowExpandedDetails
                record={record}
                allRecords={records}
                onPreviewPdf={() => setPreviewDoc(record)}
                onOpenAttachments={() => {
                  const items = toCarouselItemsFromDocument(record.attachments ?? []);
                  if (!items.length) return;
                  setAttachmentViewer({
                    title: `${record.documentNo} Attachments`,
                    items,
                    index: 0
                  });
                }}
              />
            )}
            emptyText="No workflow activity matches these filters."
            desktopAt="lg"
            compactDesktop
            naturalPageScroll
          />
        )}
      </section>

      <PdfPreviewDialog
        open={Boolean(previewDoc)}
        documentId={previewDoc?.id ?? ""}
        documentNo={previewDoc?.documentNo}
        title={previewDoc ? `${documentTypeLabel(previewDoc.type)} PDF` : "PDF Preview"}
        onOpenChange={(open) => {
          if (!open) setPreviewDoc(null);
        }}
      />

      <AttachmentCarouselModal
        open={Boolean(attachmentViewer)}
        items={attachmentViewer?.items ?? []}
        initialIndex={attachmentViewer?.index ?? 0}
        title={attachmentViewer?.title ?? "Attachments"}
        onClose={() => setAttachmentViewer(null)}
      />

      <BulkEditDocumentsDialog
        open={bulkEditOpen}
        selectedRows={bulkRows}
        loading={bulkUpdateMutation.isPending}
        onOpenChange={(open) => {
          if (!open && !bulkUpdateMutation.isPending) setBulkEditOpen(false);
        }}
        onConfirm={(payload) =>
          bulkUpdateMutation.mutate({
            ids: bulkRows.map((row) => row.id),
            ...payload
          })
        }
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        title={`Delete ${bulkRows.length} records?`}
        description="This will permanently remove all selected workflow records. This action cannot be undone."
        confirmLabel={`Delete ${bulkRows.length}`}
        loading={bulkDeleteMutation.isPending}
        onOpenChange={(open) => {
          if (!open && !bulkDeleteMutation.isPending) setBulkDeleteOpen(false);
        }}
        onConfirm={() => bulkDeleteMutation.mutate(bulkRows.map((row) => row.id))}
      />
    </div>
  );
}

function SummaryMetric({
  icon: Icon,
  label,
  value,
  caption,
  tone = "red"
}: {
  icon: typeof FileText;
  label: string;
  value: number;
  caption?: string;
  tone?: "red" | "amber" | "blue" | "green";
}) {
  const tones = {
    red: "bg-primary/10 text-primary",
    amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    blue: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    green: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
  };
  return (
    <div className="group flex min-w-0 items-center gap-3.5 rounded-2xl border border-border/50 bg-card/85 p-3.5 shadow-sm backdrop-blur-xl transition hover:border-border sm:p-4">
      <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-transform group-hover:scale-105", tones[tone])}>
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-medium text-muted-foreground">{label}</span>
        <span className="mt-0.5 block text-xl font-bold tracking-tight tabular-nums text-foreground sm:text-2xl">{value}</span>
        {caption ? <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{caption}</span> : null}
      </span>
    </div>
  );
}

function WorkflowExpandedDetails({
  record,
  allRecords,
  onPreviewPdf,
  onOpenAttachments
}: {
  record: DocumentRecord;
  allRecords: DocumentRecord[];
  onPreviewPdf: () => void;
  onOpenAttachments: () => void;
}) {
  const activity = latestActivity(record);
  const workflow = workflowStatus(record);
  const connected = connectedRecordsFor(record, allRecords);
  const workflowRecords = [record, ...connected].sort((left, right) => activityTimestamp(right) - activityTimestamp(left));
  const address = [record.addressLine, record.extraAddress].filter(Boolean).join(", ") || "No address saved";
  const siteAddress = [record.occupierAddressLine, record.occupierExtraAddress, record.occupierPostalCode].filter(Boolean).join(", ");
  const occupierName = [record.occupierFirstName, record.occupierLastName].filter(Boolean).join(" ").trim();
  const totalAmount = Number(record.total ?? record.price ?? 0);
  const paidAmount = Number(record.paidAmount ?? 0);
  const remainingAmount = Math.max(0, totalAmount - paidAmount);
  const partialCharge = record.partialPaymentAmount !== null && record.partialPaymentAmount !== undefined ? Number(record.partialPaymentAmount) : 0;
  const lineItems = Array.isArray(record.lineItems) ? record.lineItems : [];
  const noteExcerpt = plainTextFromHtml(record.emailNote || record.description || "");
  const statusDetail = record.type === "BOOKING"
    ? record.bookingConfirmed ? "Customer confirmed" : "Awaiting confirmation"
    : record.paymentStatus === "PAID" || record.status === "PAID"
      ? "Paid in full"
      : paidAmount > 0
        ? `Partially paid (${currency(paidAmount)} of ${currency(totalAmount)})`
        : "Unpaid";

  return (
    <div className="space-y-4 bg-gradient-to-b from-primary/[0.03] via-secondary/20 to-background/60 p-3 sm:p-5">
      {/* Drawer Header & Quick Actions */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border/60 bg-card/95 p-3.5 shadow-sm sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <TypeBadge type={record.type} />
            <ActivityBadge kind={activity.kind} label={activity.label} />
            <StatusBadge status={workflow.key} label={workflow.label} />
            <EmailBadge status={normalizeEmailStatus(record.emailStatus)} />
            <span className="rounded-full border border-border/60 bg-secondary/70 px-2.5 py-0.5 text-[11px] font-semibold text-foreground">
              {record.documentNo}
            </span>
            {record.caseFile?.serialNo ? (
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
                S.No {record.caseFile.serialNo}
              </span>
            ) : null}
          </div>
          <h3 className="mt-2.5 break-words text-base font-semibold text-foreground sm:text-lg [overflow-wrap:anywhere]">
            {plainTextFromHtml(record.jobTitle) || `${documentTypeLabel(record.type)} details`}
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Latest activity: <span className="font-medium text-foreground">{formatDateTime(activity.at)}</span>
            {record.cc ? <span> · Ref/PO: <strong className="text-foreground">{record.cc}</strong></span> : null}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
          <Button type="button" size="sm" variant="outline" className="h-9 rounded-xl border-border/70 bg-background px-3 text-xs font-semibold" onClick={onPreviewPdf}>
            <Eye className="mr-1.5 h-3.5 w-3.5" /> Preview PDF
          </Button>
          <Button asChild size="sm" variant="outline" className="h-9 rounded-xl border-border/70 bg-background px-3 text-xs font-semibold">
            <Link to={`/documents/${record.id}/edit`}>
              <Edit className="mr-1.5 h-3.5 w-3.5" /> Edit
            </Link>
          </Button>
          <Button asChild size="sm" className="col-span-2 h-9 rounded-xl px-4 text-xs font-semibold shadow-sm sm:col-span-1">
            <Link to={`/documents/${record.id}`}>
              Full Details <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Bento Info Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3 sm:gap-4">
        <div className="space-y-3 rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Client &amp; Location</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <UserRound className="h-3.5 w-3.5" />
            </span>
          </div>
          <ExpandedDetailLine
            icon={UserRound}
            label="Client"
            value={displayName(record.client)}
            to={record.client?.id ? `/clients/${record.client.id}` : undefined}
          />
          <ExpandedDetailLine icon={Mail} label="Email" value={record.client?.email || "No email"} />
          <ExpandedDetailLine icon={Phone} label="Phone" value={record.phoneNo || record.client?.phone || "No phone"} />
          <ExpandedDetailLine
            icon={MapPin}
            label="Primary Address"
            value={record.postalCode ? `${address} (${record.postalCode})` : address}
          />
          {record.hasOccupier && (occupierName || siteAddress) ? (
            <div className="rounded-xl border border-primary/20 bg-primary/[0.04] p-2.5 text-xs">
              <div className="font-bold uppercase tracking-wider text-primary">Site / Occupier</div>
              {occupierName ? <div className="mt-1 font-semibold text-foreground">{occupierName}</div> : null}
              {siteAddress ? <div className="mt-0.5 break-words text-muted-foreground">{siteAddress}</div> : null}
              {record.occupierPhone ? <div className="mt-0.5 text-muted-foreground">{record.occupierPhone}</div> : null}
            </div>
          ) : null}
        </div>

        <div className="space-y-3 rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Financials &amp; Items</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Receipt className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="flex items-baseline justify-between rounded-xl bg-secondary/45 px-3 py-2.5">
            <span className="text-xs font-medium text-muted-foreground">Total Value</span>
            <span className="text-lg font-bold tabular-nums text-foreground">
              {record.type === "BOOKING" && totalAmount === 0 ? "-" : currency(totalAmount)}
            </span>
          </div>
          {record.type !== "BOOKING" && (paidAmount > 0 || partialCharge > 0) ? (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-2 text-emerald-700 dark:text-emerald-400">
                <span className="block text-[10px] uppercase">Paid to Date</span>
                <span className="font-bold tabular-nums">{currency(paidAmount)}</span>
              </div>
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-2.5 py-2 text-amber-700 dark:text-amber-400">
                <span className="block text-[10px] uppercase">
                  {partialCharge > 0 && partialCharge < remainingAmount ? "Partial Link" : "Remaining"}
                </span>
                <span className="font-bold tabular-nums">
                  {currency(partialCharge > 0 && partialCharge < remainingAmount ? partialCharge : remainingAmount)}
                </span>
              </div>
            </div>
          ) : null}
          <ExpandedDetailLine icon={CheckCircle2} label={record.type === "BOOKING" ? "Confirmation" : "Payment"} value={statusDetail} />
          <ExpandedDetailLine icon={CalendarDays} label="Record Date" value={formatDate(recordDate(record))} />
          <div className="rounded-xl border border-border/50 bg-secondary/25 p-2.5">
            <div className="flex items-center justify-between text-[11px] font-semibold text-muted-foreground">
              <span className="flex items-center gap-1.5"><ListChecks className="h-3.5 w-3.5" /> Line Items</span>
              <span>{lineItems.length}</span>
            </div>
            {lineItems.length ? (
              <div className="mt-2 space-y-1.5">
                {lineItems.slice(0, 3).map((item, idx) => (
                  <div key={item.id ?? `${item.title}-${idx}`} className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-medium text-foreground">{item.title || "Item"}</span>
                    <span className="shrink-0 font-semibold tabular-nums text-muted-foreground">
                      {currency(Number(item.total ?? Number(item.quantity || 0) * Number(item.unitPrice || 0)))}
                    </span>
                  </div>
                ))}
                {lineItems.length > 3 ? (
                  <div className="text-[11px] font-medium text-primary">+{lineItems.length - 3} more items</div>
                ) : null}
              </div>
            ) : (
              <div className="mt-1.5 text-xs text-muted-foreground">No separate line items added.</div>
            )}
          </div>
        </div>

        <div className="space-y-3 rounded-2xl border border-border/60 bg-card/90 p-4 shadow-sm md:col-span-2 xl:col-span-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Notes &amp; Timeline</span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Clock3 className="h-3.5 w-3.5" />
            </span>
          </div>
          <ExpandedDetailLine icon={Mail} label="Email Status" value={normalizeEmailLabel(record.emailStatus)} />
          <ExpandedDetailLine
            icon={Paperclip}
            label="Attachments"
            value={`${record.attachments?.length ?? 0} uploaded files`}
            onClick={record.attachments?.length ? onOpenAttachments : undefined}
          />
          <div className="rounded-xl border border-border/50 bg-secondary/25 p-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Notes / Summary</div>
            <p className="mt-1 line-clamp-4 break-words text-xs leading-relaxed text-foreground/90 [overflow-wrap:anywhere]">
              {noteExcerpt || "No notes recorded."}
            </p>
          </div>
        </div>
      </div>

      {/* Connected Case Timeline */}
      <section className="overflow-hidden rounded-2xl border border-border/60 bg-card/90 shadow-sm">
        <div className="flex flex-col gap-2 border-b border-border/60 bg-secondary/25 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h4 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Link2 className="h-4 w-4 text-primary" /> Connected Workflow
            </h4>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Booking, quotation and invoice records linked under the same case.
            </p>
          </div>
          <ConnectedTypeSummary records={workflowRecords} showTotal />
        </div>
        <div className="divide-y divide-border/50">
          {workflowRecords.map((item) => (
            <ConnectedWorkflowRow key={item.id} record={item} current={item.id === record.id} />
          ))}
        </div>
      </section>
    </div>
  );
}

function ExpandedDetailLine({
  icon: Icon,
  label,
  value,
  strong,
  to,
  onClick
}: {
  icon: typeof FileText;
  label: string;
  value: string;
  strong?: boolean;
  to?: string;
  onClick?: () => void;
}) {
  const hasAction = Boolean(to || onClick);
  const content = (
    <>
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-secondary text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-medium uppercase text-muted-foreground">{label}</span>
        <span
          className={
            strong || hasAction
              ? "mt-0.5 block break-words text-sm font-semibold text-primary [overflow-wrap:anywhere]"
              : "mt-0.5 block break-words text-sm font-medium text-foreground [overflow-wrap:anywhere]"
          }
        >
          {value}
        </span>
      </span>
      {hasAction ? (
        <ChevronRight className="mt-2 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
      ) : null}
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="group -m-1 flex w-full min-w-0 items-start gap-2.5 rounded-xl p-1 text-left transition hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
      >
        {content}
      </button>
    );
  }
  return to ? (
    <Link
      to={to}
      className="group flex min-w-0 items-start gap-2.5 rounded-xl p-1 -m-1 transition hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      {content}
    </Link>
  ) : (
    <div className="flex min-w-0 items-start gap-2.5">{content}</div>
  );
}

function ConnectedWorkflowRow({ record, current }: { record: DocumentRecord; current: boolean }) {
  const Icon = documentIcon(record.type);
  const workflow = workflowStatus(record);
  const totalAmount = Number(record.total ?? record.price ?? 0);
  return (
    <div
      className={cn(
        "flex flex-col gap-3 px-3.5 py-3 transition sm:flex-row sm:items-center sm:justify-between sm:px-4",
        current ? "bg-primary/[0.045]" : "hover:bg-secondary/35"
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className={documentIconClass(record.type)}>
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-foreground">{record.documentNo}</span>
            {current ? <Badge className="rounded-full bg-primary/10 text-primary">Current</Badge> : null}
            {hasDocumentRevisionActivity(record) ? (
              <Badge className="rounded-full bg-secondary text-secondary-foreground">Rev {record.revisionNo}</Badge>
            ) : null}
          </div>
          <div className="mt-0.5 truncate text-xs text-muted-foreground">
            {plainTextFromHtml(record.jobTitle) || displayName(record.client)}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
        <div className="flex flex-wrap items-center gap-1.5">
          <TypeBadge type={record.type} />
          <StatusBadge status={workflow.key} label={workflow.label} />
        </div>
        <div className="text-left sm:min-w-[96px] sm:text-right">
          <div className="text-sm font-semibold tabular-nums text-foreground">
            {record.type === "BOOKING" ? formatDate(recordDate(record)) : currency(totalAmount)}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">{formatDateTime(latestActivity(record).at)}</div>
        </div>
        <Button asChild size="sm" variant="outline" className="h-8 rounded-xl border-border/70 bg-background px-3 text-xs font-semibold text-primary">
          <Link to={`/documents/${record.id}`}>
            Open <ArrowUpRight className="ml-1 h-3.5 w-3.5" />
          </Link>
        </Button>
      </div>
    </div>
  );
}

function ConnectedTypeSummary({ records, showTotal = false }: { records: DocumentRecord[]; showTotal?: boolean }) {
  const counts = connectedCounts(records);
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-muted-foreground">
      {showTotal ? <span className="mr-1 text-xs font-semibold">{records.length} records</span> : null}
      <span className="inline-flex min-h-6 items-center rounded-lg border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 leading-none text-blue-700 dark:text-blue-300" title="Bookings">
        B {counts.BOOKING}
      </span>
      <span className="inline-flex min-h-6 items-center rounded-lg border border-primary/20 bg-primary/10 px-2 py-0.5 leading-none text-primary" title="Invoices">
        I {counts.INVOICE}
      </span>
      <span className="inline-flex min-h-6 items-center rounded-lg border border-amber-500/20 bg-amber-500/10 px-2 py-0.5 leading-none text-amber-700 dark:text-amber-300" title="Quotations">
        Q {counts.QUOTATION}
      </span>
    </div>
  );
}

function clientInitials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "CL"
  );
}

function connectedCounts(records: DocumentRecord[]) {
  return records.reduce(
    (counts, record) => {
      counts[record.type] += 1;
      return counts;
    },
    { BOOKING: 0, INVOICE: 0, QUOTATION: 0 }
  );
}

function connectedRecordsFor(record: DocumentRecord, allRecords: DocumentRecord[]) {
  const caseFileId = record.caseFileId || record.caseFile?.id;
  const rootDocumentId = record.rootDocumentId || record.parentDocumentId;
  const seen = new Set<string>();
  return allRecords
    .filter((candidate) => {
      if (candidate.id === record.id || seen.has(candidate.id)) return false;
      const candidateCaseFileId = candidate.caseFileId || candidate.caseFile?.id;
      const candidateRootId = candidate.rootDocumentId || candidate.parentDocumentId;
      const sameCase = Boolean(caseFileId && candidateCaseFileId === caseFileId);
      const sameRevisionFamily = Boolean(rootDocumentId && candidateRootId === rootDocumentId);
      if (!sameCase && !sameRevisionFamily) return false;
      seen.add(candidate.id);
      return true;
    })
    .sort((left, right) => activityTimestamp(right) - activityTimestamp(left));
}

function documentIcon(type: DocumentRecord["type"]) {
  if (type === "BOOKING") return CalendarDays;
  if (type === "INVOICE") return Receipt;
  return FileText;
}

function documentIconClass(type: DocumentRecord["type"]) {
  if (type === "BOOKING") return "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400";
  if (type === "INVOICE") return "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary";
  return "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-700 dark:text-amber-400";
}

function latestActivity(record: DocumentRecord): LatestActivity {
  const paid = record.paymentStatus === "PAID" || record.status === "PAID";
  const confirmed = Boolean(record.bookingConfirmed) || record.status === "CONFIRMED";
  const candidates: LatestActivity[] = [activityFor("CREATED", record.createdAt)];

  if (record.status === "DRAFT") candidates.push(activityFor("SAVED", record.updatedAt || record.createdAt));
  if (record.status === "CANCELLED") candidates.push(activityFor("CANCELLED", record.updatedAt || record.createdAt));
  if (record.sentAt) candidates.push(activityFor("SENT", record.sentAt));
  else if (record.status === "SENT" || record.emailStatus === "SENT") candidates.push(activityFor("SENT", record.updatedAt || record.createdAt));
  if (record.confirmedAt) candidates.push(activityFor("CONFIRMED", record.confirmedAt));
  else if (confirmed) candidates.push(activityFor("CONFIRMED", record.updatedAt || record.createdAt));
  if (record.paidAt) candidates.push(activityFor("PAID", record.paidAt));
  else if (paid) candidates.push(activityFor("PAID", record.updatedAt || record.createdAt));

  return candidates.sort((left, right) => timestamp(right.at) - timestamp(left.at))[0];
}

function activityFor(kind: ActivityKind, at: string): LatestActivity {
  const labels: Record<ActivityKind, { label: string; detail: string }> = {
    CREATED: { label: "Created", detail: "New record created" },
    SAVED: { label: "Saved", detail: "Draft saved" },
    SENT: { label: "Sent", detail: "Sent to customer" },
    CONFIRMED: { label: "Confirmed", detail: "Customer confirmed" },
    PAID: { label: "Paid", detail: "Payment received" },
    CANCELLED: { label: "Cancelled", detail: "Workflow cancelled" }
  };
  return { kind, ...labels[kind], at };
}

function workflowStatus(record: DocumentRecord) {
  if (record.paymentStatus === "PAID" || record.status === "PAID") return { key: "PAID", label: "Paid", detail: "Payment complete" };
  if (record.bookingConfirmed || record.status === "CONFIRMED") return { key: "CONFIRMED", label: "Confirmed", detail: "Workflow complete" };
  if (record.status === "DRAFT") return { key: "DRAFT", label: "Draft", detail: "Saved, not sent" };
  if (record.status === "CANCELLED") return { key: "CANCELLED", label: "Cancelled", detail: "No longer active" };
  return { key: "SENT", label: "Sent", detail: record.type === "INVOICE" ? (record.paymentStatus === "PAID" ? "Paid" : "Awaiting payment") : "Awaiting response" };
}

function TypeBadge({ type }: { type: DocumentRecord["type"] }) {
  const className = type === "BOOKING"
    ? "border-blue-500/20 bg-blue-500/10 text-blue-600 dark:text-blue-400"
    : type === "INVOICE"
      ? "border-primary/20 bg-primary/10 text-primary"
      : "border-amber-500/20 bg-amber-500/10 text-amber-700 dark:text-amber-400";
  return <Badge className={cn("whitespace-nowrap rounded-full border", className)}>{documentTypeLabel(type)}</Badge>;
}

function ActivityBadge({ kind, label }: { kind: ActivityKind; label: string }) {
  const className = kind === "PAID" || kind === "CONFIRMED"
    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
    : kind === "SENT"
      ? "bg-blue-500/10 text-blue-700 dark:text-blue-400"
      : kind === "SAVED"
        ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
        : kind === "CANCELLED"
          ? "bg-primary/10 text-primary"
          : "bg-secondary text-secondary-foreground";
  return <Badge className={cn("rounded-full", className)}>{label}</Badge>;
}

function StatusBadge({ status, label }: { status: string; label: string }) {
  const className = status === "PAID" || status === "CONFIRMED"
    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
    : status === "DRAFT"
      ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
      : status === "CANCELLED"
        ? "bg-primary/10 text-primary"
        : "bg-indigo-500/10 text-indigo-700 dark:text-indigo-400";
  return <Badge className={cn("rounded-full", className)}>{label}</Badge>;
}

function EmailBadge({ status }: { status: string }) {
  const label = status === "NOT_SENT" ? "Not sent" : titleCase(status);
  const className = status === "SENT"
    ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
    : status === "FAILED"
      ? "bg-primary/10 text-primary"
      : status === "PENDING"
        ? "bg-amber-500/10 text-amber-700 dark:text-amber-400"
        : "bg-secondary text-muted-foreground";
  return <Badge className={cn("whitespace-nowrap rounded-full", className)}>{label}</Badge>;
}

function recordDate(record: DocumentRecord) {
  return record.bookingDate || record.issueDate || record.createdAt;
}

function formatDate(value?: string) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

function formatDateTime(value?: string) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(date);
}

function normalizeEmailLabel(status?: string) {
  const normalized = normalizeEmailStatus(status);
  return normalized === "NOT_SENT" ? "Email not sent" : `Email ${titleCase(normalized)}`;
}

function normalizeEmailStatus(status?: string) {
  if (!status || status === "NOT_SENT") return "NOT_SENT";
  return status;
}

function activityTimestamp(record: DocumentRecord) {
  return timestamp(latestActivity(record).at);
}

function timestamp(value?: string) {
  const date = value ? new Date(value).getTime() : 0;
  return Number.isFinite(date) ? date : 0;
}

function titleCase(value: string) {
  return value.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}
