import dotenv from "dotenv";
import { z } from "zod";

// Load `.env` for local development. Real environment variables always win
// because dotenv does not override variables that are already defined.
dotenv.config({ quiet: true });

const LOG_LEVELS = [
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
] as const;

const emptyToUndefined = (value: unknown): unknown =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

const originListSchema = z
  .string()
  .min(1, "CLIENT_ORIGIN must contain at least one origin")
  .transform((value, ctx) => {
    const origins: string[] = [];

    for (const entry of value.split(",")) {
      const candidate = entry.trim();
      if (!candidate) continue;

      try {
        const url = new URL(candidate);
        if (url.protocol !== "http:" && url.protocol !== "https:") {
          ctx.addIssue({
            code: "custom",
            message: `Unsupported protocol in CLIENT_ORIGIN entry "${candidate}"`,
          });
          continue;
        }
        origins.push(url.origin);
      } catch {
        ctx.addIssue({
          code: "custom",
          message: `Invalid origin "${candidate}" in CLIENT_ORIGIN`,
        });
      }
    }

    if (origins.length === 0) {
      ctx.addIssue({
        code: "custom",
        message: "CLIENT_ORIGIN must contain at least one valid http(s) origin",
      });
    }

    return origins;
  });

const envSchema = z
  .object({
    NODE_ENV: z.preprocess(
      emptyToUndefined,
      z.enum(["development", "test", "production"]).default("development"),
    ),
    PORT: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(65535).default(5000),
    ),
    TRUST_PROXY: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(0).max(10).default(0),
    ),
    LOG_LEVEL: z.preprocess(
      emptyToUndefined,
      z.enum(LOG_LEVELS).default("info"),
    ),

    MONGODB_URI: optionalString,

    CLIENT_ORIGIN: z.preprocess(
      emptyToUndefined,
      originListSchema.prefault("http://localhost:3000"),
    ),

    JWT_ACCESS_SECRET: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .min(
          32,
          "JWT_ACCESS_SECRET is required and must be at least 32 characters",
        ),
    ),
    ACCESS_TOKEN_TTL_MINUTES: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(1440).default(15),
    ),
    REFRESH_TOKEN_TTL_DAYS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(90).default(7),
    ),

    GEMINI_API_KEY: optionalString,
    GEMINI_MODEL: z.preprocess(
      emptyToUndefined,
      z.string().min(1).default("gemini-3.8-flash"),
    ),
    AI_MAX_TOOL_ROUNDS: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(10).default(5),
    ),
    AI_DAILY_MESSAGE_LIMIT: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(1000).default(50),
    ),

    DEMO_USER_EMAIL: z.preprocess(
      emptyToUndefined,
      z.email().default("demo@finsathi.app"),
    ),
    DEMO_USER_PASSWORD: optionalString,
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV !== "production") return;

    if (!data.MONGODB_URI) {
      ctx.addIssue({
        code: "custom",
        path: ["MONGODB_URI"],
        message: "MONGODB_URI is required in production",
      });
    }

    if (/^(change-me|replace-with|your-)/i.test(data.JWT_ACCESS_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: ["JWT_ACCESS_SECRET"],
        message: "JWT_ACCESS_SECRET still contains a placeholder value",
      });
    }

    if (data.CLIENT_ORIGIN.some((origin) => !origin.startsWith("https://"))) {
      ctx.addIssue({
        code: "custom",
        path: ["CLIENT_ORIGIN"],
        message: "CLIENT_ORIGIN must use https:// origins in production",
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map(
      (issue) =>
        `  - ${issue.path.map(String).join(".") || "(root)"}: ${issue.message}`,
    )
    .join("\n");

  console.error(
    `[FinSathi] Invalid environment configuration:\n${issues}\n` +
      "Hint: copy server/.env.example to server/.env and fill in the required values.",
  );
  process.exit(1);
}

export const env: Env = parsed.data;

export const isProduction = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";
