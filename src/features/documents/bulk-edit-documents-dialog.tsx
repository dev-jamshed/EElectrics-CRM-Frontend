import { useEffect, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { crmApi } from "@/lib/api";
import type { DocumentRecord } from "@/types/crm";

export type BulkDocumentPatch = {
  status?: string;
  paymentStatus?: "PAID" | "NOT_PAID" | "PARTIALLY_PAID";
  bookingConfirmed?: boolean;
  issueDate?: string;
  bookingDate?: string;
  emailNote?: string;
};

export function useBulkDocumentMutations({
  onUpdated,
  onDeleted
}: {
  onUpdated?: () => void;
  onDeleted?: () => void;
} = {}) {
  const queryClient = useQueryClient();

  const updateMutation = useMutation({
    mutationFn: (payload: { ids: string[] } & BulkDocumentPatch) => crmApi.bulkUpdateDocuments(payload),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      onUpdated?.();
      toast.success(`Updated ${result.updatedCount} records`);
    },
    onError: () => toast.error("Unable to update selected records")
  });

  const deleteMutation = useMutation({
    mutationFn: (ids: string[]) => crmApi.bulkDeleteDocuments(ids),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      onDeleted?.();
      toast.success(`Deleted ${result.deletedCount} records`);
    },
    onError: () => toast.error("Unable to delete selected records")
  });

  return { updateMutation, deleteMutation };
}

export function BulkRecordActionButtons({
  compact = false,
  onEdit,
  onDelete
}: {
  compact?: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const btnHeight = compact ? "h-8" : "h-9";
  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className={`${btnHeight} rounded-xl border-border/70 bg-background px-3 text-xs font-semibold shadow-sm`}
        onClick={onEdit}
      >
        <Pencil className="mr-1.5 h-3.5 w-3.5" />
        Bulk Edit
      </Button>
      <Button
        type="button"
        size="sm"
        variant="destructive"
        className={`${btnHeight} rounded-xl px-3 text-xs font-semibold shadow-sm`}
        onClick={onDelete}
      >
        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
        Bulk Delete
      </Button>
    </>
  );
}

type BulkEditDocumentsDialogProps = {
  open: boolean;
  selectedRows: DocumentRecord[];
  loading?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (payload: BulkDocumentPatch) => void;
};

export function BulkEditDocumentsDialog({
  open,
  selectedRows,
  loading,
  onOpenChange,
  onConfirm
}: BulkEditDocumentsDialogProps) {
  const [status, setStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [bookingState, setBookingState] = useState("");
  const [dateValue, setDateValue] = useState("");
  const [applyEmailNote, setApplyEmailNote] = useState(false);
  const [emailNote, setEmailNote] = useState("");

  useEffect(() => {
    if (!open) return;
    setStatus("");
    setPaymentStatus("");
    setBookingState("");
    setDateValue("");
    setApplyEmailNote(false);
    setEmailNote("");
  }, [open]);

  const hasBookings = selectedRows.some((row) => row.type === "BOOKING");
  const hasBilling = selectedRows.some((row) => row.type !== "BOOKING");
  const bookingsOnly = selectedRows.length > 0 && selectedRows.every((row) => row.type === "BOOKING");

  const hasChanges = Boolean(status || paymentStatus || bookingState || dateValue || applyEmailNote);

  const handleSave = () => {
    const payload: BulkDocumentPatch = {};
    if (status) payload.status = status;
    if (paymentStatus) payload.paymentStatus = paymentStatus as BulkDocumentPatch["paymentStatus"];
    if (bookingState === "CONFIRMED") payload.bookingConfirmed = true;
    if (bookingState === "UNCONFIRMED") payload.bookingConfirmed = false;
    if (dateValue) {
      if (bookingsOnly) payload.bookingDate = dateValue;
      else payload.issueDate = dateValue;
    }
    if (applyEmailNote) payload.emailNote = emailNote;
    onConfirm(payload);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] rounded-3xl border-border/60 bg-card/95 p-0 shadow-apple backdrop-blur-xl sm:max-w-lg">
        <div className="p-5 sm:p-6">
          <DialogHeader className="text-left">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Pencil className="h-5 w-5" />
            </div>
            <DialogTitle className="text-xl">Bulk Edit {selectedRows.length} Records</DialogTitle>
            <DialogDescription className="pt-1">
              Only the fields you change below will be updated across all selected records.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-5 space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Status</span>
              <Select value={status} onChange={(event) => setStatus(event.target.value)}>
                <option value="">Keep unchanged</option>
                <option value="DRAFT">Draft</option>
                <option value="SENT">Sent</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="PAID">Paid</option>
                <option value="CANCELLED">Cancelled</option>
              </Select>
            </label>

            {hasBilling ? (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Payment Status</span>
                <Select value={paymentStatus} onChange={(event) => setPaymentStatus(event.target.value)}>
                  <option value="">Keep unchanged</option>
                  <option value="PAID">Mark Paid (full amount)</option>
                  <option value="NOT_PAID">Mark Unpaid (reset paid balance)</option>
                </Select>
              </label>
            ) : null}

            {hasBookings ? (
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Booking Confirmation</span>
                <Select value={bookingState} onChange={(event) => setBookingState(event.target.value)}>
                  <option value="">Keep unchanged</option>
                  <option value="CONFIRMED">Mark Confirmed</option>
                  <option value="UNCONFIRMED">Mark Not Confirmed</option>
                </Select>
              </label>
            ) : null}

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {bookingsOnly ? "Booking Date" : "Issue Date"}
              </span>
              <Input type="date" value={dateValue} onChange={(event) => setDateValue(event.target.value)} />
            </label>

            <div className="rounded-2xl border border-border/60 bg-secondary/25 p-3.5">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-foreground">
                <Checkbox checked={applyEmailNote} onCheckedChange={(checked) => setApplyEmailNote(Boolean(checked))} />
                <span>Update Notes</span>
              </label>
              {applyEmailNote ? (
                <Textarea
                  className="mt-3 min-h-[84px]"
                  value={emailNote}
                  onChange={(event) => setEmailNote(event.target.value)}
                  placeholder="Enter note for selected records (leave blank to clear)"
                />
              ) : null}
            </div>
          </div>

          <DialogFooter className="mt-6 gap-2 sm:space-x-0">
            <Button type="button" variant="outline" className="rounded-xl border-border/70 bg-background" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" className="rounded-xl shadow-apple" disabled={!hasChanges} loading={loading} onClick={handleSave}>
              Apply to {selectedRows.length} Records
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
