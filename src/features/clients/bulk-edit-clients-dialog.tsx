import { useEffect, useState } from "react";
import { Pencil } from "lucide-react";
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

type BulkEditClientsDialogProps = {
  open: boolean;
  selectedCount: number;
  loading?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (payload: { company?: string; notes?: string }) => void;
};

export function BulkEditClientsDialog({
  open,
  selectedCount,
  loading,
  onOpenChange,
  onConfirm
}: BulkEditClientsDialogProps) {
  const [applyCompany, setApplyCompany] = useState(false);
  const [company, setCompany] = useState("");
  const [applyNotes, setApplyNotes] = useState(false);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    setApplyCompany(false);
    setCompany("");
    setApplyNotes(false);
    setNotes("");
  }, [open]);

  const canSave = applyCompany || applyNotes;

  const handleSave = () => {
    const payload: { company?: string; notes?: string } = {};
    if (applyCompany) payload.company = company;
    if (applyNotes) payload.notes = notes;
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
            <DialogTitle className="text-xl">Bulk Edit {selectedCount} Clients</DialogTitle>
            <DialogDescription className="pt-1">
              Check the fields you want to update across all {selectedCount} selected clients.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-5 space-y-4">
            <div className="rounded-2xl border border-border/60 bg-secondary/25 p-3.5">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-foreground">
                <Checkbox checked={applyCompany} onCheckedChange={(checked) => setApplyCompany(Boolean(checked))} />
                <span>Update Company Name</span>
              </label>
              {applyCompany ? (
                <Input
                  className="mt-3"
                  value={company}
                  onChange={(event) => setCompany(event.target.value)}
                  placeholder="Company name (leave blank to clear)"
                />
              ) : null}
            </div>

            <div className="rounded-2xl border border-border/60 bg-secondary/25 p-3.5">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-foreground">
                <Checkbox checked={applyNotes} onCheckedChange={(checked) => setApplyNotes(Boolean(checked))} />
                <span>Update Client Notes</span>
              </label>
              {applyNotes ? (
                <Textarea
                  className="mt-3 min-h-[90px]"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Shared client notes (leave blank to clear)"
                />
              ) : null}
            </div>
          </div>

          <DialogFooter className="mt-6 gap-2 sm:space-x-0">
            <Button type="button" variant="outline" className="rounded-xl border-border/70 bg-background" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" className="rounded-xl shadow-apple" disabled={!canSave} loading={loading} onClick={handleSave}>
              Apply to {selectedCount} Clients
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
