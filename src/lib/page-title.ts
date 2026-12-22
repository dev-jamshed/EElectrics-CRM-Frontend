import { useEffect } from "react";

export const BRAND_NAME = "E Electrics";

export function formatDocumentTitle(pageTitle?: string) {
  const trimmed = pageTitle?.trim();
  return trimmed ? `${trimmed} | ${BRAND_NAME}` : `${BRAND_NAME} CRM`;
}

export function resolveRouteTitle(pathname: string, search = "") {
  const params = new URLSearchParams(search);
  const type = params.get("type")?.toUpperCase();
  const status = params.get("status")?.toUpperCase();
  const queryTitle = params.get("title")?.trim();

  if (pathname === "/") return "Dashboard";
  if (pathname === "/overview") return "Overview";
  if (pathname === "/clients") return "Clients";
  if (pathname.startsWith("/clients/")) return "Client Details";
  if (pathname === "/mailbox") return "Mailbox";
  if (pathname === "/snippets") return "Snippets";
  if (pathname === "/custom-mails") return "Compose Email";
  if (pathname === "/settings") return "Settings";
  if (pathname === "/login") return "Sign In";
  if (pathname.startsWith("/booking-confirmation/")) return "Booking Confirmation";
  if (pathname.startsWith("/documents/new/")) {
    if (pathname.endsWith("/BOOKING")) return "Create Booking";
    if (pathname.endsWith("/INVOICE")) return "Create Invoice";
    if (pathname.endsWith("/QUOTATION")) return "Create Quotation";
    return "Create Record";
  }
  if (pathname.startsWith("/documents/") && pathname.endsWith("/edit")) {
    return "Edit Record";
  }
  if (pathname === "/documents") {
    if (queryTitle) return queryTitle;
    if (type === "BOOKING") return "Bookings";
    if (type === "INVOICE") return status === "DRAFT" ? "Future Invoices" : "Invoices";
    if (type === "QUOTATION") return status === "DRAFT" ? "Future Quotations" : "Quotations";
    return "Work Records";
  }
  if (pathname.startsWith("/documents/")) return "Record Details";
  return "Dashboard";
}

export function useDocumentTitle(pageTitle?: string) {
  useEffect(() => {
    if (!pageTitle?.trim()) return;
    document.title = formatDocumentTitle(pageTitle);
  }, [pageTitle]);
}
