import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { db } from "./db";
import { env } from "./env";
import { mailEnabled, sendMail } from "./mail";

function create() {
  const e = env();
  return betterAuth({
    baseURL: e.APP_URL,
    secret: e.BETTER_AUTH_SECRET,
    database: prismaAdapter(db, { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      revokeSessionsOnPasswordReset: true,
      ...(mailEnabled()
        ? {
            sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) =>
              sendMail(user.email, "إعادة تعيين كلمة المرور / Reset your password", `${url}\n`),
          }
        : {}),
    },
    user: {
      additionalFields: {
        // input: false keeps sign-up requests from choosing their own role.
        role: { type: "string", input: false, defaultValue: "CUSTOMER" },
        disabled: { type: "boolean", input: false, defaultValue: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const user = await db.user.findUnique({ where: { id: session.userId }, select: { disabled: true } });
            if (user?.disabled) throw new APIError("FORBIDDEN", { code: "ACCOUNT_DISABLED", message: "Account disabled" });
          },
        },
      },
    },
    rateLimit: { enabled: process.env.DISABLE_RATE_LIMIT !== "e2e", storage: "database" },
    advanced: { ipAddress: { ipAddressHeaders: [e.TRUSTED_IP_HEADER] } },
    plugins: [nextCookies()],
  });
}

let instance: ReturnType<typeof create> | undefined;
export const auth = () => (instance ??= create());
