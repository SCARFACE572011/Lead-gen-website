"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, ArrowRight, Loader2, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { safeAuthRedirect, safeSearchAuthRedirect } from "@/lib/authRedirect";
import { friendlyAuthError } from "../authErrors";
import { AuthFlowLink } from "../AuthFlowLink";
import { track, readGclid } from "@/lib/analytics";
import { useHolidayOffer } from "@/components/HolidayOfferProvider";
import { HOLIDAY_OFFER_PERCENT } from "@/lib/holidayOffer";
import { formatPlanPrice, getPlanPriceCents } from "@/lib/planPricing";

/**
 * Attach the stored Google click id to the freshly created profile row so the
 * Stripe webhook can emit it on the paid invoice later.
 *
 * Feature detecting on purpose: the gclid column arrives with
 * supabase/migrations/20260812_gclid.sql, and a database that has not run it yet
 * must still be able to sign people up. Any failure here is swallowed.
 *
 * Raced against a short timeout so a slow or hanging write can never hold up
 * the redirect to Stripe Checkout.
 */
async function persistGclidToProfile(
  supabase: ReturnType<typeof createClient>,
  userId: string
): Promise<void> {
  const gclid = readGclid();
  if (!gclid) return;

  try {
    await Promise.race([
      supabase.from("users_profile").update({ gclid }).eq("id", userId),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);
  } catch {
    // Column missing, RLS, or offline. Attribution is best effort and must
    // never block account creation.
  }
}

async function subscribeToProductUpdates(): Promise<void> {
  try {
    const response = await fetch("/api/marketing-email-preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscribed: true, source: "signup" }),
      signal: AbortSignal.timeout(2500),
    });
    if (response.ok) return;
  } catch {
    // An optional preference must not prevent the account from being used.
  }
  toast.error("Your account is ready. To get product updates, subscribe in Settings.");
}

interface FormErrors {
  fullName?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

function readPlanIntent(params: URLSearchParams): {
  plan: "pro" | "agency" | null;
  billing: "monthly" | "annual";
} {
  const plan = params.get("plan");
  return {
    plan: plan === "pro" || plan === "agency" ? plan : null,
    billing: params.get("billing") === "annual" ? "annual" : "monthly",
  };
}

function pricingPathForPlan(intent: ReturnType<typeof readPlanIntent>) {
  if (!intent.plan) return null;
  const params = new URLSearchParams({ plan: intent.plan, billing: intent.billing });
  return `/pricing?${params}`;
}

/** Visual order of the form fields, used to focus the first invalid one. */
const FIELD_ORDER: (keyof FormErrors)[] = [
  "fullName",
  "email",
  "password",
  "confirmPassword",
];

function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const checks = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  const strength = checks.filter(Boolean).length;
  const labels = ["Weak", "Fair", "Good", "Strong"];
  const colors = ["bg-red-400", "bg-amber-400", "bg-yellow-400", "bg-emerald-500"];

  return (
    <div className="mt-2">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors ${
              i < strength ? colors[strength - 1] : "bg-sand"
            }`}
          />
        ))}
      </div>
      {/* emerald-700 (#047857): 5.25:1 on paper — emerald-600 failed AA at 3.61:1 */}
      <p className={`mt-1 text-xs font-medium ${strength >= 3 ? "text-emerald-700" : "text-stone"}`}>
        {labels[strength - 1] ?? "Too short"}
      </p>
    </div>
  );
}

export default function SignupPage() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});
  const [error, setError] = useState("");
  const [checkoutError, setCheckoutError] = useState("");
  const [success, setSuccess] = useState(false);
  const [wantsProductUpdates, setWantsProductUpdates] = useState(false);
  const [intent, setIntent] = useState<ReturnType<typeof readPlanIntent> & {
    search: { area: string; category?: string } | null;
  } | null>(null);
  const selectedPlan = intent?.plan ?? null;
  const selectedBilling = intent?.billing ?? "monthly";
  const billingPeriod = selectedBilling === "annual" ? "year" : "month";
  const holidayMode = useHolidayOffer();
  const localCheckoutPreview = holidayMode === "preview" || (process.env.NODE_ENV === "development" && !isSupabaseConfigured());
  const planPriceCents = selectedPlan ? getPlanPriceCents(selectedPlan, selectedBilling) : null;
  const reviewPlanPath = intent ? pricingPathForPlan(intent) : null;
  const supabase = createClient();

  useEffect(() => {
    // Read the signup and search details after hydration to keep this page static.
    const params = new URLSearchParams(window.location.search);
    const intendedSearch = safeSearchAuthRedirect(params.get("redirectTo"));
    const searchParams = intendedSearch ? new URL(intendedSearch, window.location.origin).searchParams : undefined;
    const area = (searchParams?.get("zip") || searchParams?.get("location") || "").trim().slice(0, 160);
    const category = searchParams?.get("category")?.trim().slice(0, 80) || undefined;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIntent({
      ...readPlanIntent(params),
      search: area ? { area, category } : null,
    });
  }, []);

  function validate(): boolean {
    const newErrors: FormErrors = {};
    if (!fullName.trim()) newErrors.fullName = "Full name is required.";
    if (!email.trim()) newErrors.email = "Email is required.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      newErrors.email = "Enter a valid email address.";
    if (!password) newErrors.password = "Password is required.";
    else if (password.length < 8)
      newErrors.password = "Password must be at least 8 characters.";
    if (!confirmPassword) newErrors.confirmPassword = "Please confirm your password.";
    else if (password !== confirmPassword)
      newErrors.confirmPassword = "Passwords do not match.";
    setErrors(newErrors);
    // Screen-reader and keyboard users land directly on the first problem
    // instead of hunting for it after the silent submit failure.
    const firstInvalid = FIELD_ORDER.find((field) => newErrors[field]);
    if (firstInvalid) document.getElementById(firstInvalid)?.focus();
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!validate()) return;

    const params = new URLSearchParams(window.location.search);
    const { plan, billing } = readPlanIntent(params);
    const resumePlan = pricingPathForPlan({ plan, billing });
    if (plan && localCheckoutPreview) return;

    setLoading(true);
    setError("");

    // Check if Supabase is configured
    if (!isSupabaseConfigured()) {
      toast.error("Supabase not configured yet. Add real credentials to .env.local");
      setLoading(false);
      return;
    }

    const redirectTo = safeAuthRedirect(params.get("redirectTo"));
    const callbackUrl = new URL("/auth/callback", window.location.origin);
    const confirmationDestination = resumePlan || redirectTo;
    if (confirmationDestination) callbackUrl.searchParams.set("next", confirmationDestination);

    const { data, error: authError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: callbackUrl.toString(),
      },
    });

    if (authError) {
      setError(
        friendlyAuthError(authError, "We could not create your account. Please try again in a moment.")
      );
      setLoading(false);
      return;
    }

    // The account exists at this point, on both the live-session path and the
    // confirm-your-email path, so this is where a signup has "succeeded".
    // No email and no name are ever sent, only which plan the CTA preselected.
    track("signup_completed", {
      trial_selected: false,
      plan,
      billing,
    });

    await Promise.all([
      data.user && persistGclidToProfile(supabase, data.user.id),
      data.session && wantsProductUpdates && subscribeToProductUpdates(),
    ]);

    // Email confirmation is disabled, so signUp returns a live session and the
    // user is already logged in. The check-your-email screen only shows if
    // confirmation is ever re-enabled (no session returned).
    if (data.session) {
      if (plan) {
        const checkoutUnavailable = "We couldn’t open checkout. You can try again from pricing.";
        try {
          let promo = false;
          try {
            promo = window.localStorage.getItem("leadzipp_promo15") === "1";
          } catch {
            // private mode, treat as unclaimed
          }
          // The main paid route into Stripe: measure it like the pricing page does.
          track("checkout_started", { plan, billing, promo });
          const res = await fetch("/api/stripe/checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ plan, billing, promo }),
          });
          const payload = await res.json().catch(() => ({}));
          if (res.ok && payload?.url) {
            window.location.href = payload.url;
            return;
          }
          setCheckoutError(payload?.error || checkoutUnavailable);
        } catch {
          setCheckoutError(checkoutUnavailable);
        }
        setLoading(false);
        return;
      }
      // A protected destination may already have a sign-in redirect in the router cache.
      window.location.replace(redirectTo ?? "/dashboard");
      return;
    }

    setSuccess(true);
    setLoading(false);
  }

  function clearError(field: keyof FormErrors) {
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  }

  const inputClass = (hasError: boolean) =>
    `w-full rounded-xl border px-3.5 py-2.5 text-sm text-ink placeholder:text-stone outline-none transition-colors focus:border-signal focus:ring-2 focus:ring-signal/15 ${
      hasError
        ? "border-red-400 bg-red-50"
        : "border-sand bg-paper hover:border-stone/40"
    }`;

  const signInClass = "font-semibold text-signal hover:text-signal-600 transition-colors";
  const signInLink = reviewPlanPath ? (
    <Link href={{ pathname: "/login", query: { redirectTo: reviewPlanPath } }} className={signInClass}>
      Sign in
    </Link>
  ) : (
    <AuthFlowLink href="/login" className={signInClass}>Sign in</AuthFlowLink>
  );

  if (checkoutError) {
    return (
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">Your account is ready</h1>
        <p role="alert" className="mt-2 text-sm text-ink-soft">{checkoutError}</p>
        <Link href={reviewPlanPath ?? "/pricing"} className="mt-4 inline-flex min-h-11 items-center font-semibold text-signal underline underline-offset-2">
          Review your plan
        </Link>
      </div>
    );
  }

  if (success) {
    return (
      <div>
        <div className="mb-8">
          <span className="readout text-signal">Create account</span>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight text-ink">Check your email</h1>
          <p className="mt-1.5 text-sm text-ink-soft">
            One more step and your account is live.
          </p>
        </div>
        <div className="rounded-2xl bg-signal-50 border border-signal/20 p-6 text-center">
          <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-signal/10">
            <CheckCircle className="h-7 w-7 text-signal" />
          </span>
          <h2 className="font-display font-bold text-ink mb-1">Confirmation link sent</h2>
          <p className="text-sm text-ink-soft">
            We sent a confirmation link to <strong className="text-ink">{email}</strong>.{" "}
            {reviewPlanPath
              ? "Click it to activate your account and review your selected plan."
              : intent?.search && !selectedPlan
                ? "Click it to activate your account and continue to your search."
                : "Click it to activate your account."}
          </p>
        </div>
        {wantsProductUpdates && (
          <p className="mt-4 text-sm text-ink-soft">
            After confirming your email, subscribe to product updates in{" "}
            <Link href="/settings#product-updates" prefetch={false} className="font-semibold text-signal underline underline-offset-2 hover:text-signal-600">
              Settings
            </Link>
            .
          </p>
        )}
        <p className="mt-5 text-center text-sm text-ink-soft">
          Already have an account?{" "}
          {signInLink}
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">Create your account</h1>
        <p className="mt-1.5 text-sm text-ink-soft">
          {intent && !selectedPlan ? "Free account. No credit card required." : "Start finding local business leads."}
        </p>
      </div>

      {intent?.search && !selectedPlan && (
        <div className="mb-6 rounded-xl border border-sand bg-paper-2 px-4 py-3">
          <p className="text-sm font-semibold text-ink">Your first search</p>
          <p className="mt-1 break-words text-sm text-ink-soft">
            {[intent.search.area, intent.search.category].filter(Boolean).join(" · ")}
          </p>
        </div>
      )}

      {selectedPlan && planPriceCents !== null && (
        <div className="mb-6 rounded-xl border border-sand bg-paper-2 p-4">
          <p className="text-sm font-semibold text-ink">
            {selectedPlan === "pro" ? "Pro" : "Agency"} plan
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <p className="font-semibold text-ink">{formatPlanPrice(planPriceCents)} USD per {billingPeriod}</p>
            {holidayMode !== "off" && (
              <span className="rounded-full bg-[#F3D58E] px-2 py-0.5 text-xs font-bold text-[#662431]">
                {HOLIDAY_OFFER_PERCENT}% off
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-ink-soft">
            Pay at checkout. Your plan renews at this price each {billingPeriod} until canceled.
          </p>
          {localCheckoutPreview && <p className="mt-2 text-sm text-stone">Local preview. Payments are disabled.</p>}
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Full name */}
        <div>
          <label htmlFor="fullName" className="mb-1.5 block text-sm font-medium text-ink-soft">
            Full name
          </label>
          <input
            id="fullName"
            type="text"
            autoComplete="name"
            value={fullName}
            onChange={(e) => { setFullName(e.target.value); clearError("fullName"); }}
            placeholder="Jane Smith"
            aria-invalid={errors.fullName ? true : undefined}
            aria-describedby={errors.fullName ? "fullName-error" : undefined}
            className={inputClass(!!errors.fullName)}
          />
          {errors.fullName && (
            <p id="fullName-error" className="mt-1 text-xs text-red-600">{errors.fullName}</p>
          )}
        </div>

        {/* Email */}
        <div>
          <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-ink-soft">
            Email address
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => { setEmail(e.target.value); clearError("email"); }}
            placeholder="you@company.com"
            aria-invalid={errors.email ? true : undefined}
            aria-describedby={errors.email ? "email-error" : undefined}
            className={inputClass(!!errors.email)}
          />
          {errors.email && (
            <p id="email-error" className="mt-1 text-xs text-red-600">{errors.email}</p>
          )}
        </div>

        {/* Password */}
        <div>
          <label htmlFor="password" className="mb-1.5 block text-sm font-medium text-ink-soft">
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => { setPassword(e.target.value); clearError("password"); }}
              placeholder="Min. 8 characters"
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? "password-error" : undefined}
              className={inputClass(!!errors.password)}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute -right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-stone hover:text-ink transition-colors"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p id="password-error" className="mt-1 text-xs text-red-600">{errors.password}</p>
          )}
          <PasswordStrength password={password} />
        </div>

        {/* Confirm password */}
        <div>
          <label htmlFor="confirmPassword" className="mb-1.5 block text-sm font-medium text-ink-soft">
            Confirm password
          </label>
          <div className="relative">
            <input
              id="confirmPassword"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => { setConfirmPassword(e.target.value); clearError("confirmPassword"); }}
              placeholder="Re-enter your password"
              aria-invalid={errors.confirmPassword ? true : undefined}
              aria-describedby={errors.confirmPassword ? "confirmPassword-error" : undefined}
              className={inputClass(!!errors.confirmPassword)}
            />
            <button
              type="button"
              onClick={() => setShowConfirm(!showConfirm)}
              className="absolute -right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-stone hover:text-ink transition-colors"
              aria-label={showConfirm ? "Hide password" : "Show password"}
            >
              {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.confirmPassword && (
            <p id="confirmPassword-error" className="mt-1 text-xs text-red-600">
              {errors.confirmPassword}
            </p>
          )}
          {confirmPassword && password === confirmPassword && !errors.confirmPassword && (
            <p className="mt-1 flex items-center gap-1 text-xs text-emerald-700">
              <CheckCircle className="h-3 w-3" /> Passwords match
            </p>
          )}
        </div>

        <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2 text-sm text-ink-soft has-disabled:cursor-default">
          <input
            type="checkbox"
            checked={wantsProductUpdates}
            onChange={(event) => setWantsProductUpdates(event.target.checked)}
            disabled={loading}
            className="focus-signal mt-0.5 size-4 shrink-0 accent-signal"
          />
          <span>Email me LeadZipp product updates and occasional offers (optional).</span>
        </label>

        {/* Terms */}
        <p className="text-xs leading-relaxed text-ink-soft">
          By signing up, you agree to our{" "}
          <Link href="/terms" className="font-medium text-signal hover:text-signal-600">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link href="/privacy" className="font-medium text-signal hover:text-signal-600">
            Privacy Policy
          </Link>
          .
        </p>

        {/* Submit */}
        <Button
          type="submit"
          disabled={loading || (!!selectedPlan && localCheckoutPreview)}
          className="h-11 w-full rounded-full bg-signal text-sm font-semibold text-white hover:bg-signal-600 disabled:opacity-70"
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              Creating account…
            </>
          ) : (
            <>
              {selectedPlan ? "Create account and continue" : "Create account"}
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </>
          )}
        </Button>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}
      </form>

      {/* Sign in link */}
      <p className="mt-5 text-center text-sm text-ink-soft">
        Already have an account?{" "}
        {signInLink}
      </p>
    </div>
  );
}
