import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { currency } from "@/lib/utils";
import type { LineItem } from "@/types/crm";

type Props = {
  items: LineItem[];
  onChange: (items: LineItem[]) => void;
};

const emptyItem = (): LineItem => ({
  kind: "MATERIAL",
  title: "",
  quantity: 1,
  unitPrice: 0
});

export function LineItemsEditor({ items, onChange }: Props) {
  const [selectedIndices, setSelectedIndices] = useState<number[]>([]);
  const validSelected = selectedIndices.filter((index) => index >= 0 && index < items.length);
  const allSelected = items.length > 0 && validSelected.length === items.length;
  const someSelected = validSelected.length > 0 && !allSelected;

  const update = (index: number, patch: Partial<LineItem>) => {
    onChange(items.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  };

  const toggleIndex = (index: number, checked: boolean) => {
    setSelectedIndices((current) => (checked ? Array.from(new Set([...current, index])) : current.filter((item) => item !== index)));
  };

  const toggleAll = (checked: boolean) => {
    setSelectedIndices(checked ? items.map((_, index) => index) : []);
  };

  const bulkSetKind = (kind: LineItem["kind"]) => {
    const selectedSet = new Set(validSelected);
    onChange(items.map((item, index) => (selectedSet.has(index) ? { ...item, kind } : item)));
  };

  const bulkRemove = () => {
    const selectedSet = new Set(validSelected);
    onChange(items.filter((_, index) => !selectedSet.has(index)));
    setSelectedIndices([]);
  };

  const total = items.reduce((sum, item) => sum + Number(item.quantity || 0) * Number(item.unitPrice || 0), 0);

  return (
    <div className="space-y-3">
      {validSelected.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/25 bg-primary/[0.06] px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-semibold text-primary-foreground">
              {validSelected.length} selected
            </span>
            <Button type="button" size="sm" variant="ghost" className="h-7 rounded-lg px-2 text-xs" onClick={() => setSelectedIndices([])}>
              <X className="mr-1 h-3 w-3" /> Clear
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Bulk change item type"
              value=""
              onChange={(event) => {
                if (event.target.value) bulkSetKind(event.target.value as LineItem["kind"]);
              }}
              className="h-8 w-[160px] rounded-xl text-xs"
            >
              <option value="">Set type...</option>
              <option value="MATERIAL">Material</option>
              <option value="LABOUR">Labour</option>
              <option value="OTHER">Other</option>
            </Select>
            <Button type="button" size="sm" variant="destructive" className="h-8 rounded-xl px-3 text-xs" onClick={bulkRemove}>
              <Trash2 className="mr-1 h-3.5 w-3.5" /> Remove ({validSelected.length})
            </Button>
          </div>
        </div>
      ) : null}

      {/* Mobile stacked item cards */}
      <div className="space-y-3 md:hidden">
        {items.map((item, index) => (
          <div key={index} className="space-y-3 rounded-2xl border border-border/70 bg-card/80 p-3.5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <Checkbox
                aria-label={`Select item ${index + 1}`}
                checked={validSelected.includes(index)}
                onCheckedChange={(checked) => toggleIndex(index, Boolean(checked))}
              />
              <Select
                aria-label="Item type"
                value={item.kind}
                onChange={(event) => update(index, { kind: event.target.value as LineItem["kind"] })}
                className="flex-1"
              >
                <option value="MATERIAL">Material</option>
                <option value="LABOUR">Labour</option>
                <option value="OTHER">Other</option>
              </Select>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label={`Remove item ${index + 1}`}
                className="h-10 w-10 shrink-0 rounded-xl text-primary hover:bg-primary/10"
                onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            <Input
              aria-label="Item description"
              value={item.title}
              onChange={(event) => update(index, { title: event.target.value })}
              placeholder="e.g. Cable, callout, fitting"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Qty</span>
                <Input type="number" value={item.quantity} onChange={(event) => update(index, { quantity: Number(event.target.value) })} />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Price (£)</span>
                <Input type="number" value={item.unitPrice} onChange={(event) => update(index, { unitPrice: Number(event.target.value) })} />
              </label>
            </div>
            <div className="flex items-center justify-between rounded-xl bg-secondary/50 px-3 py-2 text-sm">
              <span className="text-xs font-medium text-muted-foreground">Line Total</span>
              <span className="font-semibold text-foreground">{currency(Number(item.quantity || 0) * Number(item.unitPrice || 0))}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop table */}
      <div className="hidden overflow-hidden rounded-2xl border border-border/70 md:block">
        <table className="w-full text-sm">
          <thead className="bg-secondary/60 text-xs font-semibold uppercase text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-2.5 text-center">
                <div className="flex items-center justify-center">
                  <Checkbox
                    aria-label="Select all items"
                    checked={allSelected ? true : someSelected ? "indeterminate" : false}
                    onCheckedChange={(checked) => toggleAll(Boolean(checked))}
                  />
                </div>
              </th>
              <th className="px-3 py-2.5 text-left">Include</th>
              <th className="px-3 py-2.5 text-left">Item</th>
              <th className="px-3 py-2.5 text-left">Qty</th>
              <th className="px-3 py-2.5 text-left">Price</th>
              <th className="px-3 py-2.5 text-left">Total</th>
              <th className="w-12 px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {items.map((item, index) => (
              <tr key={index} className={validSelected.includes(index) ? "bg-primary/[0.04]" : undefined}>
                <td className="px-3 py-2 text-center">
                  <div className="flex items-center justify-center">
                    <Checkbox
                      aria-label={`Select item ${index + 1}`}
                      checked={validSelected.includes(index)}
                      onCheckedChange={(checked) => toggleIndex(index, Boolean(checked))}
                    />
                  </div>
                </td>
                <td className="px-3 py-2">
                  <Select value={item.kind} onChange={(event) => update(index, { kind: event.target.value as LineItem["kind"] })}>
                    <option value="MATERIAL">Material</option>
                    <option value="LABOUR">Labour</option>
                    <option value="OTHER">Other</option>
                  </Select>
                </td>
                <td className="px-3 py-2">
                  <Input value={item.title} onChange={(event) => update(index, { title: event.target.value })} placeholder="e.g. Cable, callout, fitting" />
                </td>
                <td className="px-3 py-2">
                  <Input type="number" value={item.quantity} onChange={(event) => update(index, { quantity: Number(event.target.value) })} />
                </td>
                <td className="px-3 py-2">
                  <Input type="number" value={item.unitPrice} onChange={(event) => update(index, { unitPrice: Number(event.target.value) })} />
                </td>
                <td className="px-3 py-2 font-medium">{currency(Number(item.quantity || 0) * Number(item.unitPrice || 0))}</td>
                <td className="px-3 py-2">
                  <Button type="button" size="icon" variant="ghost" onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={() => onChange([...items, emptyItem()])}>
          <Plus className="h-4 w-4" /> Add material/labour
        </Button>
        <div className="text-lg font-semibold sm:text-xl">{currency(total)}</div>
      </div>
    </div>
  );
}
