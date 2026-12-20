"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, CircleAlert, Eye, EyeOff, LoaderCircle, Lock, Mail, ShieldCheck, User } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthShell } from "@/components/auth/AuthShell";
import { Button } from "@/components/shared/Button";
import { useSession } from "@/context/session-context";
import { getApiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

const registerSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Enter your full name (at least 2 characters).")
      .max(80, "Name must be 80 characters or fewer."),
    email: z
      .string()
      .trim()
      .min(1, "Enter your email address.")
      .pipe(z.email("Enter a valid email address, like you@example.com.")),
    password: z
      .string()
      .min(8, "Use at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer.")
      .regex(/[A-Za-z]/, "Include at least one letter.")
      .regex(/[0-9]/, "Include at least one number."),
    confirmPassword: z.string().min(1, "Re-enter your password to confirm it."),
    acceptTerms: z
      .boolean()
      .refine(
        (value) => value === true,
        "Please confirm you understand which features are live and which are previews.",
      ),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

type RegisterValues = z.infer<typeof registerSchema>;

const inputClasses =
  "block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 aria-[invalid=true]:border-rose-400 aria-[invalid=true]:focus:border-rose-500 aria-[invalid=true]:focus:ring-rose-500/20";

/**
 * Registration form connected to `POST /api/auth/register`.
 * Creates the account plus its default Personal workspace and signs the user in.
 */
export function RegisterForm() {
  const router = useRouter();
  const { status, register: registerAccount } = useSession();
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordValue, setPasswordValue] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptTerms: false,
    },
    mode: "onTouched",
  });

  useEffect(() => {
    if (status === "authenticated") {
      router.replace("/dashboard");
    }
  }, [status, router]);

  const password = passwordValue;
  const requirements = [
    { label: "8+ characters", met: password.length >= 8 },
    { label: "A letter", met: /[A-Za-z]/.test(password) },
    { label: "A number", met: /[0-9]/.test(password) },
  ];

  const onSubmit = async (values: RegisterValues): Promise<void> => {
    setFormError(null);
    try {
      await registerAccount({
        name: values.fullName.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      router.replace("/dashboard");
    } catch (error) {
      setFormError(getApiErrorMessage(error));
    }
  };

  return (
    <AuthShell
      eyebrow="Get started"
      title="Create your FinSathi AI account"
      description="Record PKR income and expenses, track your recorded balance and see backend-calculated reports — with your own Personal workspace from day one."
      footer={
        <p className="text-center text-sm text-slate-600">
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-emerald-700 underline-offset-4 hover:text-emerald-800 hover:underline"
          >
            Sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <div>
          <label htmlFor="register-name" className="block text-sm font-medium text-slate-800">
            Full name
          </label>
          <div className="relative mt-1.5">
            <User
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              placeholder="e.g. Ayesha Khan"
              aria-invalid={errors.fullName ? "true" : "false"}
              aria-describedby={errors.fullName ? "register-name-error" : undefined}
              className={inputClasses}
              {...register("fullName")}
            />
          </div>
          {errors.fullName ? (
            <p id="register-name-error" className="mt-1.5 text-xs font-medium text-rose-600">
              {errors.fullName.message}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="register-email" className="block text-sm font-medium text-slate-800">
            Email address
          </label>
          <div className="relative mt-1.5">
            <Mail
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              aria-invalid={errors.email ? "true" : "false"}
              aria-describedby={errors.email ? "register-email-error" : undefined}
              className={inputClasses}
              {...register("email")}
            />
          </div>
          {errors.email ? (
            <p id="register-email-error" className="mt-1.5 text-xs font-medium text-rose-600">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="register-password" className="block text-sm font-medium text-slate-800">
            Password
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="register-password"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Create a strong password"
              aria-invalid={errors.password ? "true" : "false"}
              aria-describedby={errors.password ? "register-password-error" : undefined}
              className={`${inputClasses} pr-11`}
              {...register("password", {
                onChange: (event: ChangeEvent<HTMLInputElement>) =>
                  setPasswordValue(event.target.value),
              })}
            />
            <button
              type="button"
              onClick={() => setShowPasswords((visible) => !visible)}
              aria-label={showPasswords ? "Hide passwords" : "Show passwords"}
              aria-pressed={showPasswords}
              className="absolute right-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
            >
              {showPasswords ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5" aria-live="polite">
            {requirements.map((requirement) => (
              <span
                key={requirement.label}
                className={cn(
                  "inline-flex items-center gap-1.5 text-xs font-medium",
                  requirement.met ? "text-emerald-700" : "text-slate-500",
                )}
              >
                <span
                  className={cn(
                    "flex h-4 w-4 items-center justify-center rounded-full",
                    requirement.met ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-400",
                  )}
                  aria-hidden="true"
                >
                  {requirement.met ? <Check className="h-3 w-3" /> : <span className="h-1 w-1 rounded-full bg-current" />}
                </span>
                {requirement.label}
                <span className="sr-only">{requirement.met ? "— met" : "— not met yet"}</span>
              </span>
            ))}
          </div>
          {errors.password ? (
            <p id="register-password-error" className="mt-1.5 text-xs font-medium text-rose-600">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="register-confirm" className="block text-sm font-medium text-slate-800">
            Confirm password
          </label>
          <div className="relative mt-1.5">
            <Lock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="register-confirm"
              type={showPasswords ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Type your password again"
              aria-invalid={errors.confirmPassword ? "true" : "false"}
              aria-describedby={errors.confirmPassword ? "register-confirm-error" : undefined}
              className={inputClasses}
              {...register("confirmPassword")}
            />
          </div>
          {errors.confirmPassword ? (
            <p
              id="register-confirm-error"
              className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-rose-600"
            >
              <CircleAlert className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {errors.confirmPassword.message}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="register-terms" className="flex cursor-pointer items-start gap-2.5 text-sm text-slate-600">
            <input
              id="register-terms"
              type="checkbox"
              aria-invalid={errors.acceptTerms ? "true" : "false"}
              aria-describedby={errors.acceptTerms ? "register-terms-error" : undefined}
              className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-emerald-600"
              {...register("acceptTerms")}
            />
            <span>
              I understand FinSathi AI is in active development: transactions, statement imports,
              and my dashboard are live and saved to my account, while Budgets, Business and AI
              pages still show fictional preview data.
            </span>
          </label>
          {errors.acceptTerms ? (
            <p id="register-terms-error" className="mt-1.5 text-xs font-medium text-rose-600">
              {errors.acceptTerms.message}
            </p>
          ) : null}
        </div>

        {formError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
          >
            <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
            <p className="leading-relaxed">{formError}</p>
          </div>
        ) : null}

        <Button type="submit" size="lg" disabled={isSubmitting} className="w-full">
          {isSubmitting ? (
            <>
              <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
              Creating account…
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </form>

      <div className="mt-6 flex items-start gap-2.5 rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-relaxed text-slate-600 shadow-sm">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
        <p>
          Your account starts with a Personal workspace. You can add a business workspace at any
          time from the top bar, and each workspace keeps its own transactions and totals.
        </p>
      </div>
    </AuthShell>
  );
}
