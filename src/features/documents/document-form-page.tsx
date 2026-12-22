import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { closestCenter, DndContext, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft,
  Banknote,
  Bold,
  Calendar,
  Check,
  ChevronDown,
  CreditCard,
  Download,
  FileText,
  GripVertical,
  Hash,
  Home,
  ImagePlus,
  Italic,
  Link2,
  List,
  Mail,
  Monitor,
  Percent,
  Phone,
  Plus,
  PoundSterling,
  Receipt,
  Redo2,
  Save,
  Search,
  Send,
  Settings,
  Smartphone,
  Trash2,
  Underline,
  Undo2,
  User
} from "lucide-react";
import { AddressSelector } from "@/features/addresses/address-selector";
import { crmApi } from "@/lib/api";
import { useDocumentTitle } from "@/lib/page-title";
import { readMailSnippets } from "@/lib/mail-snippets";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import type { AddressSuggestion, Attachment, Client, DocumentRecord, DocumentType, LineItem } from "@/types/crm";

const includeChoices = [
  { value: "labour", label: "Labour" },
  { value: "material", label: "Material" },
  { value: "total_paid", label: "Total Paid" }
];

const defaultBookingNote =
  "A 12-month warranty is provided on all workmanship. Materials supplied by E Electrics are covered by the manufacturer's warranty.";

const defaultInvoiceNote = defaultBookingNote;

const oldCrmLogoUrl = "https://res.cloudinary.com/djneoqoqk/image/upload/v1734727264/email_logo_aqoox6.png";
const oldCrmArrowUrl = "https://res.cloudinary.com/djneoqoqk/image/upload/v1706693281/icons8-down-right-64_jbnhgq.png";
const oldCrmPaidTickUrl = "https://res.cloudinary.com/djneoqoqk/image/upload/v1708622778/5aa78e207603fc558cffbf19_igqea8.png";
const oldCrmPaidStampUrl = "https://res.cloudinary.com/djneoqoqk/image/upload/v1711015019/paid_logo_50_opacity_lvgrkm.png";

function createLineItemId() {
  return globalThis.crypto?.randomUUID?.() ?? `line-item-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const defaultInvoiceRows: LineItem[] = [
  { id: createLineItemId(), kind: "LABOUR", title: "Labour installation", description: "", quantity: 1, unitPrice: 0, total: 0 },
  { id: createLineItemId(), kind: "MATERIAL", title: "Materials", description: "", quantity: 1, unitPrice: 0, total: 0 }
];

const invoiceInputClass = "border-[#cbd5e1] bg-white text-[#111827] placeholder:text-[#94a3b8] shadow-none focus:ring-primary/20 dark:border-border/70 dark:bg-background dark:text-foreground dark:placeholder:text-muted-foreground";
const formInputClass = `${invoiceInputClass} h-11 rounded-xl px-3 text-base sm:h-10 sm:text-sm`;
const fieldLabelClass = "text-sm font-medium text-foreground";

function labels(type: DocumentType) {
  if (type === "BOOKING") {
    return {
      title: "Create Booking",
      date: "Booking date",
      body: "Booking description",
      price: "Booking price",
      greeting: "Greeting description"
    };
  }
  if (type === "QUOTATION") {
    return {
      title: "Create Quotation",
      date: "Quotation date",
      body: "Quotation description",
      price: "Quotation price",
      greeting: "Greeting description"
    };
  }
  return {
    title: "Create Invoice",
    date: "Invoice date",
    body: "Invoice description",
    price: "Invoice price",
    greeting: "Greeting description"
  };
}

function parseInclude(value?: string) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const normalized = parsed.flatMap((item) => {
      if (item === "labour_material") return ["labour", "material"];
      if (item === "labour_only") return ["labour"];
      return [String(item)];
    });
    return Array.from(new Set(normalized));
  } catch {
    return [];
  }
}

function parseSelectedAddress(value: unknown) {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function buildOldBookingPreviewHtml(form: {
  documentNo: string;
  bookingDate: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  postalCode?: string;
  addressLine: string;
  extraAddress: string;
  jobTitle?: string;
  greeting: string;
  description?: string;
  emailNote: string;
  hasOccupier?: boolean;
  occupierFirstName?: string;
  occupierLastName?: string;
  occupierPhone?: string;
  occupierAddressLine?: string;
  occupierPostalCode?: string;
  occupierExtraAddress?: string;
}) {
  const clientName = [form.firstName, form.lastName].filter(Boolean).join(" ");
  const greeting = richText(form.greeting);
  const description = richText(form.description ?? "");
  const notes = richText(form.emailNote);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 12px;
      font-family: 'Helvetica Neue', 'Helvetica', Helvetica, Arial, sans-serif;
      color: #000000;
      background: #ffffff;
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }
    #outer {
      width: 100%;
      max-width: 747px;
      margin: 0 auto 10px;
      background: #ffffff;
    }
    .main-container { padding: 8px 16px 20px; }
    .top-orange-line { padding: 8px 0px; border-top: 3px solid #DD2D3E; }
    .logo img { display: block; width: 100%; max-width: 190px; padding-bottom: 10px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; }
    .header .col-1 { width: 54%; }
    .header .col-2 { width: 46%; }
    .header-col-1-details p, .header-col-2-details p { font-size: 13px; margin: 0px; line-height: 17px; }
    .user-detail { display: flex; justify-content: space-between; gap: 10px; margin-bottom: 2px; }
    .u-1 { min-width: 82px; color: #333; }
    .u-2 { text-align: right; overflow-wrap: anywhere; }
    .booking-heading { font-weight: bold; font-size: 20px; padding: 14px 0px 8px; text-align: center; border-bottom: 2px solid #DD2D3E; margin-bottom: 14px; }
    .job-title-row { padding: 8px 14px; background: PapayaWhip; border-bottom: 1px solid #DD2D3E; font-weight: bold; font-size: 13.5px; }
    .greeting-desc { padding: 14px; background: PapayaWhip; border-bottom: 2px solid #DD2D3E; font-size: 13px; text-align: left; overflow-wrap: anywhere; }
    .note-container { margin-top: 14px; font-size: 13px; }
    .note { margin: 8px 0px 6px; padding: 5px 0px; font-size: 15px; font-weight: bold; border-bottom: 2px solid #DD2D3E; }
    .doc-footer { margin-top: 20px; padding: 14px 18px; background-color: #DD2D3E; color: white; text-align: center; font-size: 13px; font-weight: bold; }
    .doc-footer a { color: white; }
    @media only screen and (max-width: 600px) {
      .main-container { padding: 6px 8px 14px; }
      .header { flex-direction: column; gap: 12px; }
      .header .col-1, .header .col-2 { width: 100%; }
    }
  </style>
</head>
<body>
  <div id="outer">
    <div id="doc-target">
      <div class="main-container">
        <div class="top-orange-line"></div>
        <div class="logo">
          <img src="${oldCrmLogoUrl}" title="logo" alt="Company logo" />
        </div>
        <div class="header">
          <div class="col-1">
            <div class="header-col-1-details">
              <p style="font-weight: bold;">E Electrics | E Electrics Limited</p>
              <p style="font-weight: bold;">Head Office: Dent Close, Essex,RM15 5DS</p>
              <p>Registration No: 12418331</p>
              <p>NAPIT Member No: 65513</p>
              <p>info@eelectrics.co.uk | 0800 999 1452</p>
            </div>
          </div>
          <div class="col-2">
            <div class="header-col-2-details">
              ${previewDetailRow("Booking :", form.documentNo || "-")}
              ${previewDetailRow("Date :", formatOldDate(form.bookingDate))}
              ${previewDetailRow("FAO :", clientName || "-")}
              ${previewDetailRow("Address :", form.addressLine || "-")}
              ${form.extraAddress ? previewDetailRow("Address 2 :", form.extraAddress) : ""}
              ${form.postalCode ? previewDetailRow("Post Code :", form.postalCode) : ""}
              ${
                form.hasOccupier && (form.occupierFirstName || form.occupierAddressLine || form.occupierPostalCode)
                  ? `${previewDetailRow("Occupier :", [form.occupierFirstName, form.occupierLastName].filter(Boolean).join(" ") || "-")}
                     ${previewDetailRow("Site Addr :", form.occupierAddressLine || "-")}
                     ${form.occupierExtraAddress ? previewDetailRow("Site Addr 2 :", form.occupierExtraAddress) : ""}
                     ${form.occupierPostalCode ? previewDetailRow("Site Post :", form.occupierPostalCode) : ""}`
                  : ""
              }
            </div>
          </div>
        </div>

        <div class="booking-heading">BOOKING</div>
        ${form.jobTitle ? `<div class="job-title-row">${escapeHtml(form.jobTitle)}</div>` : ""}
        <div class="greeting-desc">${[greeting, description].filter(Boolean).join("<br /><br />") || "-"}</div>

        ${notes ? `<div class="note-container"><p class="note">Notes</p><div>${notes}</div></div>` : ""}

        <div class="doc-footer">
          &copy; 2023 EElectrics. All rights reserved. For bookings and inquiries, contact us at <a href="mailto:info@eelectrics.co.uk">info@eelectrics.co.uk</a> .
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function buildOldAmountPreviewHtml(form: {
  type: DocumentType;
  documentNo: string;
  issueDate: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  cc?: string;
  postalCode?: string;
  addressLine: string;
  extraAddress: string;
  jobTitle: string;
  greeting: string;
  body: string;
  emailNote: string;
  includeOptions: string[];
  lineItems?: LineItem[];
  total: number;
  paidAmount?: number;
  partialPaymentAmount?: number;
  hasOccupier?: boolean;
  occupierFirstName?: string;
  occupierLastName?: string;
  occupierPhone?: string;
  occupierAddressLine?: string;
  occupierPostalCode?: string;
  occupierExtraAddress?: string;
}) {
  const title = form.type === "QUOTATION" ? "Quotation" : "Invoice";
  const clientName = [form.firstName, form.lastName].filter(Boolean).join(" ");
  const includeLabel = includeTotalLabel(form.includeOptions);
  const notes = richText(form.emailNote);
  const extraBody = richText(form.body);
  const paidAmount = Number(form.paidAmount || 0);
  const total = Number(form.total || 0);
  const remainingAmount = Math.max(0, total - paidAmount);
  const partialAmount = Number(form.partialPaymentAmount || 0);
  const isPaid = form.type === "INVOICE" && paidAmount >= total && total > 0;
  const isPartialCharge = !isPaid && partialAmount > 0 && partialAmount < remainingAmount;
  const remainingAfterCharge = Math.max(0, remainingAmount - partialAmount);
  const lineItems = (form.lineItems ?? []).filter((item) => item.title?.trim() || Number(item.unitPrice || 0));
  const itemBulletsHtml = lineItems.length
    ? `<ul>${lineItems
        .map((item) => {
          const desc = item.description?.trim() ? ` - ${escapeHtml(item.description)}` : "";
          return `<li><strong>${escapeHtml(item.title || "-")}</strong>${desc}: ${formatPounds(lineItemTotal(item))}</li>`;
        })
        .join("")}</ul>`
    : "";
  const combinedDescription = [itemBulletsHtml, extraBody].filter(Boolean).join("") || "-";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 12px;
      font-family: 'Helvetica Neue', 'Helvetica', Helvetica, Arial, sans-serif;
      color: #000000;
      background: #ffffff;
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }
    #outer {
      width: 100%;
      max-width: 747px;
      margin: 0 auto 10px;
      background: #ffffff;
    }
    .main-container { padding: 8px 16px 20px; }
    .top-orange-line { padding: 8px 0px; border-top: 3px solid #DD2D3E; }
    .logo img { display: block; width: 100%; max-width: 180px; padding-bottom: 10px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 18px; }
    .header .col-1 { width: 54%; }
    .header .col-2 { width: 46%; }
    .header-col-1-details p, .header-col-2-details p {
      font-size: 13px;
      margin: 0px;
      padding: 0px;
      line-height: 17px;
      font-family: 'Helvetica Neue', 'Helvetica', Helvetica, Arial, sans-serif;
    }
    .user-detail { display: flex; justify-content: space-between; gap: 10px; margin-bottom: 2px; }
    .u-1 { min-width: 82px; color: #333; }
    .u-2 { text-align: right; overflow-wrap: anywhere; }
    .mail-heading p {
      border-bottom: 3px solid #DD2D3E;
      font-size: 20px;
      font-weight: bold;
      padding-bottom: 4px;
      margin: 14px 0px 18px;
      ${isPaid ? "color: green;" : ""}
    }
    .description-container { margin: 10px 0px; line-height: 17.5px; }
    .description-header, .final-price-footer {
      background-color: #DD2D3E;
      font-weight: bold;
      font-size: 13px;
      color: white;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 9px 20px;
    }
    .description-header p, .final-price-footer p { margin: 0px; }
    .description-body { background-color: PapayaWhip; }
    .job-description-div, .description-div, .discount-price-footer {
      padding: 0px 20px;
      font-size: 13px;
    }
    .job-description-div {
      border-bottom: 1px solid #DD2D3E;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .job-description-div p { padding: 10px 0px; margin: 0px; font-weight: 600; }
    .description-div {
      border-bottom: 2px solid #DD2D3E;
      padding-top: 8px;
      padding-bottom: 10px;
      overflow-wrap: anywhere;
    }
    .description-body ul, .description-body ol { padding-left: 22px; margin: 6px 0px; }
    .discount-price-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-weight: bold;
      border-bottom: 2px solid #DD2D3E;
      padding-top: 8px;
      padding-bottom: 8px;
    }
    .discount-price-footer p { margin: 0px; }
    .sub-balance-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 20px;
      font-size: 13px;
      font-weight: bold;
      border-bottom: 1px solid #eee;
    }
    .sub-balance-row.paid { background: #f0fdf4; color: #16a34a; }
    .sub-balance-row.partial { background: #fff7ed; color: #c2410c; }
    .paid-stamp-row { text-align: right; padding-top: 10px; }
    .paid-stamp-row img { width: 185px; max-width: 100%; }
    .note-container { line-height: 17.5px; margin-top: 12px; }
    .note-container p, .note-container div { font-size: 13px; margin: 5px 0px; overflow-wrap: anywhere; }
    .note, .payment-heading {
      margin: 8px 0px 6px;
      padding: 5px 0px !important;
      font-size: 15px !important;
      font-weight: bold;
      border-bottom: 2px solid #DD2D3E;
    }
    .payment-box {
      margin-top: 14px;
      background-color: #fff8f8;
      border: 1px solid #DD2D3E;
      border-radius: 10px;
      padding: 18px 22px;
    }
    .payment-box-title {
      font-size: 15px;
      font-weight: bold;
      color: #DD2D3E;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin: 0 0 10px;
      text-align: center;
    }
    .payment-list { list-style: none; padding: 0; margin: 0; font-size: 13px; }
    .payment-list li {
      display: flex;
      justify-content: space-between;
      padding: 6px 10px;
      border-bottom: 1px solid #eee;
      background: #fff;
    }
    .payment-list li strong { color: #DD2D3E; }
    .payment-ref { font-size: 11px; color: #666; margin: 10px 0 0; font-style: italic; text-align: center; }
    .doc-footer {
      margin-top: 18px;
      padding: 12px 18px;
      background-color: #DD2D3E;
      color: white;
      text-align: center;
      font-size: 12.5px;
      font-weight: bold;
    }
    .doc-footer a { color: white; }
    @media only screen and (max-width: 600px) {
      .main-container { padding: 6px 8px 14px; }
      .header { flex-direction: column; gap: 12px; }
      .header .col-1, .header .col-2 { width: 100%; }
    }
  </style>
</head>
<body>
  <div id="outer">
    <div id="doc-target">
      <div class="main-container">
        <div class="top-orange-line"></div>
        <div class="logo">
          <img src="${oldCrmLogoUrl}" title="logo" alt="Company logo" />
        </div>
        <div class="header">
          <div class="col-1">
            <div class="header-col-1-details">
              <p style="font-weight: bold;">E Electrics | E Electrics Limited</p>
              <p style="font-weight: bold;">Head Office: Dent Close, Essex,RM15 5DS</p>
              <p>Registration No: 12418331</p>
              <p>NAPIT Member No: 65513</p>
              <p>info@eelectrics.co.uk | 0800 999 1452</p>
            </div>
          </div>
          <div class="col-2">
            <div class="header-col-2-details">
              ${previewDetailRow(`${title} :`, form.documentNo || "-")}
              ${previewDetailRow("Date :", formatOldDate(form.issueDate))}
              ${form.cc ? previewDetailRow("Ref / PO :", form.cc) : ""}
              ${previewDetailRow("FAO :", clientName || "-")}
              ${previewDetailRow("Address :", form.addressLine || "-")}
              ${form.extraAddress ? previewDetailRow("Address 2 :", form.extraAddress) : ""}
              ${form.postalCode ? previewDetailRow("Post Code :", form.postalCode) : ""}
              ${
                form.hasOccupier && (form.occupierFirstName || form.occupierAddressLine || form.occupierPostalCode)
                  ? `${previewDetailRow("Occupier :", [form.occupierFirstName, form.occupierLastName].filter(Boolean).join(" ") || "-")}
                     ${previewDetailRow("Site Addr :", form.occupierAddressLine || "-")}
                     ${form.occupierExtraAddress ? previewDetailRow("Site Addr 2 :", form.occupierExtraAddress) : ""}
                     ${form.occupierPostalCode ? previewDetailRow("Site Post :", form.occupierPostalCode) : ""}`
                  : ""
              }
            </div>
          </div>
        </div>

        <div class="mail-heading">
          ${
            isPaid
              ? `<p>Invoice Paid <img src="${oldCrmPaidTickUrl}" width="18" style="vertical-align:middle;padding-left:4px;" alt="" /></p>`
              : `<p>${escapeHtml(title)}</p>`
          }
        </div>

        <div class="description-container">
          <div class="description-header">
            <p>Description</p>
            <p>Price</p>
          </div>
          <div class="description-body">
            <div class="job-description-div">
              <img width="20" src="${oldCrmArrowUrl}" alt="" />
              <p>${escapeHtml(form.jobTitle || "-")}</p>
            </div>
            <div class="description-div">${combinedDescription}</div>
          </div>
          <div class="description-footer">
            ${
              includeLabel
                ? `<div class="discount-price-footer">
                    <p>${escapeHtml(includeLabel)}</p>
                    <p>${formatPounds(total)}</p>
                  </div>`
                : ""
            }
            <div class="final-price-footer">
              <p>${isPaid ? "Total Paid" : "Total to be Paid"}</p>
              <p>${formatPounds(total)}</p>
            </div>
            ${
              !isPaid && paidAmount > 0
                ? `<div class="sub-balance-row paid">
                    <span>Total Paid to Date</span>
                    <span>- ${formatPounds(paidAmount)}</span>
                  </div>`
                : ""
            }
            ${
              isPartialCharge
                ? `<div class="sub-balance-row partial">
                    <span>Payment Requested Now (Partial Link)</span>
                    <span>${formatPounds(partialAmount)}</span>
                  </div>
                  <div class="final-price-footer">
                    <p>Remaining Balance Due Later</p>
                    <p>${formatPounds(remainingAfterCharge)}</p>
                  </div>`
                : !isPaid && paidAmount > 0
                  ? `<div class="final-price-footer">
                      <p>Remaining Balance Due</p>
                      <p>${formatPounds(remainingAmount)}</p>
                    </div>`
                  : ""
            }
          </div>
        </div>

        ${
          isPaid
            ? `<div class="paid-stamp-row"><img src="${oldCrmPaidStampUrl}" alt="Paid" /></div>`
            : ""
        }

        ${notes ? `<div class="note-container"><p class="note">Notes:</p><div>${notes}</div></div>` : ""}

        ${
          !isPaid
            ? `<div>
                <p class="payment-heading">Payment Method</p>
                <div class="payment-box">
                  <p class="payment-box-title">Preferred Payment Method - Bank Transfer</p>
                  <ul class="payment-list">
                    <li><strong>Bank Name:</strong> <span>Barclays Bank</span></li>
                    <li><strong>Account Name:</strong> <span>E electrics limited</span></li>
                    <li><strong>Account Number:</strong> <span>23929884</span></li>
                    <li><strong>Sort Code:</strong> <span>20-25-19</span></li>
                  </ul>
                  <p class="payment-ref">Please quote ${escapeHtml(form.documentNo || "invoice number")} as reference</p>
                </div>
              </div>`
            : ""
        }

        <div class="doc-footer">
          &copy; 2023 EElectrics. All rights reserved. For bookings and inquiries, contact us at <a href="mailto:info@eelectrics.co.uk">info@eelectrics.co.uk.</a>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function previewDetailRow(label: string, value: string) {
  return `<div class="user-detail"><div class="u-1"><p>${escapeHtml(label)}</p></div><div class="u-2"><p>${escapeHtml(value || "-")}</p></div></div>`;
}

function includeTotalLabel(includes: string[]) {
  const hasLabour = includes.includes("labour");
  const hasMaterial = includes.includes("material");
  if (hasLabour && hasMaterial) return "Total Including Labour and Materials";
  if (hasLabour) return "Total Including Only Labour";
  if (hasMaterial) return "Total Including Only Materials";
  if (includes.includes("total_paid")) return "Total Paid";
  return "";
}

function formatPounds(value: number) {
  return `£ ${Number(value || 0).toLocaleString("en-GB", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatOldDate(value: string) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  const parts = new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", year: "numeric" }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("day")} - ${part("month")} - ${part("year")}`;
}

function richText(value: string) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  const withoutDangerousTags = text.replace(/<\s*(script|style|iframe)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "");
  const withoutHandlers = withoutDangerousTags.replace(/\son\w+\s*=\s*(['"]).*?\1/gi, "");
  if (/<[a-z][\s\S]*>/i.test(withoutHandlers)) return withoutHandlers;
  return escapeHtml(withoutHandlers).replace(/\r?\n/g, "<br />");
}

function appendRichSnippet(current: string, snippet: string) {
  const currentHtml = String(current ?? "").trim();
  const snippetHtml = richText(snippet);
  return [currentHtml, snippetHtml].filter(Boolean).join(currentHtml ? "<p><br></p>" : "");
}

function escapeHtml(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function readFile(file: File): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        name: file.name,
        mimeType: file.type,
        size: file.size,
        dataUrl: String(reader.result)
      });
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function lineItemTotal(item: LineItem) {
  const quantity = Number(item.quantity || 0);
  const unitPrice = Number(item.unitPrice || 0);
  return quantity * unitPrice;
}

function normalizeLineItem(item: LineItem): LineItem {
  const quantity = Number(item.quantity || 0);
  const unitPrice = Number(item.unitPrice || 0);
  return {
    id: item.id ?? createLineItemId(),
    kind: item.kind,
    title: item.title,
    description: item.description ?? "",
    quantity,
    unitPrice,
    total: quantity * unitPrice
  };
}

function includeOptionsFromLineItems(items: LineItem[]) {
  const includes = new Set<string>();
  if (items.some((item) => item.kind === "LABOUR")) includes.add("labour");
  if (items.some((item) => item.kind === "MATERIAL")) includes.add("material");
  if (!includes.size) includes.add("total_paid");
  return Array.from(includes);
}

function invoiceBodyFromItems(notes: string, items: LineItem[]) {
  const rows = items
    .filter((item) => item.title.trim())
    .map((item) => {
      const description = item.description?.trim() ? ` - ${escapeHtml(item.description)}` : "";
      return `<li><strong>${escapeHtml(item.title)}</strong>${description}: ${formatPounds(lineItemTotal(item))}</li>`;
    })
    .join("");
  const itemHtml = rows ? `<ul>${rows}</ul>` : "";
  return [itemHtml, richText(notes)].filter(Boolean).join("");
}

function editableBillingDescription(description: string | undefined, items: LineItem[]) {
  const itemSummary = invoiceBodyFromItems("", items);
  let editableDescription = String(description ?? "");

  while (itemSummary && editableDescription.startsWith(itemSummary)) {
    editableDescription = editableDescription.slice(itemSummary.length);
  }

  return editableDescription;
}

function clientDisplayName(firstName: string, lastName: string) {
  return [firstName, lastName].filter(Boolean).join(" ") || "-";
}

function currentDateInputValue() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function DocumentFormPage() {
  const { id, type } = useParams();
  const [searchParams] = useSearchParams();
  const sourceDocumentId = searchParams.get("sourceDocumentId") ?? undefined;
  const cloneDocumentId = searchParams.get("cloneFrom") ?? undefined;
  const prefillDocumentId = cloneDocumentId ?? sourceDocumentId;
  const clientIdParam = searchParams.get("clientId") ?? undefined;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isEdit = Boolean(id);
  const isClone = Boolean(cloneDocumentId && !isEdit);
  const documentType = (type as DocumentType | undefined) ?? "INVOICE";
  const isBillingRoute = documentType === "INVOICE" || documentType === "QUOTATION";
  const currentDate = currentDateInputValue();

  const { data: existing } = useQuery({
    queryKey: ["document", id],
    queryFn: () => crmApi.document(id!),
    enabled: isEdit
  });
  const { data: source } = useQuery({
    queryKey: ["document", prefillDocumentId],
    queryFn: () => crmApi.document(prefillDocumentId!),
    enabled: Boolean(prefillDocumentId)
  });
  const { data: selectedClient } = useQuery({
    queryKey: ["client", clientIdParam],
    queryFn: () => crmApi.client(clientIdParam!),
    enabled: Boolean(clientIdParam && !isEdit && !prefillDocumentId)
  });
  const { data: clients = [] } = useQuery({
    queryKey: ["clients", "invoice-form"],
    queryFn: () => crmApi.clients(),
    enabled: true
  });

  const seed = useMemo<DocumentRecord | undefined>(() => existing ?? source, [existing, source]);
  const activeNoun = documentType === "BOOKING" ? "Booking" : documentType === "QUOTATION" ? "Quotation" : "Invoice";
  useDocumentTitle(
    isEdit
      ? existing?.documentNo
        ? `Edit ${existing.documentNo} · ${existing.type === "BOOKING" ? "Booking" : existing.type === "QUOTATION" ? "Quotation" : "Invoice"}`
        : `Edit ${activeNoun}`
      : isClone
        ? `Clone ${activeNoun}`
        : `Create ${activeNoun}`
  );
  const copyDocumentText = !isEdit && Boolean(source) && !isClone;
  const submitLockedRef = useRef(false);
  const [invoiceNotesOpen, setInvoiceNotesOpen] = useState(true);
  const [previewHtml, setPreviewHtml] = useState<{ title: string; html: string } | null>(null);

  const [form, setForm] = useState({
    type: documentType,
    status: "DRAFT",
    clientId: "",
    firstName: "",
    lastName: "",
    email: "",
    cc: "",
    phone: "",
    postalCode: "",
    addressLine: "",
    extraAddress: "",
    selectedAddress: undefined as unknown,
    hasOccupier: false,
    occupierFirstName: "",
    occupierLastName: "",
    occupierPhone: "",
    occupierPostalCode: "",
    occupierAddressLine: "",
    occupierExtraAddress: "",
    occupierSelectedAddress: undefined as unknown,
    jobTitle: "",
    description: "",
    greeting: "",
    emailNote: documentType === "BOOKING" || isBillingRoute ? defaultInvoiceNote : "",
    issueDate: currentDate,
    bookingDate: "",
    price: "",
    paidAmount: "",
    partialPaymentAmount: "",
    labourDescription: "",
    labourPrice: "",
    materialDescription: "",
    materialPrice: "",
    includeOptions: [] as string[],
    sendMail: true,
    sendImages: false,
    invoiceCheck: false,
    emailSubject: "",
    emailBody: "",
    pdfNotes: "",
    attachments: [] as Attachment[],
    lineItems: isBillingRoute ? defaultInvoiceRows : ([] as LineItem[])
  });
  const itemSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const copy = labels(form.type as DocumentType);
  const isBillingDocument = form.type === "INVOICE" || form.type === "QUOTATION";
  const billingNoun = form.type === "QUOTATION" ? "Quotation" : "Invoice";

  useEffect(() => {
    if (isEdit || prefillDocumentId) return;
    setForm((current) => {
      if (current.type === documentType) return current;
      const nextIsBillingDocument = documentType === "INVOICE" || documentType === "QUOTATION";
      return {
        ...current,
        type: documentType,
        status: "DRAFT",
        description: "",
        greeting: "",
        emailNote: documentType === "BOOKING" || nextIsBillingDocument ? defaultInvoiceNote : "",
        bookingDate: "",
        price: "",
        labourDescription: "",
        labourPrice: "",
        materialDescription: "",
        materialPrice: "",
        includeOptions: [],
        lineItems: nextIsBillingDocument ? defaultInvoiceRows.map(normalizeLineItem) : []
      };
    });
  }, [documentType, isEdit, prefillDocumentId]);

  useEffect(() => {
    if (!seed) return;
    setForm((current) => ({
      ...current,
      type: isEdit ? seed.type : documentType,
      status: isEdit ? seed.status ?? "DRAFT" : "DRAFT",
      clientId: seed.clientId ?? seed.client?.id ?? "",
      firstName: seed.client?.firstName ?? "",
      lastName: seed.client?.lastName ?? "",
      email: seed.client?.email ?? "",
      cc: seed.cc ?? "",
      phone: seed.phoneNo ?? seed.client?.phone ?? "",
      postalCode: seed.postalCode ?? "",
      addressLine: seed.addressLine ?? "",
      extraAddress: seed.extraAddress ?? "",
      selectedAddress: parseSelectedAddress(seed.selectedAddress),
      hasOccupier: Boolean(seed.hasOccupier),
      occupierFirstName: seed.occupierFirstName ?? "",
      occupierLastName: seed.occupierLastName ?? "",
      occupierPhone: seed.occupierPhone ?? "",
      occupierPostalCode: seed.occupierPostalCode ?? "",
      occupierAddressLine: seed.occupierAddressLine ?? "",
      occupierExtraAddress: seed.occupierExtraAddress ?? "",
      occupierSelectedAddress: parseSelectedAddress(seed.occupierSelectedAddress),
      jobTitle: seed.jobTitle ?? "",
      description: copyDocumentText ? "" : isBillingRoute ? editableBillingDescription(seed.description, seed.lineItems ?? []) : seed.description ?? "",
      greeting: copyDocumentText ? "" : seed.greeting ?? "",
      emailNote: copyDocumentText ? defaultInvoiceNote : seed.emailNote ?? (isBillingRoute ? defaultInvoiceNote : ""),
      issueDate: isClone ? currentDate : seed.issueDate?.slice(0, 10) ?? current.issueDate,
      bookingDate: isClone ? currentDate : seed.bookingDate?.slice(0, 10) ?? "",
      price: seed.price ? String(seed.price) : seed.total ? String(seed.total) : "",
      paidAmount: seed.paidAmount ? String(seed.paidAmount) : "",
      partialPaymentAmount: seed.partialPaymentAmount ? String(seed.partialPaymentAmount) : "",
      labourDescription: seed.lineItems?.find((item) => item.kind === "LABOUR")?.description ?? "",
      labourPrice: seed.lineItems?.find((item) => item.kind === "LABOUR")?.unitPrice ? String(seed.lineItems.find((item) => item.kind === "LABOUR")?.unitPrice) : "",
      materialDescription: seed.lineItems?.find((item) => item.kind === "MATERIAL")?.description ?? "",
      materialPrice: seed.lineItems?.find((item) => item.kind === "MATERIAL")?.unitPrice ? String(seed.lineItems.find((item) => item.kind === "MATERIAL")?.unitPrice) : "",
      includeOptions: parseInclude(seed.includeOptions),
      sendMail: isEdit ? seed.sendMail ?? true : true,
      sendImages: isEdit || isClone ? seed.sendImages ?? false : false,
      invoiceCheck: isEdit || isClone ? seed.invoiceCheck ?? false : false,
      emailSubject: copyDocumentText ? "" : seed.emailSubject ?? "",
      emailBody: copyDocumentText ? "" : seed.emailBody ?? "",
      pdfNotes: copyDocumentText ? "" : seed.pdfNotes ?? "",
      attachments: copyDocumentText ? [] : seed.attachments ?? [],
      lineItems: seed.lineItems?.length ? seed.lineItems.map(normalizeLineItem) : current.lineItems
    }));
  }, [seed, isEdit, isClone, documentType, isBillingRoute, copyDocumentText, currentDate]);

  useEffect(() => {
    if (!selectedClient || isEdit || prefillDocumentId) return;
    const recentDocument = selectedClient.documents?.find((item) => item.addressLine || item.extraAddress || item.postalCode);
    setForm((current) => ({
      ...current,
      clientId: selectedClient.id,
      firstName: selectedClient.firstName ?? "",
      lastName: selectedClient.lastName ?? "",
      email: selectedClient.email ?? "",
      phone: selectedClient.phone ?? "",
      postalCode: recentDocument?.postalCode ?? current.postalCode,
      addressLine: recentDocument?.addressLine ?? current.addressLine,
      extraAddress: recentDocument?.extraAddress ?? current.extraAddress
    }));
  }, [selectedClient, isEdit, prefillDocumentId]);

  const handleImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;
    const attachments = await Promise.all(files.map(readFile));
    setForm((current) => ({ ...current, attachments: [...current.attachments, ...attachments] }));
    event.target.value = "";
  };

  const hasLabour = form.includeOptions.includes("labour");
  const hasMaterial = form.includeOptions.includes("material");
  const hasTotalPaid = form.includeOptions.includes("total_paid");
  const labourAmount = hasLabour ? Number(form.labourPrice || 0) : 0;
  const materialAmount = hasMaterial ? Number(form.materialPrice || 0) : 0;
  const calculatedAmount = labourAmount + materialAmount;
  const invoiceLineItems = form.lineItems
    .filter((item) => item.title.trim() || item.description?.trim() || Number(item.unitPrice || 0))
    .map(normalizeLineItem);
  const invoiceAmount = invoiceLineItems.reduce((sum, item) => sum + lineItemTotal(item), 0);
  const legacyAmount = hasLabour || hasMaterial ? calculatedAmount : Number(form.price || 0);
  const documentAmount = isBillingDocument ? invoiceAmount : legacyAmount;
  const computedIncludeOptions = isBillingDocument ? includeOptionsFromLineItems(invoiceLineItems) : form.includeOptions;

  const selectedLineItems: LineItem[] =
    isBillingDocument
      ? invoiceLineItems
      : [
          ...(hasLabour
            ? [
                {
                  kind: "LABOUR" as const,
                  title: "Labour",
                  description: form.labourDescription,
                  quantity: 1,
                  unitPrice: labourAmount,
                  total: labourAmount
                }
              ]
            : []),
          ...(hasMaterial
            ? [
                {
                  kind: "MATERIAL" as const,
                  title: "Material",
                  description: form.materialDescription,
                  quantity: 1,
                  unitPrice: materialAmount,
                  total: materialAmount
                }
              ]
            : [])
        ];

  const validateInclude = () => {
    if (form.type === "BOOKING") return true;
    if (isBillingDocument) {
      if (!invoiceLineItems.length) {
        toast.error(`Add at least one ${billingNoun.toLowerCase()} item`);
        return false;
      }
      if (invoiceLineItems.some((item) => !item.title.trim())) {
        toast.error(`Every ${billingNoun.toLowerCase()} item needs a description`);
        return false;
      }
      if (invoiceLineItems.some((item) => Number(item.quantity || 0) <= 0)) {
        toast.error(`Every ${billingNoun.toLowerCase()} item needs quantity`);
        return false;
      }
      if (!Number.isFinite(invoiceAmount) || invoiceAmount <= 0) {
        toast.error(`${billingNoun} total must be greater than zero`);
        return false;
      }
      return true;
    }
    if (!form.includeOptions.length) {
      toast.error("Select at least one include option");
      return false;
    }
    if (hasLabour && !Number(form.labourPrice)) {
      toast.error("Labour price is required");
      return false;
    }
    if (hasMaterial && !Number(form.materialPrice)) {
      toast.error("Material price is required");
      return false;
    }
    if (!hasLabour && !hasMaterial && hasTotalPaid && !Number(form.price)) {
      toast.error("Currency amount is required");
      return false;
    }
    return true;
  };

  const previewBooking = () => {
    const html = buildOldBookingPreviewHtml({
      documentNo: existing?.documentNo ?? "-",
      bookingDate: form.bookingDate || form.issueDate,
      firstName: form.firstName,
      lastName: form.lastName,
      email: form.email,
      phone: form.phone,
      postalCode: form.postalCode,
      addressLine: form.addressLine,
      extraAddress: form.extraAddress,
      jobTitle: form.jobTitle,
      greeting: form.greeting,
      description: form.description,
      emailNote: form.emailNote,
      hasOccupier: form.hasOccupier,
      occupierFirstName: form.occupierFirstName,
      occupierLastName: form.occupierLastName,
      occupierPhone: form.occupierPhone,
      occupierAddressLine: form.occupierAddressLine,
      occupierPostalCode: form.occupierPostalCode,
      occupierExtraAddress: form.occupierExtraAddress
    });
    setPreviewHtml({ title: "Booking Preview", html });
  };

  const previewPdf = () => {
    const html = buildOldAmountPreviewHtml({
      type: form.type as DocumentType,
      documentNo: existing?.documentNo ?? "-",
      issueDate: form.issueDate,
      firstName: form.firstName,
      lastName: form.lastName,
      email: form.email,
      phone: form.phone,
      cc: form.cc,
      postalCode: form.postalCode,
      addressLine: form.addressLine,
      extraAddress: form.extraAddress,
      jobTitle: form.jobTitle,
      greeting: form.greeting,
      body: form.description || form.emailBody,
      emailNote: form.emailNote,
      includeOptions: computedIncludeOptions,
      lineItems: selectedLineItems,
      total: documentAmount,
      paidAmount: form.paidAmount ? Number(form.paidAmount) : 0,
      partialPaymentAmount: form.partialPaymentAmount ? Number(form.partialPaymentAmount) : 0,
      hasOccupier: form.hasOccupier,
      occupierFirstName: form.occupierFirstName,
      occupierLastName: form.occupierLastName,
      occupierPhone: form.occupierPhone,
      occupierAddressLine: form.occupierAddressLine,
      occupierPostalCode: form.occupierPostalCode,
      occupierExtraAddress: form.occupierExtraAddress
    });
    setPreviewHtml({ title: `${billingNoun} Preview`, html });
  };

  const mutation = useMutation({
    mutationFn: (overrides?: { sendMail?: boolean; status?: string }) => {
      if (!validateInclude()) throw new Error("Validation failed");
      const payload = {
        type: form.type,
        status: overrides?.status ?? form.status,
        clientId: form.clientId || (isEdit ? existing?.clientId : source?.clientId),
        client: {
          firstName: form.firstName,
          lastName: form.lastName,
          email: form.email,
          phone: form.phone
        },
        caseFileId: isClone ? undefined : isEdit ? existing?.caseFileId : source?.caseFileId,
        sourceDocumentId: isClone ? undefined : sourceDocumentId,
        createAsClone: isClone || undefined,
        jobTitle: form.jobTitle,
        description: isBillingDocument ? invoiceBodyFromItems(form.description, selectedLineItems) : form.description,
        greeting: form.greeting,
        emailNote: form.emailNote,
        cc: form.cc,
        phoneNo: form.phone,
        postalCode: form.postalCode,
        addressLine: form.addressLine,
        extraAddress: form.extraAddress,
        selectedAddress: form.selectedAddress,
        hasOccupier: Boolean(form.hasOccupier),
        occupierFirstName: form.hasOccupier ? form.occupierFirstName : undefined,
        occupierLastName: form.hasOccupier ? form.occupierLastName : undefined,
        occupierPhone: form.hasOccupier ? form.occupierPhone : undefined,
        occupierPostalCode: form.hasOccupier ? form.occupierPostalCode : undefined,
        occupierAddressLine: form.hasOccupier ? form.occupierAddressLine : undefined,
        occupierExtraAddress: form.hasOccupier ? form.occupierExtraAddress : undefined,
        occupierSelectedAddress: form.hasOccupier ? form.occupierSelectedAddress : undefined,
        issueDate: form.type === "BOOKING" ? undefined : form.issueDate || undefined,
        bookingDate: form.type === "BOOKING" ? form.bookingDate || form.issueDate || undefined : undefined,
        price: documentAmount,
        paidAmount: form.paidAmount ? Number(form.paidAmount) : undefined,
        partialPaymentAmount: form.partialPaymentAmount ? Number(form.partialPaymentAmount) : null,
        includeOptions: computedIncludeOptions,
        sendMail: overrides?.sendMail ?? form.sendMail,
        sendImages: form.sendImages,
        invoiceCheck: form.invoiceCheck,
        emailSubject: form.emailSubject,
        emailBody: form.emailBody,
        pdfNotes: form.pdfNotes,
        attachments: form.attachments,
        lineItems: selectedLineItems.map((item) => ({
          kind: item.kind,
          title: item.title,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice
        }))
      };
      return isEdit ? crmApi.updateDocument(id!, payload) : crmApi.createDocument(payload);
    },
    onSuccess: (saved, variables) => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      if ((variables?.sendMail ?? form.sendMail) && saved.emailStatus === "FAILED") {
        toast.error(saved.emailError || "Document saved, but email failed to send");
      } else {
        toast.success((variables?.sendMail ?? form.sendMail) ? "Saved and email sent" : "Saved successfully");
      }
      navigate(`/documents/${saved.id}`);
    },
    onError: (error) => {
      if (error instanceof Error && error.message === "Validation failed") return;
      toast.error("Unable to save document");
    },
    onSettled: () => {
      submitLockedRef.current = false;
    }
  });

  const submitDocument = (overrides?: { sendMail?: boolean; status?: string }) => {
    if (submitLockedRef.current || mutation.isPending) return;
    submitLockedRef.current = true;
    mutation.mutate(overrides);
  };

  const updateInvoiceItem = (index: number, patch: Partial<LineItem>) => {
    setForm((current) => ({
      ...current,
      lineItems: current.lineItems.map((item, itemIndex) => (itemIndex === index ? normalizeLineItem({ ...item, ...patch }) : item))
    }));
  };

  const addInvoiceItem = (kind: LineItem["kind"] = "OTHER") => {
    setForm((current) => ({
      ...current,
      lineItems: [
        ...current.lineItems,
        {
          id: createLineItemId(),
          kind,
          title: kind === "LABOUR" ? "Labour" : kind === "MATERIAL" ? "Materials" : "Service item",
          description: "",
          quantity: 1,
          unitPrice: 0,
          total: 0
        }
      ]
    }));
  };

  const removeInvoiceItem = (index: number) => {
    setForm((current) => ({
      ...current,
      lineItems: current.lineItems.filter((_, itemIndex) => itemIndex !== index)
    }));
  };

  const reorderInvoiceItems = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setForm((current) => {
      const oldIndex = current.lineItems.findIndex((item) => item.id === active.id);
      const newIndex = current.lineItems.findIndex((item) => item.id === over.id);
      if (oldIndex < 0 || newIndex < 0) return current;
      return { ...current, lineItems: arrayMove(current.lineItems, oldIndex, newIndex) };
    });
  };

  const addInvoiceDiscount = () => {
    setForm((current) => ({
      ...current,
      lineItems: [
        ...current.lineItems,
        {
          id: createLineItemId(),
          kind: "OTHER",
          title: "Discount",
          description: "",
          quantity: 1,
          unitPrice: -10,
          total: -10
        }
      ]
    }));
  };

  const addInvoiceVat = () => {
    const subtotal = form.lineItems.reduce((sum, item) => sum + lineItemTotal(item), 0);
    const vat = Math.max(0, subtotal * 0.2);
    setForm((current) => ({
      ...current,
      lineItems: [
        ...current.lineItems,
        {
          id: createLineItemId(),
          kind: "OTHER",
          title: "VAT",
          description: "20%",
          quantity: 1,
          unitPrice: Number(vat.toFixed(2)),
          total: Number(vat.toFixed(2))
        }
      ]
    }));
  };

  const applyInvoiceTemplate = (template: "standard" | "labour" | "materials" | "service") => {
    const templates: Record<typeof template, LineItem[]> = {
      standard: defaultInvoiceRows,
      labour: [{ kind: "LABOUR", title: "Labour installation", description: "", quantity: 1, unitPrice: 0, total: 0 }],
      materials: [{ kind: "MATERIAL", title: "Materials supplied", description: "", quantity: 1, unitPrice: 0, total: 0 }],
      service: [
        { kind: "LABOUR", title: "Electrical service visit", description: "", quantity: 1, unitPrice: 0, total: 0 },
        { kind: "OTHER", title: "Testing certificate", description: "", quantity: 1, unitPrice: 0, total: 0 }
      ]
    };
    setForm((current) => ({ ...current, lineItems: templates[template].map((item) => ({ ...normalizeLineItem(item), id: createLineItemId() })) }));
  };

  const previewModal = (
    <PreviewHtmlDialog
      preview={previewHtml}
      downloadUrl={isEdit && existing?.id ? crmApi.pdfDownloadUrl(existing.id) : undefined}
      onOpenChange={(open) => {
        if (!open) setPreviewHtml(null);
      }}
    />
  );

  if (isBillingDocument) {
    const subtotal = form.lineItems.reduce((sum, item) => sum + lineItemTotal(item), 0);

    return (
      <div className="mx-auto w-full min-w-0 max-w-[1680px] space-y-3 text-foreground">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{isEdit ? `Edit ${billingNoun}` : isClone ? `Clone as New ${billingNoun}` : `New ${billingNoun}`}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-border/70 bg-card px-4 text-foreground hover:bg-secondary" onClick={previewPdf}>
              <FileText className="h-4 w-4" /> Preview
            </Button>
            <Button type="button" variant="outline" className="h-10 rounded-xl border-border/70 bg-card px-5 text-foreground hover:bg-secondary" onClick={() => submitDocument({ sendMail: false, status: "DRAFT" })} loading={mutation.isPending}>
              <Save className="h-4 w-4" /> Save Draft
            </Button>
            <Button asChild size="icon" variant="outline" className="h-10 w-10 rounded-xl border-border/70 bg-card text-foreground hover:bg-secondary">
              <Link to="/documents">
                <Settings className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-border/50 bg-card/75 px-4 py-4 shadow-sm backdrop-blur-xl sm:px-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:items-center">
            {[
              ["Client", "Add client details"],
              ["Items", "Add items and amounts"],
              ["Notes", "Email and PDF text"],
              ["Preview", "Review and send"]
            ].map(([step, caption], index) => (
              <div key={step} className="flex items-center gap-4">
                <span className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${index < 2 ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>
                  {index + 1}
                </span>
                <div>
                  <div className="text-sm font-semibold">{step}</div>
                  <div className="text-xs text-muted-foreground">{caption}</div>
                </div>
                {index < 3 ? <div className="ml-auto hidden h-px flex-1 bg-border xl:block" /> : null}
              </div>
            ))}
          </div>
        </div>

        <div className="mx-auto min-w-0 max-w-6xl">
          <div className="min-w-0 space-y-3">
            <div className="rounded-2xl border border-border/50 bg-card/75 p-4 shadow-sm backdrop-blur-xl sm:p-5">
              <h2 className="mb-4 text-base font-bold">Client & {billingNoun} Details</h2>
              <div className="space-y-4">
                <div className="grid gap-x-5 gap-y-4 md:grid-cols-2 lg:grid-cols-3">
                  <label className="space-y-2 md:col-span-2 lg:col-span-3">
                    <span className={fieldLabelClass}>Select Existing Client (or type directly below for new client)</span>
                    <InvoiceClientPicker
                      clients={clients}
                      value={clientDisplayName(form.firstName, form.lastName) === "-" ? "" : clientDisplayName(form.firstName, form.lastName)}
                      onType={(value) => {
                        const [firstName = "", ...rest] = value.trimStart().split(/\s+/);
                        setForm({ ...form, clientId: "", firstName, lastName: rest.join(" ") });
                      }}
                      onSelect={(client) => {
                        const recentDocument = client.documents?.find((item) => item.addressLine || item.extraAddress || item.postalCode);
                        setForm({
                          ...form,
                          clientId: client.id,
                          firstName: client.firstName ?? "",
                          lastName: client.lastName ?? "",
                          email: client.email ?? "",
                          phone: client.phone ?? "",
                          postalCode: recentDocument?.postalCode ?? form.postalCode,
                          addressLine: recentDocument?.addressLine ?? form.addressLine,
                          extraAddress: recentDocument?.extraAddress ?? form.extraAddress
                        });
                      }}
                    />
                  </label>
                  <IconField icon={User} label="First Name" value={form.firstName} onChange={(firstName) => setForm({ ...form, firstName, clientId: "" })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                  <IconField icon={User} label="Last Name (Optional)" value={form.lastName} onChange={(lastName) => setForm({ ...form, lastName, clientId: "" })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                  <IconField icon={Mail} label="Email" type="email" value={form.email} onChange={(email) => setForm({ ...form, email })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                  <IconField icon={Phone} label="Phone Number /UK Format/ (Optional)" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                  <IconField icon={Hash} label="Reference / PO (optional)" value={form.cc} onChange={(cc) => setForm({ ...form, cc })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                </div>

                <AddressSelector
                  postcode={form.postalCode}
                  onPostcodeChange={(postalCode) => setForm({ ...form, postalCode })}
                  address={form.addressLine}
                  onAddressChange={(addressLine) => setForm({ ...form, addressLine })}
                  address2={form.extraAddress}
                  onAddress2Change={(extraAddress) => setForm({ ...form, extraAddress })}
                  fieldLabelClass={fieldLabelClass}
                  inputClassName={invoiceInputClass}
                />

                <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">
                  <IconField icon={Calendar} label={`${billingNoun} Date`} type="date" value={form.issueDate} onChange={(issueDate) => setForm({ ...form, issueDate })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                  <IconField icon={FileText} label="Job Description" value={form.jobTitle} onChange={(jobTitle) => setForm({ ...form, jobTitle })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                </div>

                <OccupierFieldsCard
                  hasOccupier={form.hasOccupier}
                  onToggle={(hasOccupier) => setForm((curr) => ({ ...curr, hasOccupier }))}
                  firstName={form.occupierFirstName}
                  onChangeFirstName={(occupierFirstName) => setForm((curr) => ({ ...curr, occupierFirstName }))}
                  lastName={form.occupierLastName}
                  onChangeLastName={(occupierLastName) => setForm((curr) => ({ ...curr, occupierLastName }))}
                  phone={form.occupierPhone}
                  onChangePhone={(occupierPhone) => setForm((curr) => ({ ...curr, occupierPhone }))}
                  postalCode={form.occupierPostalCode}
                  onChangePostalCode={(occupierPostalCode) => setForm((curr) => ({ ...curr, occupierPostalCode }))}
                  addressLine={form.occupierAddressLine}
                  onChangeAddress={(occupierAddressLine) => setForm((curr) => ({ ...curr, occupierAddressLine }))}
                  extraAddress={form.occupierExtraAddress}
                  onChangeExtraAddress={(occupierExtraAddress) => setForm((curr) => ({ ...curr, occupierExtraAddress }))}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-border/50 bg-card/75 p-4 shadow-sm backdrop-blur-xl">
              <h2 className="mb-3 text-base font-bold">Items</h2>
              <div className="overflow-hidden rounded-2xl border border-border/60">
                <div className="hidden grid-cols-[26px_minmax(0,1fr)_128px_128px_40px] bg-secondary/60 px-3 py-2 text-xs font-bold text-muted-foreground sm:grid">
                  <span />
                  <span>Description</span>
                  <span>Price (GBP)</span>
                  <span className="text-right">Amount (GBP)</span>
                  <span />
                </div>
                <DndContext sensors={itemSensors} collisionDetection={closestCenter} onDragEnd={reorderInvoiceItems}>
                  <SortableContext items={form.lineItems.map((item) => item.id!)} strategy={verticalListSortingStrategy}>
                    {form.lineItems.map((item, index) => (
                      <SortableInvoiceItemRow
                        key={item.id}
                        id={item.id!}
                        item={item}
                        index={index}
                        onUpdate={updateInvoiceItem}
                        onRemove={removeInvoiceItem}
                      />
                    ))}
                  </SortableContext>
                </DndContext>
              </div>
              <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="rounded-xl border-primary/25 bg-background text-primary hover:bg-primary/10" onClick={() => addInvoiceItem("OTHER")}>
                    <Plus className="h-4 w-4" /> Add item
                  </Button>
                  <Button type="button" variant="outline" className="rounded-xl border-border/70 bg-background text-foreground hover:bg-secondary" onClick={addInvoiceDiscount}>
                    <Percent className="h-4 w-4" /> Add discount
                  </Button>
                </div>
                <div className="w-full space-y-2.5 rounded-2xl bg-secondary/50 p-4 text-sm sm:w-[340px]">
                  <div className="flex justify-between text-muted-foreground"><span>Subtotal</span><span>£{subtotal.toFixed(2)}</span></div>
                  <div className="flex justify-between border-t border-border/70 pt-2 text-base font-bold"><span>Total Amount</span><span>£{subtotal.toFixed(2)}</span></div>

                  {Number(form.paidAmount || 0) > 0 ? (
                    <>
                      <div className="flex justify-between text-emerald-600 font-medium text-xs">
                        <span>Paid to Date</span>
                        <span>- £{Number(form.paidAmount).toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between border-t border-border/70 pt-1 text-sm font-semibold text-primary">
                        <span>Outstanding Balance</span>
                        <span>£{Math.max(0, subtotal - Number(form.paidAmount)).toFixed(2)}</span>
                      </div>
                    </>
                  ) : null}

                  <div className="pt-2 border-t border-border/70">
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-foreground">
                        Payment Link Amount (£)
                      </label>
                      <span className="text-[10px] text-muted-foreground font-medium">Optional</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mb-1.5 leading-snug">
                      Specify an amount to collect via the online payment link. Any remaining balance will be retained for future settlement.
                    </p>
                    <Input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={Math.max(0, subtotal - Number(form.paidAmount || 0))}
                      placeholder={`Full balance (£${Math.max(0, subtotal - Number(form.paidAmount || 0)).toFixed(2)})`}
                      className="h-9 text-sm bg-background/80 border-border"
                      value={form.partialPaymentAmount}
                      onChange={(e) => setForm({ ...form, partialPaymentAmount: e.target.value })}
                    />
                  </div>

                  {Number(form.partialPaymentAmount || 0) > 0 &&
                  Number(form.partialPaymentAmount || 0) < Math.max(0, subtotal - Number(form.paidAmount || 0)) ? (
                    <div className="rounded-xl border border-primary/20 bg-primary/5 p-2.5 text-xs space-y-1.5 mt-2 animate-in fade-in-50">
                      <div className="flex justify-between items-center text-primary font-bold">
                        <span>Link will charge:</span>
                        <span className="text-sm">£{Number(form.partialPaymentAmount).toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between items-center text-muted-foreground border-t border-border/60 pt-1 text-[11px]">
                        <span>Remaining balance:</span>
                        <span className="font-semibold text-foreground">
                          £{Math.max(0, subtotal - Number(form.paidAmount || 0) - Number(form.partialPaymentAmount)).toFixed(2)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-between items-center pt-1 text-[11px] text-muted-foreground">
                      <span>Link will charge:</span>
                      <span className="font-medium text-foreground">
                        Full remaining balance (£{Math.max(0, subtotal - Number(form.paidAmount || 0)).toFixed(2)})
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="overflow-hidden rounded-2xl border border-border/50 bg-card/75 shadow-sm backdrop-blur-xl">
              <button
                type="button"
                className="flex h-12 w-full items-center justify-between px-4 text-sm font-semibold text-foreground"
                onClick={() => setInvoiceNotesOpen((current) => !current)}
              >
                <span>Additional Notes (optional)</span>
                <ChevronDown className={`h-4 w-4 transition ${invoiceNotesOpen ? "rotate-180" : ""}`} />
              </button>
              {invoiceNotesOpen ? (
                <div className="grid gap-5 border-t border-border/60 p-4 sm:p-5">
                  <div className="space-y-2">
                    <span className={fieldLabelClass}>Greeting Description</span>
                    <SnippetSelect targetLabel="greeting" onInsert={(text) => setForm((current) => ({ ...current, greeting: appendRichSnippet(current.greeting, text) }))} />
                    <RichTextarea ariaLabel="Greeting Description" value={form.greeting} onChange={(greeting) => setForm((current) => ({ ...current, greeting }))} minHeight="min-h-24" />
                  </div>
                  <div className="space-y-2">
                    <span className={fieldLabelClass}>{billingNoun} Description</span>
                    <SnippetSelect targetLabel={`${billingNoun.toLowerCase()} description`} onInsert={(text) => setForm((current) => ({ ...current, description: appendRichSnippet(current.description, text) }))} />
                    <RichTextarea ariaLabel={`${billingNoun} Description`} value={form.description} onChange={(description) => setForm((current) => ({ ...current, description }))} minHeight="min-h-28" />
                  </div>
                  <div className="space-y-2">
                    <span className={fieldLabelClass}>Notes</span>
                    <SnippetSelect targetLabel="notes" onInsert={(text) => setForm((current) => ({ ...current, emailNote: appendRichSnippet(current.emailNote, text) }))} />
                    <RichTextarea ariaLabel="Notes" value={form.emailNote} onChange={(emailNote) => setForm((current) => ({ ...current, emailNote }))} minHeight="min-h-24" />
                  </div>
                  <label className="space-y-2">
                    <span className={fieldLabelClass}>Images</span>
                    <Input className={formInputClass} type="file" multiple accept="image/*" onChange={handleImages} />
                  </label>
                  {form.attachments.length ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {form.attachments.map((attachment, index) => (
                        <div key={`${attachment.name}-${index}`} className="overflow-hidden rounded-2xl border border-border/60 bg-secondary/40">
                          <img src={attachment.dataUrl} alt={attachment.name} className="h-28 w-full object-cover" />
                          <div className="flex items-center justify-between gap-2 p-2">
                            <span className="truncate text-xs text-muted-foreground">{attachment.name}</span>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-primary hover:bg-primary/10"
                              onClick={() =>
                                setForm((current) => ({
                                  ...current,
                                  attachments: current.attachments.filter((_, itemIndex) => itemIndex !== index)
                                }))
                              }
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-3">
                    <ToggleSwitch label="Send Images in Mail ?" checked={form.sendImages} onChange={(sendImages) => setForm({ ...form, sendImages })} />
                    <MailToggleButton checked={form.sendMail} onChange={(sendMail) => setForm({ ...form, sendMail })} />
                  </div>
                </div>
              ) : null}
            </div>
            <div className="rounded-2xl border border-border/50 bg-card/75 p-4 shadow-sm backdrop-blur-xl">
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
                <Button type="button" variant="outline" className="h-12 rounded-xl border-border/70 bg-background px-3 text-xs text-foreground hover:bg-secondary sm:text-sm" onClick={() => navigate(-1)}>
                  <ArrowLeft className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" /> Back
                </Button>
                <Button type="button" variant="outline" className="h-12 rounded-xl border-border/70 bg-background px-3 text-xs text-foreground hover:bg-secondary sm:text-sm" onClick={() => submitDocument({ sendMail: false, status: "DRAFT" })} loading={mutation.isPending}>
                  <Save className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" /> Save Draft
                </Button>
                <Button type="button" variant="outline" className="h-12 rounded-xl border-border/70 bg-background px-3 text-xs text-foreground hover:bg-secondary sm:text-sm" onClick={previewPdf}>
                  <FileText className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" /> Preview PDF
                </Button>
                <Button className="h-12 rounded-xl px-3 text-xs sm:text-sm" onClick={() => submitDocument()} disabled={!form.firstName || !form.jobTitle} loading={mutation.isPending}>
                  <Send className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" /> Send {billingNoun}
                </Button>
              </div>
            </div>
          </div>

        </div>
        {previewModal}
      </div>
    );
  }

  if (form.type === "BOOKING") {
    return (
      <div className="mx-auto w-full min-w-0 max-w-[1680px] space-y-3 text-foreground">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <Button
              type="button"
              variant="ghost"
              className="mb-1 h-8 px-0 text-muted-foreground hover:bg-transparent hover:text-primary"
              onClick={() => navigate(-1)}
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{isEdit ? "Edit Booking" : isClone ? "Clone as New Booking" : "New Booking"}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" className="h-10 rounded-xl border-border/70 bg-card px-4 text-foreground hover:bg-secondary" onClick={previewBooking}>
              <FileText className="h-4 w-4" /> Preview
            </Button>
            <Button type="button" variant="outline" className="h-10 rounded-xl border-border/70 bg-card px-5 text-foreground hover:bg-secondary" onClick={() => submitDocument({ sendMail: false, status: "DRAFT" })} loading={mutation.isPending}>
              <Save className="h-4 w-4" /> Save Draft
            </Button>
            <Button asChild size="icon" variant="outline" className="h-10 w-10 rounded-xl border-border/70 bg-card text-foreground hover:bg-secondary">
              <Link to="/settings">
                <Settings className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>

        <div className="rounded-2xl border border-border/50 bg-card/75 px-4 py-4 shadow-sm backdrop-blur-xl sm:px-6">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 xl:items-center">
            {[
              ["Client", "Add client details"],
              ["Booking Details", "Date, address and job"],
              ["Email & Images", "Message and attachments"],
              ["Preview", "Review and send"]
            ].map(([step, caption], index) => (
              <div key={step} className="flex items-center gap-4">
                <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${index < 2 ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold">{step}</div>
                  <div className="truncate text-xs text-muted-foreground">{caption}</div>
                </div>
                {index < 3 ? <div className="ml-auto hidden h-px flex-1 bg-border xl:block" /> : null}
              </div>
            ))}
          </div>
        </div>

        <div className="mx-auto min-w-0 max-w-6xl">
          <div className="min-w-0 space-y-3">
            <div className="rounded-2xl border border-border/50 bg-card/75 p-4 shadow-sm backdrop-blur-xl sm:p-5">
              <h2 className="mb-4 text-base font-bold">Client & Booking Details</h2>
              <div className="space-y-4">
                <div className="grid gap-x-5 gap-y-4 md:grid-cols-2 lg:grid-cols-3">
                  <label className="space-y-2 md:col-span-2 lg:col-span-3">
                    <span className={fieldLabelClass}>Select Existing Client (or type directly below for new client)</span>
                    <InvoiceClientPicker
                      clients={clients}
                      value={clientDisplayName(form.firstName, form.lastName) === "-" ? "" : clientDisplayName(form.firstName, form.lastName)}
                      onType={(value) => {
                        const [firstName = "", ...rest] = value.trimStart().split(/\s+/);
                        setForm({ ...form, clientId: "", firstName, lastName: rest.join(" ") });
                      }}
                      onSelect={(client) => {
                        const recentDocument = client.documents?.find((item) => item.addressLine || item.extraAddress || item.postalCode);
                        setForm({
                          ...form,
                          clientId: client.id,
                          firstName: client.firstName ?? "",
                          lastName: client.lastName ?? "",
                          email: client.email ?? "",
                          phone: client.phone ?? "",
                          postalCode: recentDocument?.postalCode ?? form.postalCode,
                          addressLine: recentDocument?.addressLine ?? form.addressLine,
                          extraAddress: recentDocument?.extraAddress ?? form.extraAddress
                        });
                      }}
                    />
                  </label>
                  <IconField icon={User} label="First Name" value={form.firstName} onChange={(firstName) => setForm({ ...form, firstName, clientId: "" })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                  <IconField icon={User} label="Last Name (Optional)" value={form.lastName} onChange={(lastName) => setForm({ ...form, lastName, clientId: "" })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                  <IconField icon={Mail} label="Email" type="email" value={form.email} onChange={(email) => setForm({ ...form, email })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                  <IconField icon={Phone} label="Phone Number /UK Format/ (Optional)" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                  <IconField icon={Mail} label="CC (Optional)" type="email" value={form.cc} onChange={(cc) => setForm({ ...form, cc })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                </div>

                <AddressSelector
                  postcode={form.postalCode}
                  onPostcodeChange={(postalCode) => setForm({ ...form, postalCode })}
                  address={form.addressLine}
                  onAddressChange={(addressLine) => setForm({ ...form, addressLine })}
                  address2={form.extraAddress}
                  onAddress2Change={(extraAddress) => setForm({ ...form, extraAddress })}
                  fieldLabelClass={fieldLabelClass}
                  inputClassName={invoiceInputClass}
                />

                <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">
                  <IconField
                    icon={Calendar}
                    label="Booking Date"
                    type="date"
                    value={form.bookingDate || form.issueDate}
                    onChange={(value) => setForm({ ...form, issueDate: value, bookingDate: value })}
                    inputClassName={invoiceInputClass}
                    iconClassName="border-border/70 bg-background text-muted-foreground"
                  />
                  <IconField icon={FileText} label="Job Description" value={form.jobTitle} onChange={(jobTitle) => setForm({ ...form, jobTitle })} inputClassName={invoiceInputClass} iconClassName="border-border/70 bg-background text-muted-foreground" />
                </div>

                <OccupierFieldsCard
                  hasOccupier={form.hasOccupier}
                  onToggle={(hasOccupier) => setForm((curr) => ({ ...curr, hasOccupier }))}
                  firstName={form.occupierFirstName}
                  onChangeFirstName={(occupierFirstName) => setForm((curr) => ({ ...curr, occupierFirstName }))}
                  lastName={form.occupierLastName}
                  onChangeLastName={(occupierLastName) => setForm((curr) => ({ ...curr, occupierLastName }))}
                  phone={form.occupierPhone}
                  onChangePhone={(occupierPhone) => setForm((curr) => ({ ...curr, occupierPhone }))}
                  postalCode={form.occupierPostalCode}
                  onChangePostalCode={(occupierPostalCode) => setForm((curr) => ({ ...curr, occupierPostalCode }))}
                  addressLine={form.occupierAddressLine}
                  onChangeAddress={(occupierAddressLine) => setForm((curr) => ({ ...curr, occupierAddressLine }))}
                  extraAddress={form.occupierExtraAddress}
                  onChangeExtraAddress={(occupierExtraAddress) => setForm((curr) => ({ ...curr, occupierExtraAddress }))}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-border/50 bg-card/75 p-4 shadow-sm backdrop-blur-xl sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold">Message Content</h2>
                  <p className="mt-1 text-xs text-muted-foreground">This content is used in booking email and PDF.</p>
                </div>
                <Mail className="h-5 w-5 text-primary" />
              </div>
              <div className="grid gap-5">
                <div className="space-y-2">
                  <span className={fieldLabelClass}>Greeting Description</span>
                  <SnippetSelect targetLabel="greeting" onInsert={(text) => setForm((current) => ({ ...current, greeting: appendRichSnippet(current.greeting, text) }))} />
                  <RichTextarea ariaLabel="Greeting Description" value={form.greeting} onChange={(greeting) => setForm((current) => ({ ...current, greeting }))} minHeight="min-h-40" />
                </div>
                <div className="space-y-2">
                  <span className={fieldLabelClass}>Booking Description</span>
                  <SnippetSelect targetLabel="booking description" onInsert={(text) => setForm((current) => ({ ...current, description: appendRichSnippet(current.description, text) }))} />
                  <RichTextarea ariaLabel="Booking Description" value={form.description} onChange={(description) => setForm((current) => ({ ...current, description }))} minHeight="min-h-36" />
                </div>
                <div className="space-y-2">
                  <span className={fieldLabelClass}>Notes</span>
                  <SnippetSelect targetLabel="notes" onInsert={(text) => setForm((current) => ({ ...current, emailNote: appendRichSnippet(current.emailNote, text) }))} />
                  <RichTextarea ariaLabel="Notes" value={form.emailNote} onChange={(emailNote) => setForm((current) => ({ ...current, emailNote }))} minHeight="min-h-24" />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border/50 bg-card/75 p-4 shadow-sm backdrop-blur-xl sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold">Images & Email</h2>
                  <p className="mt-1 text-xs text-muted-foreground">Upload job images and choose email options.</p>
                </div>
                <ImagePlus className="h-5 w-5 text-primary" />
              </div>
              <label className="block space-y-2">
                <span className={fieldLabelClass}>Images</span>
                <Input className={formInputClass} type="file" multiple accept="image/*" onChange={handleImages} />
              </label>
              {form.attachments.length ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {form.attachments.map((attachment, index) => (
                    <div key={`${attachment.name}-${index}`} className="overflow-hidden rounded-2xl border border-border/60 bg-secondary/40">
                      <img src={attachment.dataUrl} alt={attachment.name} className="h-28 w-full object-cover" />
                      <div className="flex items-center justify-between gap-2 p-2">
                        <span className="truncate text-xs text-muted-foreground">{attachment.name}</span>
                        <Button
                          type="button"
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-primary hover:bg-primary/10"
                          onClick={() =>
                            setForm((current) => ({
                              ...current,
                              attachments: current.attachments.filter((_, itemIndex) => itemIndex !== index)
                            }))
                          }
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-4 rounded-2xl border border-dashed border-border bg-background/50 p-6 text-center text-sm font-semibold text-muted-foreground">No images selected</div>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <MailToggleButton checked={form.sendMail} onChange={(sendMail) => setForm({ ...form, sendMail })} />
                <ToggleSwitch label="Send Images in Mail ?" checked={form.sendImages} onChange={(sendImages) => setForm({ ...form, sendImages })} />
              </div>
            </div>

            <div className="rounded-2xl border border-border/50 bg-card/75 p-4 shadow-sm backdrop-blur-xl">
              <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
                <Button type="button" variant="outline" className="h-12 rounded-xl border-border/70 bg-background px-3 text-xs text-foreground hover:bg-secondary sm:text-sm" onClick={() => navigate(-1)}>
                  <ArrowLeft className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" /> Back
                </Button>
                <Button type="button" variant="outline" className="h-12 rounded-xl border-border/70 bg-background px-3 text-xs text-foreground hover:bg-secondary sm:text-sm" onClick={() => submitDocument({ sendMail: false, status: "DRAFT" })} loading={mutation.isPending}>
                  <Save className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" /> Save Draft
                </Button>
                <Button type="button" variant="outline" className="h-12 rounded-xl border-border/70 bg-background px-3 text-xs text-foreground hover:bg-secondary sm:text-sm" onClick={previewBooking}>
                  <FileText className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" /> Preview
                </Button>
                <Button className="h-12 rounded-xl px-2.5 text-xs sm:px-3 sm:text-sm" onClick={() => submitDocument()} disabled={!form.firstName || !form.jobTitle} loading={mutation.isPending}>
                  <Send className="h-4 w-4 shrink-0 sm:h-5 sm:w-5" /> <span className="truncate">Send Booking</span>
                </Button>
              </div>
            </div>
          </div>

        </div>
        {previewModal}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-sm">
            <FileText className="h-4 w-4" /> {isEdit ? `Edit ${form.type.toLowerCase()}` : copy.title}
          </CardTitle>
          <Button asChild size="sm">
            <Link to="/documents">Back</Link>
          </Button>
        </CardHeader>
      </Card>

      <Card>
        <CardContent className="grid gap-4 pt-5 md:grid-cols-3">
          <IconField icon={User} label="First Name" value={form.firstName} onChange={(firstName) => setForm({ ...form, firstName })} />
          <IconField icon={User} label="Last Name (Optional)" value={form.lastName} onChange={(lastName) => setForm({ ...form, lastName })} />
          <IconField icon={Mail} label="Email" type="email" value={form.email} onChange={(email) => setForm({ ...form, email })} />
          <IconField icon={Mail} label="CC (Optional)" type="email" value={form.cc} onChange={(cc) => setForm({ ...form, cc })} />
          <IconField icon={Phone} label="Phone Number /UK Format/ (Optional)" value={form.phone} onChange={(phone) => setForm({ ...form, phone })} />
          <div className="md:col-span-3">
            <AddressSelector
              postcode={form.postalCode}
              onPostcodeChange={(postalCode) => setForm({ ...form, postalCode })}
              address={form.addressLine}
              onAddressChange={(addressLine) => setForm({ ...form, addressLine })}
              address2={form.extraAddress}
              onAddress2Change={(extraAddress) => setForm({ ...form, extraAddress })}
              fieldLabelClass={fieldLabelClass}
            />
          </div>
          <IconField icon={Calendar} label="Date" type="date" value={form.issueDate} onChange={(issueDate) => setForm({ ...form, issueDate })} />
          <IconField icon={FileText} label="Job Description" value={form.jobTitle} onChange={(jobTitle) => setForm({ ...form, jobTitle })} />
          <div className="md:col-span-3">
            <OccupierFieldsCard
              hasOccupier={form.hasOccupier}
              onToggle={(hasOccupier) => setForm((curr) => ({ ...curr, hasOccupier }))}
              firstName={form.occupierFirstName}
              onChangeFirstName={(occupierFirstName) => setForm((curr) => ({ ...curr, occupierFirstName }))}
              lastName={form.occupierLastName}
              onChangeLastName={(occupierLastName) => setForm((curr) => ({ ...curr, occupierLastName }))}
              phone={form.occupierPhone}
              onChangePhone={(occupierPhone) => setForm((curr) => ({ ...curr, occupierPhone }))}
              postalCode={form.occupierPostalCode}
              onChangePostalCode={(occupierPostalCode) => setForm((curr) => ({ ...curr, occupierPostalCode }))}
              addressLine={form.occupierAddressLine}
              onChangeAddress={(occupierAddressLine) => setForm((curr) => ({ ...curr, occupierAddressLine }))}
              extraAddress={form.occupierExtraAddress}
              onChangeExtraAddress={(occupierExtraAddress) => setForm((curr) => ({ ...curr, occupierExtraAddress }))}
            />
          </div>
          <div>
            <IncludeMultiSelect
              value={form.includeOptions}
              onChange={(includeOptions) => setForm({ ...form, includeOptions })}
            />
          </div>
          {hasTotalPaid && !hasLabour && !hasMaterial ? (
            <IconField icon={PoundSterling} label="Currency" type="number" value={form.price} onChange={(price) => setForm({ ...form, price })} />
          ) : null}
          {hasLabour ? (
            <IncludePriceSection
              title="Labour"
              price={form.labourPrice}
              onPriceChange={(labourPrice) => setForm({ ...form, labourPrice })}
            />
          ) : null}
          {hasMaterial ? (
            <IncludePriceSection
              title="Material"
              price={form.materialPrice}
              onPriceChange={(materialPrice) => setForm({ ...form, materialPrice })}
            />
          ) : null}
          <div className="space-y-2 md:col-span-3">
            <span className={fieldLabelClass}>Greeting Description</span>
            <SnippetSelect targetLabel="greeting" onInsert={(text) => setForm((current) => ({ ...current, greeting: appendRichSnippet(current.greeting, text) }))} />
            <RichTextarea ariaLabel="Greeting Description" value={form.greeting} onChange={(greeting) => setForm((current) => ({ ...current, greeting }))} minHeight="min-h-44" />
          </div>
          <div className="space-y-2 md:col-span-3">
            <span className={fieldLabelClass}>{copy.body}</span>
            <SnippetSelect targetLabel={copy.body.toLowerCase()} onInsert={(text) => setForm((current) => ({ ...current, description: appendRichSnippet(current.description, text) }))} />
            <RichTextarea ariaLabel={copy.body} value={form.description} onChange={(description) => setForm((current) => ({ ...current, description }))} minHeight="min-h-44" />
          </div>
          <div className="space-y-2 md:col-span-3">
            <span className={fieldLabelClass}>Notes (optional)</span>
            <SnippetSelect targetLabel="notes" onInsert={(text) => setForm((current) => ({ ...current, emailNote: appendRichSnippet(current.emailNote, text) }))} />
            <RichTextarea ariaLabel="Notes" value={form.emailNote} onChange={(emailNote) => setForm((current) => ({ ...current, emailNote }))} minHeight="min-h-32" />
          </div>

          <label className="space-y-2 md:col-span-3">
            <span className={fieldLabelClass}>Images</span>
            <Input type="file" multiple accept="image/*" onChange={handleImages} />
          </label>

          <div className="min-h-11 rounded-xl border border-border/70 bg-background/40 md:col-span-3">
            {form.attachments.length ? (
              <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-4">
                {form.attachments.map((attachment, index) => (
                  <div key={`${attachment.name}-${index}`} className="overflow-hidden rounded-md border">
                    <img src={attachment.dataUrl} alt={attachment.name} className="h-28 w-full object-cover" />
                    <div className="flex items-center justify-between gap-2 p-2">
                      <span className="truncate text-xs text-muted-foreground">{attachment.name}</span>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            attachments: current.attachments.filter((_, itemIndex) => itemIndex !== index)
                          }))
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>

          <div className="space-y-8 md:col-span-3">
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => submitDocument()} disabled={!form.firstName || !form.jobTitle} loading={mutation.isPending}>
                Send
              </Button>
              <Button type="button" variant="secondary" onClick={previewPdf}>
                <FileText className="h-4 w-4" /> Preview PDF
              </Button>
            </div>
            <ToggleSwitch
              label="Send Images in Mail ?"
              checked={form.sendImages}
              onChange={(sendImages) => setForm({ ...form, sendImages })}
            />
            <MailToggleButton checked={form.sendMail} onChange={(sendMail) => setForm({ ...form, sendMail })} />
          </div>
        </CardContent>
      </Card>
      {previewModal}
    </div>
  );
}

function PreviewHtmlDialog({
  preview,
  downloadUrl,
  onOpenChange
}: {
  preview: { title: string; html: string } | null;
  downloadUrl?: string;
  onOpenChange: (open: boolean) => void;
}) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">("desktop");

  const downloadPreview = () => {
    if (downloadUrl) {
      const link = window.document.createElement("a");
      link.href = downloadUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      window.document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("PDF download started");
      return;
    }

    const frameWindow = frameRef.current?.contentWindow;
    if (!frameWindow) {
      toast.error("Preview is still loading");
      return;
    }
    frameWindow.focus();
    frameWindow.print();
    toast.info("Choose Save as PDF in the print window");
  };

  return (
    <Dialog
      open={Boolean(preview)}
      onOpenChange={(open) => {
        if (!open) setPreviewMode("desktop");
        onOpenChange(open);
      }}
    >
      <DialogContent className="flex h-[100dvh] w-screen !max-w-none flex-col gap-0 overflow-hidden border-0 bg-card p-0 shadow-2xl sm:h-[calc(100dvh-2rem)] sm:w-[calc(100vw-2rem)] sm:rounded-2xl sm:border sm:border-border/70">
        <div className="flex shrink-0 flex-col gap-3 border-b border-border/70 bg-card/95 px-4 py-3 pr-14 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4 sm:pr-14">
          <DialogHeader className="min-w-0 space-y-0 text-left">
            <DialogTitle className="flex min-w-0 items-center gap-2 text-base sm:text-lg">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FileText className="h-4 w-4" />
              </span>
              <span className="truncate">{preview?.title ?? "Document Preview"}</span>
            </DialogTitle>
            <DialogDescription className="pl-11 text-xs sm:text-sm">Review the current form before saving or sending.</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex sm:shrink-0 sm:items-center">
            <div className="grid grid-cols-2 rounded-lg border border-border/70 bg-secondary/60 p-1">
              <button
                type="button"
                className={`flex h-9 items-center justify-center gap-2 rounded-md px-3 text-xs font-semibold transition sm:text-sm ${previewMode === "desktop" ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                onClick={() => setPreviewMode("desktop")}
                aria-pressed={previewMode === "desktop"}
                aria-label="Desktop preview"
              >
                <Monitor className="h-4 w-4" /> Desktop
              </button>
              <button
                type="button"
                className={`flex h-9 items-center justify-center gap-2 rounded-md px-3 text-xs font-semibold transition sm:text-sm ${previewMode === "mobile" ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
                onClick={() => setPreviewMode("mobile")}
                aria-pressed={previewMode === "mobile"}
                aria-label="Mobile preview"
              >
                <Smartphone className="h-4 w-4" /> Mobile
              </button>
            </div>
            <Button type="button" className="h-11 rounded-lg px-3 text-xs sm:h-10 sm:px-4 sm:text-sm" onClick={downloadPreview} aria-label={downloadUrl ? "Download PDF" : "Save as PDF"}>
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">{downloadUrl ? "Download PDF" : "Save as PDF"}</span>
              <span className="sm:hidden">PDF</span>
            </Button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-auto bg-slate-200/70 p-2 dark:bg-slate-900/75 sm:p-5">
          <div data-preview-viewport={previewMode} className={`mx-auto h-full min-h-[420px] overflow-hidden rounded-2xl border border-border/70 bg-white shadow-[0_20px_50px_rgba(15,23,42,0.16)] transition-[width] duration-200 sm:min-h-[640px] ${previewMode === "mobile" ? "w-full max-w-[390px]" : "w-full max-w-[920px]"}`}>
            {preview ? (
              <iframe
                ref={frameRef}
                title={preview.title}
                srcDoc={preview.html}
                className="h-[calc(100dvh-10rem)] min-h-[420px] w-full bg-white sm:h-full sm:min-h-[640px]"
              />
            ) : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function SortableInvoiceItemRow({
  id,
  item,
  index,
  onUpdate,
  onRemove
}: {
  id: string;
  item: LineItem;
  index: number;
  onUpdate: (index: number, patch: Partial<LineItem>) => void;
  onRemove: (index: number) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`grid min-w-0 grid-cols-[28px_minmax(0,1fr)_40px] gap-2 border-t border-border/60 bg-card px-3 py-2 sm:grid-cols-[26px_minmax(0,1fr)_128px_128px_40px] sm:items-center ${isDragging ? "relative z-20 rounded-xl border border-primary/30 opacity-90 shadow-lg" : ""}`}
    >
      <button
        type="button"
        className="flex h-9 w-7 touch-none cursor-grab items-center justify-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground active:cursor-grabbing"
        aria-label={`Reorder ${item.title || `item ${index + 1}`}`}
        title="Drag to reorder"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <Input className={`h-10 min-w-0 sm:h-9 ${invoiceInputClass}`} value={item.title} onChange={(event) => onUpdate(index, { title: event.target.value })} placeholder="Item description" />
      <label className="col-start-2 grid gap-1 sm:col-start-auto sm:block">
        <span className="text-[11px] font-medium text-muted-foreground sm:hidden">Price</span>
        <Input className={`h-10 text-right sm:h-9 ${invoiceInputClass}`} type="number" value={String(item.unitPrice)} onChange={(event) => onUpdate(index, { unitPrice: Number(event.target.value) })} />
      </label>
      <div className="col-start-2 flex items-center justify-between rounded-lg bg-secondary/50 px-3 py-2 text-sm font-medium sm:col-start-auto sm:block sm:bg-transparent sm:px-0 sm:py-0 sm:pr-2 sm:text-right">
        <span className="text-xs text-muted-foreground sm:hidden">Amount</span>
        {lineItemTotal(item).toFixed(2)}
      </div>
      <Button type="button" size="icon" variant="ghost" className="col-start-3 row-start-1 h-9 w-9 rounded-lg text-primary hover:bg-primary/10 sm:col-start-auto sm:row-start-auto" onClick={() => onRemove(index)} title="Remove item">
        <Trash2 className="h-4 w-4" />
      </Button>
    </div>
  );
}

function InvoiceClientPicker({
  clients,
  value,
  onType,
  onSelect
}: {
  clients: Client[];
  value: string;
  onType: (value: string) => void;
  onSelect: (client: Client) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const normalizedValue = value.trim().toLowerCase();
  const filteredClients = clients
    .filter((client) => {
      if (!normalizedValue) return true;
      const haystack = [client.firstName, client.lastName, client.email, client.phone, client.company].filter(Boolean).join(" ").toLowerCase();
      return haystack.includes(normalizedValue);
    })
    .slice(0, 8);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex h-11 items-center overflow-hidden rounded-lg border border-[#cbd5e1] bg-white text-[#111827] shadow-none transition focus-within:ring-2 focus-within:ring-primary/20 dark:border-border/70 dark:bg-background dark:text-foreground sm:h-10">
        <div className="flex h-full w-10 shrink-0 items-center justify-center border-r border-[#cbd5e1] text-slate-500 dark:border-border/70 dark:text-muted-foreground">
          <User className="h-4 w-4" />
        </div>
        <Input
          className="h-full min-w-0 rounded-none border-0 bg-transparent px-3 py-0 text-base text-inherit shadow-none placeholder:text-[#94a3b8] focus:ring-0 dark:placeholder:text-muted-foreground sm:text-sm"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            onType(event.target.value);
            setOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
            if (event.key === "Enter" && filteredClients[0]) {
              event.preventDefault();
              onSelect(filteredClients[0]);
              setOpen(false);
            }
          }}
          placeholder="Select or type client"
        />
        <button type="button" className="flex h-full w-9 shrink-0 items-center justify-center text-muted-foreground" onClick={() => setOpen((current) => !current)}>
          <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open ? (
        <div className="absolute left-0 right-0 top-[calc(100%+0.35rem)] z-[1000] max-h-72 overflow-auto rounded-xl border border-border bg-card p-1 text-card-foreground shadow-xl">
          {filteredClients.length ? (
            filteredClients.map((client) => (
              <button
                key={client.id}
                type="button"
                className="block w-full rounded-lg px-3 py-2 text-left hover:bg-secondary"
                onClick={() => {
                  onSelect(client);
                  setOpen(false);
                }}
              >
                <span className="block truncate text-sm font-semibold text-card-foreground">{clientDisplayName(client.firstName, client.lastName ?? "")}</span>
                <span className="block truncate text-xs text-muted-foreground">{[client.email, client.phone].filter(Boolean).join(" | ") || "No contact details"}</span>
              </button>
            ))
          ) : (
            <div className="px-3 py-2 text-sm text-muted-foreground">No clients found</div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function IncludeMultiSelect({
  value,
  onChange
}: {
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const selectedLabels = includeChoices.filter((choice) => value.includes(choice.value)).map((choice) => choice.label);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!wrapperRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  const toggleOption = (option: string) => {
    if (value.includes(option)) {
      onChange(value.filter((item) => item !== option));
      return;
    }
    onChange([...value, option]);
  };

  return (
    <div ref={wrapperRef} className="relative z-50 space-y-2">
      <span className={fieldLabelClass}>Include</span>
      <button
        type="button"
        className="flex h-10 w-full items-center justify-between gap-3 rounded-md border bg-background px-3 text-left text-sm"
        onClick={() => setOpen((current) => !current)}
      >
        <span className={`min-w-0 flex-1 truncate ${selectedLabels.length ? "" : "text-muted-foreground"}`}>
          {selectedLabels.length ? selectedLabels.join(", ") : "Select include"}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div className="absolute left-0 right-0 top-[calc(100%+0.25rem)] z-[1000] rounded-md border bg-popover p-1 shadow-xl">
          {includeChoices.map((choice) => {
            const checked = value.includes(choice.value);
            return (
              <button
                key={choice.value}
                type="button"
                className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-secondary"
                onClick={() => toggleOption(choice.value)}
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded border ${
                    checked ? "border-primary bg-primary text-primary-foreground" : "border-input"
                  }`}
                >
                  {checked ? <Check className="h-3 w-3" /> : null}
                </span>
                {choice.label}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function IncludePriceSection({
  title,
  price,
  onPriceChange
}: {
  title: string;
  price: string;
  onPriceChange: (value: string) => void;
}) {
  return (
    <IconField icon={PoundSterling} label={`${title} Price (GBP)`} type="number" value={price} onChange={onPriceChange} />
  );
}

function MailToggleButton({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      className="inline-flex items-center gap-3 rounded-xl border border-border/70 bg-background px-3 py-2 text-sm font-medium text-foreground transition hover:bg-secondary"
      aria-pressed={checked}
      onClick={() => onChange(!checked)}
    >
      <Mail className={`h-4 w-4 ${checked ? "text-primary" : "text-muted-foreground"}`} />
      <span>Send Mail</span>
      <span className={`flex h-5 w-10 items-center rounded-full border transition ${checked ? "border-primary bg-primary" : "border-input bg-secondary"}`}>
        <span className={`h-4 w-4 rounded-full bg-white transition ${checked ? "translate-x-5" : "translate-x-0.5"}`} />
      </span>
      <span className={checked ? "text-primary" : "text-muted-foreground"}>{checked ? "On" : "Off"}</span>
    </button>
  );
}

function IconField({
  icon: Icon,
  label,
  value,
  onChange,
  type = "text",
  inputClassName,
  iconClassName
}: {
  icon: typeof User;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  inputClassName?: string;
  iconClassName?: string;
}) {
  return (
    <label className="space-y-2">
      <span className={fieldLabelClass}>{label}</span>
      <div className="flex">
        <div className={`flex h-11 w-10 items-center justify-center rounded-l-md border border-r-0 text-muted-foreground sm:h-10 ${iconClassName ?? ""}`}>
          <Icon className="h-4 w-4" />
        </div>
        <Input className={`rounded-l-none ${inputClassName ?? ""}`} type={type} value={value} onChange={(event) => onChange(event.target.value)} />
      </div>
    </label>
  );
}

function ToggleSwitch({
  label,
  checked,
  onChange
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-3 text-sm font-medium text-muted-foreground">
      <button
        type="button"
        aria-pressed={checked}
        onClick={() => onChange(!checked)}
        className={`flex h-5 w-10 items-center rounded-full border transition ${checked ? "border-primary bg-primary" : "border-input bg-secondary"}`}
      >
        <span className={`h-4 w-4 rounded-full bg-white transition ${checked ? "translate-x-5" : "translate-x-0.5"}`} />
      </button>
      {label}
    </label>
  );
}

function RichTextarea({
  value,
  onChange,
  minHeight,
  ariaLabel
}: {
  value: string;
  onChange: (value: string) => void;
  minHeight: string;
  ariaLabel?: string;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  const selectionRef = useRef<Range | null>(null);
  const lastEmittedValueRef = useRef(value);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [blockStyle, setBlockStyle] = useState("p");

  useEffect(() => {
    const editor = editorRef.current;
    const nextValue = String(value ?? "");
    if (!editor || editor.innerHTML === nextValue) return;
    editor.innerHTML = nextValue;
    lastEmittedValueRef.current = nextValue;
  }, [value]);

  const emitValue = () => {
    const nextValue = editorRef.current?.innerHTML ?? "";
    if (nextValue === lastEmittedValueRef.current) return;
    lastEmittedValueRef.current = nextValue;
    onChange(nextValue);
  };
  const runCommand = (command: string, commandValue?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, commandValue);
    emitValue();
  };
  const preserveSelection = () => {
    const selection = window.getSelection();
    selectionRef.current = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
  };
  const restoreSelection = () => {
    const selection = window.getSelection();
    if (!selectionRef.current || !selection) return;
    selection.removeAllRanges();
    selection.addRange(selectionRef.current);
  };
  const applyBlockStyle = (nextStyle: string) => {
    restoreSelection();
    runCommand("formatBlock", nextStyle);
    setBlockStyle(nextStyle);
  };
  const applyLink = () => {
    const href = linkUrl.trim();
    if (!href) return;
    restoreSelection();
    runCommand("createLink", /^https?:\/\//i.test(href) || href.startsWith("mailto:") ? href : `https://${href}`);
    setLinkOpen(false);
    setLinkUrl("");
  };
  const toolButtonClass = "flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground sm:h-8 sm:w-8";

  return (
    <div className="overflow-hidden rounded-lg border border-[#cbd5e1] bg-white text-[#111827] shadow-none transition focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/20 dark:border-border/70 dark:bg-background dark:text-foreground">
      <div className="flex min-h-11 flex-wrap items-center gap-0.5 border-b border-border/60 bg-secondary/35 px-2 py-1.5">
        <button type="button" className={toolButtonClass} title="Undo" aria-label="Undo" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("undo")}><Undo2 className="h-4 w-4" /></button>
        <button type="button" className={toolButtonClass} title="Redo" aria-label="Redo" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("redo")}><Redo2 className="h-4 w-4" /></button>
        <span className="mx-1 h-5 w-px bg-border" />
        <select
          aria-label="Text style"
          className="mr-1 h-8 rounded-lg border border-border bg-card px-2 text-xs font-medium text-foreground shadow-none outline-none focus:ring-2 focus:ring-primary/20"
          value={blockStyle}
          onMouseDown={preserveSelection}
          onChange={(event) => applyBlockStyle(event.target.value)}
        >
          <option value="p">Paragraph</option>
          <option value="h1">Heading 1</option>
          <option value="h2">Heading 2</option>
          <option value="h3">Heading 3</option>
          <option value="h4">Heading 4</option>
        </select>
        <button type="button" className={toolButtonClass} title="Bold" aria-label="Bold" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("bold")}><Bold className="h-4 w-4" /></button>
        <button type="button" className={toolButtonClass} title="Italic" aria-label="Italic" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("italic")}><Italic className="h-4 w-4" /></button>
        <button type="button" className={toolButtonClass} title="Underline" aria-label="Underline" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("underline")}><Underline className="h-4 w-4" /></button>
        <button type="button" className={toolButtonClass} title="Bullet list" aria-label="Bullet list" onMouseDown={(event) => event.preventDefault()} onClick={() => runCommand("insertUnorderedList")}><List className="h-4 w-4" /></button>
        <button
          type="button"
          className={toolButtonClass}
          title="Insert link"
          aria-label="Insert link"
          onMouseDown={(event) => {
            event.preventDefault();
            preserveSelection();
          }}
          onClick={() => setLinkOpen((current) => !current)}
        >
          <Link2 className="h-4 w-4" />
        </button>
      </div>
      {linkOpen ? (
        <div className="flex items-center gap-2 border-b border-border/60 bg-background p-2">
          <Input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} onKeyDown={(event) => event.key === "Enter" && applyLink()} className="h-8 rounded-lg border-border bg-card text-xs shadow-none" placeholder="https://example.com" autoFocus />
          <Button type="button" size="sm" className="h-8 rounded-lg px-3" onClick={applyLink}>Apply</Button>
        </div>
      ) : null}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        className={`${minHeight} max-h-[420px] overflow-y-auto bg-white px-3 py-3 text-base leading-6 text-[#111827] outline-none empty:before:pointer-events-none empty:before:text-[#94a3b8] empty:before:content-['Start_writing...'] [&_h1]:my-2 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:leading-tight [&_h2]:my-2 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:leading-tight [&_h3]:my-1.5 [&_h3]:text-lg [&_h3]:font-semibold [&_h4]:my-1.5 [&_h4]:text-base [&_h4]:font-semibold dark:bg-background dark:text-foreground dark:empty:before:text-muted-foreground sm:text-sm`}
        onInput={emitValue}
      />
    </div>
  );
}

function SnippetSelect({ targetLabel, onInsert }: { targetLabel: string; onInsert: (text: string) => void }) {
  const snippets = readMailSnippets();
  const [selectedSnippetId, setSelectedSnippetId] = useState("");
  return (
    <label className="block min-w-0 space-y-1.5">
      <span className="text-xs font-semibold text-muted-foreground">Insert snippet into {targetLabel}</span>
      <select
        aria-label={`Insert snippet into ${targetLabel}`}
        className="h-10 w-full rounded-xl border border-border/70 bg-background px-3 text-sm font-medium text-foreground outline-none transition focus:ring-2 focus:ring-primary/20"
        value={selectedSnippetId}
        onChange={(event) => {
          const nextSnippetId = event.target.value;
          setSelectedSnippetId(nextSnippetId);
          const snippet = snippets.find((item) => item.id === nextSnippetId);
          if (snippet) {
            onInsert(snippet.text);
            toast.success(`Snippet inserted into ${targetLabel}`);
          }
          setSelectedSnippetId("");
        }}
      >
        <option value="">Choose a snippet for {targetLabel}</option>
        {snippets.map((snippet) => <option key={snippet.id} value={snippet.id}>{snippet.title}</option>)}
      </select>
    </label>
  );
}

function OccupierFieldsCard({
  hasOccupier,
  onToggle,
  firstName,
  onChangeFirstName,
  lastName,
  onChangeLastName,
  phone,
  onChangePhone,
  postalCode,
  onChangePostalCode,
  addressLine,
  onChangeAddress,
  extraAddress,
  onChangeExtraAddress
}: {
  hasOccupier: boolean;
  onToggle: (checked: boolean) => void;
  firstName: string;
  onChangeFirstName: (val: string) => void;
  lastName: string;
  onChangeLastName: (val: string) => void;
  phone: string;
  onChangePhone: (val: string) => void;
  postalCode: string;
  onChangePostalCode: (val: string) => void;
  addressLine: string;
  onChangeAddress: (val: string) => void;
  extraAddress: string;
  onChangeExtraAddress: (val: string) => void;
}) {
  return (
    <div className="rounded-2xl border border-border/70 bg-gradient-to-r from-secondary/40 to-background/50 p-4 transition-all duration-200">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
            <Home className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">Different Site / Occupier Details</span>
              <span className="rounded-full border border-primary/20 bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">Optional</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Enable if client owns multiple properties or work is at a tenant / occupier location.
            </p>
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={hasOccupier}
          onClick={() => onToggle(!hasOccupier)}
          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
            hasOccupier ? "bg-[#ef1228]" : "bg-slate-300 dark:bg-slate-700"
          }`}
        >
          <span
            aria-hidden="true"
            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-md ring-0 transition duration-200 ease-in-out ${
              hasOccupier ? "translate-x-5" : "translate-x-0"
            }`}
          />
        </button>
      </div>

      {hasOccupier ? (
        <div className="mt-4 space-y-4 border-t border-border/60 pt-4 animate-in fade-in-50 duration-200">
          <div className="grid gap-x-5 gap-y-4 md:grid-cols-2 lg:grid-cols-3">
            <IconField
              icon={User}
              label="Occupier First Name"
              value={firstName}
              onChange={onChangeFirstName}
              inputClassName={invoiceInputClass}
              iconClassName="border-border/70 bg-background text-muted-foreground"
            />
            <IconField
              icon={User}
              label="Occupier Last Name (Optional)"
              value={lastName}
              onChange={onChangeLastName}
              inputClassName={invoiceInputClass}
              iconClassName="border-border/70 bg-background text-muted-foreground"
            />
            <IconField
              icon={Phone}
              label="Occupier Phone / UK Format (Optional)"
              value={phone}
              onChange={onChangePhone}
              inputClassName={invoiceInputClass}
              iconClassName="border-border/70 bg-background text-muted-foreground"
            />
          </div>

          <AddressSelector
            postcode={postalCode}
            onPostcodeChange={onChangePostalCode}
            address={addressLine}
            onAddressChange={onChangeAddress}
            address2={extraAddress}
            onAddress2Change={onChangeExtraAddress}
            labelPrefix="Site"
            inputClassName={invoiceInputClass}
            fieldLabelClass={fieldLabelClass}
          />
        </div>
      ) : null}
    </div>
  );
}
