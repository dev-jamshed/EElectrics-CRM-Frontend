import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, CalendarDays, CheckCircle2, FileText, Loader2, Mail, MapPin, Moon, Phone, RefreshCw, Sun, UserRound } from "lucide-react";
import { useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useDocumentTitle } from "@/lib/page-title";
import { plainTextFromHtml } from "@/lib/utils";

const logoUrl = "https://res.cloudinary.com/djneoqoqk/image/upload/v1734727264/email_logo_aqoox6.png";

type Theme = "light" | "dark" | "system";

type PublicBooking = {
  id: string;
  documentNo: string;
  status: string;
  bookingDate?: string | null;
  bookingConfirmed?: boolean;
  confirmedAt?: string | null;
  jobTitle?: string | null;
  addressLine?: string | null;
  extraAddress?: string | null;
  client?: {
    firstName?: string | null;
    lastName?: string | null;
  } | null;
};

export function BookingConfirmationPage() {
  const { token } = useParams();
  const triggeredTokenRef = useRef<string | null>(null);
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("theme") as Theme) || "system");
  const [isDarkRendered, setIsDarkRendered] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const saved = (localStorage.getItem("theme") as Theme) || "system";
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    return saved === "dark" || (saved === "system" && systemDark);
  });

  const confirmMutation = useMutation({
    mutationFn: async (bookingToken: string) =>
      (await api.post<PublicBooking>(`/public/bookings/${bookingToken}/confirm`, {})).data
  });

  useEffect(() => {
    const applyTheme = (mode: Theme) => {
      const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const isDark = mode === "dark" || (mode === "system" && systemDark);
      document.documentElement.classList.toggle("dark", isDark);
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) {
        meta.setAttribute("content", mode === "light" || mode === "dark" ? mode : "light dark");
      }
      setIsDarkRendered(isDark);
      localStorage.setItem("theme", mode);
    };

    applyTheme(theme);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = () => {
      if (theme === "system") applyTheme("system");
    };
    media.addEventListener("change", handleMediaChange);
    return () => media.removeEventListener("change", handleMediaChange);
  }, [theme]);

  useEffect(() => {
    if (!token || triggeredTokenRef.current === token) return;
    triggeredTokenRef.current = token;
    confirmMutation.mutate(token);
  }, [token]);

  const toggleTheme = () => {
    setTheme((current) => {
      const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const currentlyDark = current === "dark" || (current === "system" && systemDark);
      const target = currentlyDark ? "light" : "dark";
      return (target === "dark") === systemDark ? "system" : target;
    });
  };

  const booking = confirmMutation.data;
  useDocumentTitle(booking?.documentNo ? `${booking.documentNo} · Booking Confirmation` : "Booking Confirmation");
  const clientName = [booking?.client?.firstName, booking?.client?.lastName].filter(Boolean).join(" ").trim();
  const jobSummary = booking?.jobTitle ? plainTextFromHtml(booking.jobTitle) : "";
  const fullAddress = [booking?.addressLine, booking?.extraAddress].filter(Boolean).join(", ");
  const isPending = confirmMutation.isPending || (Boolean(token) && confirmMutation.isIdle);
  const isError = !token || confirmMutation.isError;

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background text-foreground selection:bg-primary/20">
      {/* Studio atmospheric background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_12%,hsl(var(--primary)/0.08),transparent_44%),radial-gradient(circle_at_15%_86%,rgba(16,185,129,0.08),transparent_46%),linear-gradient(180deg,hsl(var(--background))_0%,hsl(var(--secondary)/0.45)_100%)] dark:bg-[radial-gradient(circle_at_85%_12%,hsl(var(--primary)/0.14),transparent_46%),radial-gradient(circle_at_15%_86%,rgba(16,185,129,0.1),transparent_48%),linear-gradient(180deg,hsl(var(--background))_0%,rgba(15,23,42,0.94)_100%)]"
      />
      <div aria-hidden="true" className="auth-grid-surface pointer-events-none absolute inset-0" />

      {/* Minimal top header */}
      <header className="relative z-10 mx-auto flex w-full max-w-[960px] items-center justify-between px-5 pt-4 sm:px-8 sm:pt-6">
        <div className="flex h-12 items-center overflow-hidden rounded-2xl border border-border/70 bg-white px-4 py-1.5 shadow-apple ring-1 ring-black/[0.03] dark:border-white/15">
          <img src={logoUrl} alt="E Electrics Ltd" className="h-full w-[155px] scale-[1.15] object-contain sm:w-[175px]" />
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={toggleTheme}
          aria-label={isDarkRendered ? "Switch to light theme" : "Switch to dark theme"}
          title={isDarkRendered ? "Switch to light theme" : "Switch to dark theme"}
          className="h-10 w-10 rounded-full border-border/70 bg-card/80 shadow-sm backdrop-blur-md hover:bg-secondary"
        >
          {isDarkRendered ? <Sun className="h-4 w-4 text-muted-foreground" /> : <Moon className="h-4 w-4 text-muted-foreground" />}
        </Button>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-[600px] flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <section
          aria-live="polite"
          className="booking-card-enter w-full rounded-3xl border border-border/70 bg-card/85 p-6 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.12),0_4px_16px_-4px_rgba(15,23,42,0.04)] backdrop-blur-2xl ring-1 ring-white/80 dark:border-border/80 dark:bg-card/85 dark:shadow-[0_28px_72px_-16px_rgba(0,0,0,0.65)] dark:ring-white/10 sm:p-9"
        >
          {isPending ? (
            <div className="py-10 text-center">
              <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
                <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
              </div>
              <h1 className="mt-6 text-2xl font-semibold tracking-tight text-foreground sm:text-[26px]">
                Confirming your booking
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Please wait a moment while we update your appointment details.
              </p>
            </div>
          ) : isError ? (
            <div className="py-4 text-center">
              <div className="booking-icon-pop mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <AlertTriangle className="h-7 w-7" aria-hidden="true" />
              </div>
              <div className="booking-stagger-1 mt-5 inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-300">
                Verification issue
              </div>
              <h1 className="booking-stagger-1 mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-[30px]">
                Booking link invalid
              </h1>
              <p className="booking-stagger-2 mx-auto mt-2.5 max-w-md text-sm leading-6 text-muted-foreground">
                This confirmation link could not be matched or may have expired. Please contact E Electrics Ltd and we will verify your appointment right away.
              </p>

              <div className="booking-stagger-3 mt-7 flex flex-wrap items-center justify-center gap-3">
                {token ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-10 rounded-xl border-border/70 bg-background px-4"
                    onClick={() => confirmMutation.mutate(token)}
                  >
                    <RefreshCw className="h-4 w-4" />
                    Try again
                  </Button>
                ) : null}
                <Button asChild className="h-10 rounded-xl px-5 shadow-sm">
                  <a href="tel:08009991452">
                    <Phone className="h-4 w-4" />
                    Call 0800 999 1452
                  </a>
                </Button>
              </div>
            </div>
          ) : (
            <div>
              {/* Animated checkmark centerpiece */}
              <div className="text-center">
                <div className="relative mx-auto flex h-20 w-20 items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="booking-halo-pulse absolute inset-0 rounded-full bg-emerald-500/20"
                  />
                  <div className="relative flex h-20 w-20 items-center justify-center rounded-full border border-emerald-500/25 bg-emerald-500/10 text-emerald-600 shadow-sm dark:text-emerald-400">
                    <svg className="h-11 w-11" viewBox="0 0 52 52" fill="none" aria-hidden="true">
                      <circle
                        cx="26"
                        cy="26"
                        r="23"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        className="booking-check-circle opacity-35"
                      />
                      <path
                        d="M16 26.5L22.8 33.2L36.5 19.5"
                        stroke="currentColor"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="booking-check-mark"
                      />
                    </svg>
                  </div>
                </div>

                <div className="booking-stagger-1 mt-5 inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                  Confirmed
                  {booking?.documentNo ? <span className="text-emerald-600/80 dark:text-emerald-300/80">· {booking.documentNo}</span> : null}
                </div>

                <h1 className="booking-stagger-1 mt-3 text-2xl font-semibold tracking-tight text-foreground sm:text-[32px]">
                  {clientName ? `Thank you, ${clientName.split(" ")[0]}.` : "Booking confirmed"}
                </h1>
                <p className="booking-stagger-2 mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
                  Your electrical appointment with E Electrics Ltd has been confirmed. Our team looks forward to attending as scheduled.
                </p>
              </div>

              {/* Structured appointment details */}
              {booking ? (
                <div className="booking-stagger-3 mt-7 overflow-hidden rounded-2xl border border-border/60 bg-background/70">
                  <div className="flex items-center justify-between border-b border-border/60 bg-secondary/40 px-4 py-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Appointment Summary
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Confirmed
                    </span>
                  </div>
                  <div className="divide-y divide-border/50 px-4">
                    {booking.documentNo ? (
                      <DetailRow icon={FileText} label="Reference" value={booking.documentNo} />
                    ) : null}
                    {clientName ? (
                      <DetailRow icon={UserRound} label="Customer" value={clientName} />
                    ) : null}
                    {booking.bookingDate ? (
                      <DetailRow icon={CalendarDays} label="Booking Date" value={formatBookingDate(booking.bookingDate)} />
                    ) : null}
                    {jobSummary ? (
                      <DetailRow icon={FileText} label="Work Details" value={jobSummary} />
                    ) : null}
                    {fullAddress ? (
                      <DetailRow icon={MapPin} label="Property Address" value={fullAddress} />
                    ) : null}
                    {booking.confirmedAt ? (
                      <DetailRow icon={CheckCircle2} label="Confirmed At" value={formatDateTime(booking.confirmedAt)} />
                    ) : null}
                  </div>
                </div>
              ) : null}

              <div className="booking-stagger-3 mt-7 border-t border-border/60 pt-5 text-center">
                <p className="text-xs text-muted-foreground">Need to update your schedule or share access notes?</p>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2.5">
                  <Button asChild variant="outline" size="sm" className="rounded-xl border-border/70 bg-background">
                    <a href="tel:08009991452">
                      <Phone className="h-3.5 w-3.5 text-primary" />
                      0800 999 1452
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="rounded-xl border-border/70 bg-background">
                    <a href="mailto:info@eelectrics.co.uk">
                      <Mail className="h-3.5 w-3.5 text-primary" />
                      info@eelectrics.co.uk
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </section>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-[960px] items-center justify-between px-5 pb-6 pt-2 text-xs text-muted-foreground/80 sm:px-8">
        <span>E Electrics Ltd</span>
        <span>Electrical Services</span>
      </footer>
    </div>
  );
}

function DetailRow({ icon: Icon, label, value }: { icon: typeof FileText; label: string; value: string }) {
  return (
    <div className="flex items-start gap-3 py-3 text-left">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-muted-foreground">
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className="mt-0.5 break-words text-sm font-medium text-foreground">{value}</div>
      </div>
    </div>
  );
}

function formatBookingDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}
