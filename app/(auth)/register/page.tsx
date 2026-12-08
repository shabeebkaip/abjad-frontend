"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Loader2, ChevronLeft } from "lucide-react";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { PasswordInput } from "@/components/ui/password-input";
import { PasswordRequirements } from "@/components/ui/password-requirements";
import { FieldError } from "@/components/ui/field-error";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { useAuth } from "@/lib/auth/useAuth";
import { isCommonPassword, COMMON_PASSWORD_MESSAGE } from "@/lib/auth/common-passwords";

type Role = "teacher" | "school";

// min 8, max 128, no forced complexity/rotation (DECISIONS LOCKED #4).
// SIGNUP-008 — the common-password blocklist used to be server-only,
// surfacing at verify-otp *after* a real OTP email was already sent. Now
// enforced here too so handleSubmit blocks before sendOtp ever fires.
// Backend (verify-otp) stays the authoritative backstop.
const passwordFields = {
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128, "Password must be at most 128 characters")
    .refine((val) => !isCommonPassword(val), { message: COMMON_PASSWORD_MESSAGE }),
  confirmPassword: z.string(),
};

const teacherSchema = z
  .object({
    firstName: z.string().min(2, "First name must be at least 2 characters"),
    lastName: z.string().min(2, "Last name must be at least 2 characters"),
    email: z.string().email("Please enter a valid email"),
    phone: z.string().min(9, "Enter a valid phone number"),
    subject: z.string().min(1, "Please select a subject"),
    experience: z.string().min(1, "Please select experience level"),
    ...passwordFields,
    terms: z.literal(true, { message: "You must accept the terms" }),
  })
  .refine((d) => d.password === d.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });

const schoolSchema = z
  .object({
    schoolName: z.string().min(2, "School name must be at least 2 characters"),
    contactName: z.string().min(2, "Contact name must be at least 2 characters"),
    email: z.string().email("Please enter a valid email"),
    phone: z.string().min(9, "Enter a valid phone number"),
    city: z.string().min(1, "Please enter the city"),
    schoolType: z.string().min(1, "Please select school type"),
    ...passwordFields,
    terms: z.literal(true, { message: "You must accept the terms" }),
  })
  .refine((d) => d.password === d.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] });

type TeacherForm = z.infer<typeof teacherSchema>;
type SchoolForm = z.infer<typeof schoolSchema>;

// UI label → API enum value
const SUBJECT_OPTIONS: { label: string; value: string }[] = [
  { label: "Arabic Language",    value: "arabic_language" },
  { label: "English Language",   value: "english_language" },
  { label: "Mathematics",        value: "mathematics" },
  { label: "Science",            value: "science" },
  { label: "Physics",            value: "physics" },
  { label: "Chemistry",          value: "chemistry" },
  { label: "Biology",            value: "biology" },
  { label: "History",            value: "history" },
  { label: "Geography",          value: "geography" },
  { label: "Islamic Studies",    value: "islamic_studies" },
  { label: "Art",                value: "art" },
  { label: "Physical Education", value: "physical_education" },
  { label: "Computer Science",   value: "computer_science" },
  { label: "Other",              value: "other" },
];

// 3 school types (client asked to drop "Government" — Abjad is for private schools). Backend enum keeps "government" so legacy records still load.
const SCHOOL_TYPE_OPTIONS: { label: string; value: string }[] = [
  { label: "Private",      value: "private"      },
  { label: "International",value: "international" },
  { label: "Ahli",         value: "ahli"         },
];

function RegisterPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawRole = searchParams.get("role");
  // No (or invalid) ?role= means we don't know who is signing up: send them to
  // the role chooser instead of silently showing the teacher form.
  const hasRole = rawRole === "school" || rawRole === "teacher";
  const role: Role = rawRole === "school" ? "school" : "teacher";
  // Carry ?next= and ?selected= through to /verify-otp so the post-register
  // redirect honours the original intent (typically a checkout page).
  const forwardQuery = (() => {
    const qs = new URLSearchParams();
    const next = searchParams.get("next");
    const selected = searchParams.get("selected");
    if (next) qs.set("next", next);
    if (selected) qs.set("selected", selected);
    const s = qs.toString();
    return s ? `?${s}` : "";
  })();
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const { sendOtp } = useAuth();

  useEffect(() => {
    if (!hasRole) router.replace(`/choose-role${forwardQuery}`);
  }, [hasRole, router, forwardQuery]);

  const teacherForm = useForm<TeacherForm>({ resolver: zodResolver(teacherSchema) });
  const schoolForm = useForm<SchoolForm>({ resolver: zodResolver(schoolSchema) });

  const teacherTerms = teacherForm.watch("terms");
  const schoolTerms = schoolForm.watch("terms");
  const teacherPassword = teacherForm.watch("password") ?? "";
  const schoolPassword = schoolForm.watch("password") ?? "";

  // §5.5.5 — if verify-otp rejects the password (server blocklist), the
  // "← Edit your password" link routes back here. Restore the non-password
  // fields the user already typed from abjad_reg_data (still in
  // sessionStorage — not cleared until a successful verify) so they don't
  // have to retype the whole form, only the password.
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("abjad_reg_data");
      if (!raw) return;
      const saved = JSON.parse(raw) as Record<string, unknown> & { role?: Role };
      if (saved.role !== role) return;
      const rest = Object.fromEntries(
        Object.entries(saved).filter(([key]) => !["password", "confirmPassword", "role"].includes(key))
      );
      if (role === "teacher") teacherForm.reset({ ...teacherForm.getValues(), ...rest } as TeacherForm);
      else schoolForm.reset({ ...schoolForm.getValues(), ...rest } as SchoolForm);
    } catch {
      /* ignore malformed/missing sessionStorage */
    }
    // Intentionally run once per role change, not on every form-instance change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const selectClass = (hasError: boolean) =>
    `h-11 w-full rounded-xl border border-input bg-transparent ps-3 pe-3 text-sm outline-none focus-visible:border-ring transition-colors ${hasError ? "border-destructive" : ""}`;

  const onSubmitTeacher = async (data: TeacherForm) => {
    setIsLoading(true);
    setApiError("");
    try {
      // role comes from the URL param — never hardcoded. confirmPassword is
      // client-side only, never sent to the backend.
      // security: this payload includes the plaintext password — it has to
      // survive the /register → /verify-otp navigation somehow, since the
      // account isn't created until the OTP is verified. sessionStorage is
      // tab-scoped (not shared across tabs/windows, gone when the tab
      // closes) and is cleared immediately on successful verify
      // (AuthContext.verifyOtp). See /verify-otp's unmount cleanup (W2) for
      // the abandoned-signup case.
      const payload = Object.fromEntries(Object.entries(data).filter(([key]) => key !== "confirmPassword"));
      sessionStorage.setItem("abjad_reg_data", JSON.stringify({ ...payload, role }));
      await sendOtp(data.email, "signup");
      router.push(`/verify-otp${forwardQuery}`);
    } catch (err) {
      // send-otp failed: signup can't continue, so don't leave the plaintext password behind.
      sessionStorage.removeItem("abjad_reg_data");
      setApiError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const onSubmitSchool = async (data: SchoolForm) => {
    setIsLoading(true);
    setApiError("");
    try {
      // role comes from the URL param — never hardcoded. confirmPassword is
      // client-side only, never sent to the backend.
      // security: this payload includes the plaintext password — it has to
      // survive the /register → /verify-otp navigation somehow, since the
      // account isn't created until the OTP is verified. sessionStorage is
      // tab-scoped (not shared across tabs/windows, gone when the tab
      // closes) and is cleared immediately on successful verify
      // (AuthContext.verifyOtp). See /verify-otp's unmount cleanup (W2) for
      // the abandoned-signup case.
      const payload = Object.fromEntries(Object.entries(data).filter(([key]) => key !== "confirmPassword"));
      sessionStorage.setItem("abjad_reg_data", JSON.stringify({ ...payload, role }));
      await sendOtp(data.email, "signup");
      router.push(`/verify-otp${forwardQuery}`);
    } catch (err) {
      // send-otp failed: signup can't continue, so don't leave the plaintext password behind.
      sessionStorage.removeItem("abjad_reg_data");
      setApiError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  if (!hasRole) return null; // redirecting to /choose-role

  return (
    <div className="w-full max-w-sm mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-gray-900 tracking-tight">{t.register.title}</h2>
        <p className="text-muted-foreground text-sm mt-1">{t.register.subtitle}</p>
      </div>

      {apiError && (
        <p className="text-xs text-destructive mb-4">{apiError}</p>
      )}

      {/* ── Teacher form ── */}
      {role === "teacher" && (
        <form onSubmit={teacherForm.handleSubmit(onSubmitTeacher)} className="space-y-4" noValidate>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="t-firstName">{t.register.firstName}</Label>
              <Input id="t-firstName" placeholder="Ahmad" aria-invalid={!!teacherForm.formState.errors.firstName} className="h-11 rounded-xl" dir="ltr" {...teacherForm.register("firstName")} />
              <FieldError message={teacherForm.formState.errors.firstName?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="t-lastName">{t.register.lastName}</Label>
              <Input id="t-lastName" placeholder="Al-Rashid" aria-invalid={!!teacherForm.formState.errors.lastName} className="h-11 rounded-xl" dir="ltr" {...teacherForm.register("lastName")} />
              <FieldError message={teacherForm.formState.errors.lastName?.message} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="t-email">{t.register.email}</Label>
            <Input id="t-email" type="email" placeholder="you@example.com" aria-invalid={!!teacherForm.formState.errors.email} className="h-11 rounded-xl" dir="ltr" {...teacherForm.register("email")} />
            <FieldError message={teacherForm.formState.errors.email?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="t-phone">{t.register.phone}</Label>
            <Input id="t-phone" type="tel" placeholder="+966 5X XXX XXXX" aria-invalid={!!teacherForm.formState.errors.phone} className="h-11 rounded-xl" dir="ltr" {...teacherForm.register("phone")} />
            <FieldError message={teacherForm.formState.errors.phone?.message} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="t-subject">{t.register.subject}</Label>
              <select id="t-subject" {...teacherForm.register("subject")} className={selectClass(!!teacherForm.formState.errors.subject)}>
                <option value="">{t.register.selectPlaceholder}</option>
                {SUBJECT_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
              <FieldError message={teacherForm.formState.errors.subject?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="t-experience">{t.register.experience}</Label>
              <select id="t-experience" {...teacherForm.register("experience")} className={selectClass(!!teacherForm.formState.errors.experience)}>
                <option value="">{t.register.selectPlaceholder}</option>
                <option value="0_1">{t.register.experience0_1}</option>
                <option value="2_4">{t.register.experience2_4}</option>
                <option value="5_9">{t.register.experience5_9}</option>
                <option value="10_plus">{t.register.experience10}</option>
              </select>
              <FieldError message={teacherForm.formState.errors.experience?.message} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="t-password">{t.register.password}</Label>
            <PasswordInput
              id="t-password"
              autoComplete="new-password"
              placeholder={t.register.passwordPlaceholder}
              aria-invalid={!!teacherForm.formState.errors.password}
              className="h-11 rounded-xl"
              {...teacherForm.register("password")}
            />
            <PasswordRequirements password={teacherPassword} />
            <FieldError message={teacherForm.formState.errors.password?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="t-confirmPassword">{t.register.confirmPassword}</Label>
            <PasswordInput
              id="t-confirmPassword"
              autoComplete="new-password"
              placeholder={t.register.confirmPasswordPlaceholder}
              aria-invalid={!!teacherForm.formState.errors.confirmPassword}
              className="h-11 rounded-xl"
              {...teacherForm.register("confirmPassword")}
            />
            <FieldError message={teacherForm.formState.errors.confirmPassword?.message} />
          </div>

          <div className="space-y-1">
            <div className="flex items-start gap-2">
              <Checkbox id="t-terms" checked={!!teacherTerms} onCheckedChange={(v) => teacherForm.setValue("terms", v === true ? true : (undefined as unknown as true))} className="mt-0.5" />
              <Label htmlFor="t-terms" className="text-xs text-muted-foreground font-normal leading-relaxed cursor-pointer">
                {t.register.termsText}{" "}
                <Link href="/terms/teacher" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary">{t.register.teacherTermsLink}<span className="sr-only"> {t.register.newTab}</span></Link>
                {" "}{t.register.andText}{" "}
                <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary">{t.register.privacyLink}<span className="sr-only"> {t.register.newTab}</span></Link>
              </Label>
            </div>
            <FieldError message={teacherForm.formState.errors.terms?.message} />
          </div>

          <div className="flex gap-3 pt-1">
            <Button type="button" variant="outline" onClick={() => router.push("/choose-role")} className="h-11 rounded-xl px-4">
              <ChevronLeft size={16} className="rtl:rotate-180" /> {t.register.back}
            </Button>
            <Button type="submit" disabled={isLoading} className="flex-1 h-11 rounded-xl text-sm font-bold" style={{ background: "linear-gradient(135deg, var(--brand-primary) 0%, var(--brand-primary-dark) 100%)" }}>
              {isLoading ? <><Loader2 size={16} className="animate-spin" /> {t.register.creating}</> : t.register.createAccountBtn}
            </Button>
          </div>
        </form>
      )}

      {/* ── School form ── */}
      {role === "school" && (
        <form onSubmit={schoolForm.handleSubmit(onSubmitSchool)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="s-name">{t.register.schoolName}</Label>
            <Input id="s-name" placeholder="Al-Noor International School" aria-invalid={!!schoolForm.formState.errors.schoolName} className="h-11 rounded-xl" dir="ltr" {...schoolForm.register("schoolName")} />
            <FieldError message={schoolForm.formState.errors.schoolName?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="s-contact">{t.register.contactPerson}</Label>
            <Input id="s-contact" placeholder="Full name" aria-invalid={!!schoolForm.formState.errors.contactName} className="h-11 rounded-xl" dir="ltr" {...schoolForm.register("contactName")} />
            <FieldError message={schoolForm.formState.errors.contactName?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="s-email">{t.register.email}</Label>
            <Input id="s-email" type="email" placeholder="hr@school.com" aria-invalid={!!schoolForm.formState.errors.email} className="h-11 rounded-xl" dir="ltr" {...schoolForm.register("email")} />
            <FieldError message={schoolForm.formState.errors.email?.message} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="s-phone">{t.register.phone}</Label>
              <Input id="s-phone" type="tel" placeholder="+966 5X XXX XXXX" aria-invalid={!!schoolForm.formState.errors.phone} className="h-11 rounded-xl" dir="ltr" {...schoolForm.register("phone")} />
              <FieldError message={schoolForm.formState.errors.phone?.message} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="s-city">{t.register.city}</Label>
              <Input id="s-city" placeholder="Riyadh" aria-invalid={!!schoolForm.formState.errors.city} className="h-11 rounded-xl" dir="ltr" {...schoolForm.register("city")} />
              <FieldError message={schoolForm.formState.errors.city?.message} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="s-type">{t.register.schoolType}</Label>
            <select id="s-type" {...schoolForm.register("schoolType")} className={selectClass(!!schoolForm.formState.errors.schoolType)}>
              <option value="">{t.register.selectPlaceholder}</option>
              {SCHOOL_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
            <FieldError message={schoolForm.formState.errors.schoolType?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="s-password">{t.register.password}</Label>
            <PasswordInput
              id="s-password"
              autoComplete="new-password"
              placeholder={t.register.passwordPlaceholder}
              aria-invalid={!!schoolForm.formState.errors.password}
              className="h-11 rounded-xl"
              {...schoolForm.register("password")}
            />
            <PasswordRequirements password={schoolPassword} />
            <FieldError message={schoolForm.formState.errors.password?.message} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="s-confirmPassword">{t.register.confirmPassword}</Label>
            <PasswordInput
              id="s-confirmPassword"
              autoComplete="new-password"
              placeholder={t.register.confirmPasswordPlaceholder}
              aria-invalid={!!schoolForm.formState.errors.confirmPassword}
              className="h-11 rounded-xl"
              {...schoolForm.register("confirmPassword")}
            />
            <FieldError message={schoolForm.formState.errors.confirmPassword?.message} />
          </div>

          <div className="space-y-1">
            <div className="flex items-start gap-2">
              <Checkbox id="s-terms" checked={!!schoolTerms} onCheckedChange={(v) => schoolForm.setValue("terms", v === true ? true : (undefined as unknown as true))} className="mt-0.5" />
              <Label htmlFor="s-terms" className="text-xs text-muted-foreground font-normal leading-relaxed cursor-pointer">
                {t.register.termsText}{" "}
                <Link href="/terms/school" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary">{t.register.schoolTermsLink}<span className="sr-only"> {t.register.newTab}</span></Link>
                {" "}{t.register.andText}{" "}
                <Link href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold text-primary">{t.register.privacyLink}<span className="sr-only"> {t.register.newTab}</span></Link>
              </Label>
            </div>
            <FieldError message={schoolForm.formState.errors.terms?.message} />
          </div>

          <div className="flex gap-3 pt-1">
            <Button type="button" variant="outline" onClick={() => router.push("/choose-role")} className="h-11 rounded-xl px-4">
              <ChevronLeft size={16} className="rtl:rotate-180" /> {t.register.back}
            </Button>
            <Button type="submit" disabled={isLoading} className="flex-1 h-11 rounded-xl text-sm font-bold" style={{ background: "linear-gradient(135deg, var(--brand-primary) 0%, var(--brand-primary-dark) 100%)" }}>
              {isLoading ? <><Loader2 size={16} className="animate-spin" /> {t.register.creating}</> : t.register.createAccountBtn}
            </Button>
          </div>
        </form>
      )}

      <p className="text-center text-sm text-muted-foreground mt-6">
        {t.register.alreadyHaveAccount}{" "}
        <Link href="/login" className="font-bold text-primary hover:opacity-75 transition-opacity">
          {t.register.signIn}
        </Link>
      </p>
    </div>
  );
}

export default function RegisterPageWrapper() {
  return (
    <Suspense>
      <RegisterPage />
    </Suspense>
  );
}
