import { FormEvent, useEffect, useId, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertCircle,
  CalendarCheck2,
  Eye,
  EyeOff,
  FileText,
  Inbox,
  LockKeyhole,
  LogIn,
  Mail,
  MapPin,
  Moon,
  ShieldCheck,
  Sun
} from "lucide-react";
import { crmApi } from "@/lib/api";
import { useDocumentTitle } from "@/lib/page-title";
import { useAuth } from "./auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const logoUrl = "https://res.cloudinary.com/djneoqoqk/image/upload/v1734727264/email_logo_aqoox6.png";
const rememberedEmailKey = "modern-crm-remembered-email";

type Theme = "light" | "dark" | "system";

const capabilities = [
  {
    icon: CalendarCheck2,
    title: "Bookings & Dispatch",
    description: "Scheduling with instant confirmation links",
    tone: "bg-blue-500/10 text-blue-600 ring-blue-500/15 dark:text-blue-400"
  },
  {
    icon: FileText,
    title: "Quotes & Invoices",
    description: "Branded PDFs and partial or full Stripe links",
    tone: "bg-amber-500/10 text-amber-600 ring-amber-500/15 dark:text-amber-400"
  },
  {
    icon: Inbox,
    title: "Connected Mailbox",
    description: "Synced client threads attached to records",
    tone: "bg-emerald-500/10 text-emerald-600 ring-emerald-500/15 dark:text-emerald-400"
  },
  {
    icon: MapPin,
    title: "UK Address Finder",
    description: "Postcode lookup for client and site properties",
    tone: "bg-primary/10 text-primary ring-primary/15"
  }
] as const;

export function LoginPage() {
  const navigate = useNavigate();
  const { login, isAuthenticated } = useAuth();
  const rememberedEmail = localStorage.getItem(rememberedEmailKey) ?? "";
  useDocumentTitle("Sign In");

  const [email, setEmail] = useState(rememberedEmail);
  const [password, setPassword] = useState("");
  const [rememberEmail, setRememberEmail] = useState(Boolean(rememberedEmail));
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem("theme") as Theme) || "system");
  const [isDarkRendered, setIsDarkRendered] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    const saved = (localStorage.getItem("theme") as Theme) || "system";
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    return saved === "dark" || (saved === "system" && systemDark);
  });

  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const headingId = useId();
  const emailId = useId();
  const emailErrorId = useId();
  const passwordId = useId();
  const passwordErrorId = useId();
  const rememberId = useId();
  const formErrorId = useId();

  useEffect(() => {
    const applyTheme = (mode: Theme) => {
      const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const isDark = mode === "dark" || (mode === "system" && systemDark);
      document.documentElement.classList.toggle("dark", isDark);
      setIsDarkRendered(isDark);
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) {
        meta.setAttribute("content", mode === "light" || mode === "dark" ? mode : "light dark");
      }
      localStorage.setItem("theme", mode);
    };

    applyTheme(theme);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const handleMediaChange = () => {
      if (theme === "system") applyTheme("system");
    };
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === "theme") {
        setTheme((event.newValue as Theme) || "system");
      }
    };

    media.addEventListener("change", handleMediaChange);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      media.removeEventListener("change", handleMediaChange);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [theme]);

  if (isAuthenticated) return <Navigate to="/" replace />;

  const toggleTheme = () => {
    setTheme((current) => {
      const systemDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const currentlyDark = current === "dark" || (current === "system" && systemDark);
      const target = currentlyDark ? "light" : "dark";
      const matchesSystem = (target === "dark") === systemDark;
      return matchesSystem ? "system" : target;
    });
  };

  const validateEmailValue = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return "Enter your email address.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return "Enter a valid email address.";
    return "";
  };

  const validatePasswordValue = (value: string) => {
    if (!value) return "Enter your password.";
    return "";
  };

  const completeLogin = (token: string, user: { name: string; email: string; role: string }) => {
    if (rememberEmail) localStorage.setItem(rememberedEmailKey, user.email);
    else localStorage.removeItem(rememberedEmailKey);
    login(token, user);
    toast.success(`Welcome back, ${user.name.split(" ")[0]}`);
    navigate("/", { replace: true });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (loading) return;

    const nextEmailError = validateEmailValue(email);
    const nextPasswordError = validatePasswordValue(password);
    setEmailTouched(true);
    setPasswordTouched(true);
    setEmailError(nextEmailError);
    setPasswordError(nextPasswordError);

    if (nextEmailError) {
      emailRef.current?.focus();
      return;
    }
    if (nextPasswordError) {
      passwordRef.current?.focus();
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    setError("");
    setLoading(true);
    try {
      const response = await crmApi.login({ email: normalizedEmail, password });
      completeLogin(response.token, response.user);
    } catch {
      try {
        const savedPassword = localStorage.getItem("modern-crm-local-password");
        const savedSettings = JSON.parse(localStorage.getItem("modern-crm-settings-profile-company") || "{}") as {
          profileEmail?: string;
          profileName?: string;
        };
        if (savedPassword && savedSettings.profileEmail?.trim().toLowerCase() === normalizedEmail && savedPassword === password) {
          completeLogin(localStorage.getItem("modern-crm-token") || "modern-crm-local-token", {
            name: savedSettings.profileName || "Admin User",
            email: savedSettings.profileEmail,
            role: "Administrator"
          });
          return;
        }
        const managedUsers = JSON.parse(localStorage.getItem("modern-crm-settings-users") || "[]") as Array<{
          name?: string;
          email?: string;
          password?: string;
        }>;
        const matchedUser = managedUsers.find(
          (item) => item.email?.trim().toLowerCase() === normalizedEmail && item.password === password
        );
        if (matchedUser?.email) {
          completeLogin(localStorage.getItem("modern-crm-token") || "modern-crm-local-token", {
            name: matchedUser.name || "Admin User",
            email: matchedUser.email,
            role: "Administrator"
          });
          return;
        }
      } catch {
        // Continue to the shared invalid-credentials state.
      }
      setError("The email address or password is incorrect.");
      toast.error("Unable to sign in");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background text-foreground selection:bg-primary/20">
      {/* Ambient architectural studio background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_85%_12%,hsl(var(--primary)/0.09),transparent_44%),radial-gradient(circle_at_12%_88%,rgba(59,130,246,0.075),transparent_46%),linear-gradient(180deg,hsl(var(--background))_0%,hsl(var(--secondary)/0.45)_100%)] dark:bg-[radial-gradient(circle_at_85%_12%,hsl(var(--primary)/0.16),transparent_46%),radial-gradient(circle_at_12%_88%,rgba(56,189,248,0.09),transparent_48%),linear-gradient(180deg,hsl(var(--background))_0%,rgba(15,23,42,0.92)_100%)]"
      />
      <div aria-hidden="true" className="auth-grid-surface pointer-events-none absolute inset-0" />

      {/* Minimal top bar */}
      <header className="relative z-10 mx-auto flex w-full max-w-[1160px] items-center justify-between px-5 pt-4 sm:px-8 sm:pt-5">
        <div className="flex h-14 items-center overflow-hidden rounded-2xl border border-border/70 bg-white px-4 py-2 shadow-apple ring-1 ring-black/[0.03] dark:border-white/15">
          <img src={logoUrl} alt="E Electrics Ltd" className="h-full w-[170px] scale-[1.2] object-contain sm:w-[190px]" />
        </div>

        <div className="flex items-center gap-2.5">
          <span className="hidden items-center gap-2 rounded-full border border-border/70 bg-card/80 px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur-md sm:inline-flex">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            Operations CRM
          </span>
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
        </div>
      </header>

      {/* Main centered workspace showcase + sign-in card */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1160px] flex-1 items-center px-5 py-6 sm:px-8 lg:py-6">
        <div className="grid w-full items-center gap-10 lg:grid-cols-[minmax(0,1.06fr)_minmax(400px,450px)] lg:gap-14">
          {/* Editorial overview column (desktop) */}
          <section className="hidden lg:block" aria-label="Workspace overview">
            <div className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card/80 px-3.5 py-1.5 text-xs font-medium text-muted-foreground shadow-sm backdrop-blur-md">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              E Electrics Operations Platform
            </div>

            <h1 className="mt-6 max-w-xl text-4xl font-semibold tracking-tight text-foreground xl:text-[46px] xl:leading-[1.12]">
              Electrical operations,{" "}
              <span className="bg-[linear-gradient(135deg,hsl(var(--primary)),#e11d48)] bg-clip-text text-transparent">
                built for speed.
              </span>
            </h1>

            <p className="mt-4 max-w-lg text-[15px] leading-7 text-muted-foreground">
              Manage client bookings, UK postcode lookups, branded quotations, partial &amp; full Stripe invoices, and synced client email replies from one unified workspace.
            </p>

            <div className="mt-8 grid max-w-xl grid-cols-2 gap-3.5">
              {capabilities.map((item) => (
                <div
                  key={item.title}
                  className="rounded-2xl border border-border/60 bg-card/75 p-4 shadow-apple backdrop-blur-xl transition-all duration-300 hover:-translate-y-0.5 hover:shadow-apple-hover dark:bg-card/65"
                >
                  <div className="flex items-center gap-3">
                    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1", item.tone)}>
                      <item.icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="text-sm font-semibold tracking-tight text-foreground">{item.title}</div>
                  </div>
                  <p className="mt-2.5 text-xs leading-5 text-muted-foreground">{item.description}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Sign-in card */}
          <section className="page-enter mx-auto w-full max-w-[450px] lg:mx-0">
            <div className="relative rounded-3xl border border-border/70 bg-card/85 p-6 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.12),0_4px_16px_-4px_rgba(15,23,42,0.04)] backdrop-blur-2xl ring-1 ring-white/80 dark:border-border/80 dark:bg-card/85 dark:shadow-[0_28px_72px_-16px_rgba(0,0,0,0.65)] dark:ring-white/10 sm:p-8">
              <div className="mb-7">
                <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-primary/15 bg-primary/10 text-primary shadow-sm">
                  <LockKeyhole className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 id={headingId} className="text-2xl font-semibold tracking-tight text-foreground sm:text-[28px]">
                  Welcome back
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">
                  Sign in with your E Electrics staff credentials.
                </p>
              </div>

              <form className="space-y-5" onSubmit={submit} aria-labelledby={headingId} noValidate>
                <div className="space-y-2">
                  <label htmlFor={emailId} className="block text-sm font-medium text-foreground">
                    Email address
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      ref={emailRef}
                      id={emailId}
                      name="email"
                      value={email}
                      onChange={(event) => {
                        const next = event.target.value;
                        setEmail(next);
                        if (error) setError("");
                        if (emailTouched && emailError) {
                          setEmailError(validateEmailValue(next));
                        }
                      }}
                      onBlur={() => {
                        if (!email && !emailTouched) return;
                        setEmailTouched(true);
                        setEmailError(validateEmailValue(email));
                      }}
                      type="email"
                      autoComplete="username"
                      inputMode="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      enterKeyHint="next"
                      required
                      placeholder="name@eelectrics.co.uk"
                      aria-invalid={Boolean(emailError)}
                      aria-describedby={emailError ? emailErrorId : undefined}
                      className={cn(
                        "auth-input h-12 rounded-xl border-border/80 bg-background/75 pl-10 text-base shadow-sm placeholder:text-muted-foreground/60 hover:border-border focus-visible:border-primary focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15 sm:text-[15px]",
                        emailError && "border-red-500/70 focus-visible:border-red-500 focus-visible:ring-red-500/15"
                      )}
                    />
                  </div>
                  {emailError ? (
                    <p id={emailErrorId} className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {emailError}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <label htmlFor={passwordId} className="block text-sm font-medium text-foreground">
                    Password
                  </label>
                  <div className="relative">
                    <LockKeyhole
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      ref={passwordRef}
                      id={passwordId}
                      name="password"
                      value={password}
                      onChange={(event) => {
                        const next = event.target.value;
                        setPassword(next);
                        if (error) setError("");
                        if (passwordTouched && passwordError) {
                          setPasswordError(validatePasswordValue(next));
                        }
                      }}
                      onBlur={() => {
                        if (!password && !passwordTouched) return;
                        setPasswordTouched(true);
                        setPasswordError(validatePasswordValue(password));
                      }}
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      enterKeyHint="done"
                      required
                      placeholder="Enter your password"
                      aria-invalid={Boolean(passwordError)}
                      aria-describedby={passwordError ? passwordErrorId : undefined}
                      className={cn(
                        "auth-input h-12 rounded-xl border-border/80 bg-background/75 pl-10 pr-12 text-base shadow-sm placeholder:text-muted-foreground/60 hover:border-border focus-visible:border-primary focus-visible:bg-card focus-visible:ring-4 focus-visible:ring-primary/15 sm:text-[15px]",
                        passwordError && "border-red-500/70 focus-visible:border-red-500 focus-visible:ring-red-500/15"
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  </div>
                  {passwordError ? (
                    <p id={passwordErrorId} className="flex items-center gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {passwordError}
                    </p>
                  ) : null}
                </div>

                <div className="flex items-center justify-between gap-4 pt-0.5">
                  <div className="inline-flex items-center gap-2.5">
                    <input
                      id={rememberId}
                      type="checkbox"
                      checked={rememberEmail}
                      onChange={(event) => setRememberEmail(event.target.checked)}
                      className="h-4 w-4 cursor-pointer rounded border-border accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    />
                    <label htmlFor={rememberId} className="cursor-pointer select-none text-sm text-muted-foreground">
                      Remember email
                    </label>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Secure access
                  </span>
                </div>

                {error ? (
                  <div
                    id={formErrorId}
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-primary/25 bg-primary/[0.08] px-3.5 py-3 text-sm font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                ) : null}

                <Button
                  type="submit"
                  className="h-12 w-full rounded-xl bg-[linear-gradient(135deg,hsl(var(--primary)),#e11d48)] text-[15px] font-semibold text-primary-foreground shadow-[0_12px_28px_-8px_hsl(var(--primary)/0.45)] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                  loading={loading}
                >
                  {!loading ? <LogIn className="h-4 w-4" aria-hidden="true" /> : null}
                  {loading ? "Signing in..." : "Sign in"}
                </Button>
              </form>

              <div className="mt-7 border-t border-border/60 pt-5 text-center text-xs leading-5 text-muted-foreground">
                Protected workspace for authorised E Electrics staff.
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="relative z-10 mx-auto flex w-full max-w-[1160px] items-center justify-between px-5 pb-6 pt-2 text-xs text-muted-foreground/80 sm:px-8">
        <span>E Electrics Ltd</span>
        <span>Authorised personnel only</span>
      </footer>
    </div>
  );
}
