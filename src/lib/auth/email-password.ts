/**
 * Local email/password sign-in (this app's Better Auth DB — not the broker).
 *
 * Off by default. To enable: set `emailAndPasswordEnabled` to `true` below,
 * then build sign-up / sign-in forms with `authClient.signUp.email` /
 * `authClient.signIn.email` from `@/lib/auth/client` (see the auth skill).
 *
 * Do NOT edit `server.ts` for this — that file is frozen pre-wired config.
 * The server spreads `emailAndPasswordConfig()` from this file.
 */
import { authActionUrl, sendAccountMail } from "../sleet/mail.ts";
import { mailReady } from "../sleet/runtime.ts";

export const emailAndPasswordEnabled = true;

export function emailAndPasswordConfig(env: Record<string, string | undefined> = process.env) {
  const mail = mailReady(env);
  return {
    enabled: true as const,
    requireEmailVerification: mail,
    autoSignIn: !mail,
    revokeSessionsOnPasswordReset: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    sendResetPassword: async ({ user, url }: { user: { email: string }; url: string }) => {
      await sendAccountMail({ to: user.email, kind: "reset", url: authActionUrl(url) });
    },
  };
}

export function emailVerificationConfig(env: Record<string, string | undefined> = process.env) {
  if (!mailReady(env)) return undefined;
  return {
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }: { user: { email: string }; url: string }) => {
      await sendAccountMail({ to: user.email, kind: "verify", url: authActionUrl(url) });
    },
  };
}
