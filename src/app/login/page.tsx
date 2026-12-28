import { Brand } from "@/components/hq/brand";
import { ThemeSwitch } from "@/components/hq/theme-switch";
import { LoginForm } from "./login-form";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  return (
    <main className="hq-workspace grid min-h-dvh place-items-center p-4">
      <section className="hq-panel w-full max-w-[26rem] space-y-6 rounded-2xl border bg-card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Brand />
          <ThemeSwitch />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Sign in to Aroqon HQ</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            We’ll email you a one-time sign-in link.
          </p>
        </div>
        {error === "link" && (
          <p role="alert" className="text-sm text-bad">
            That link has expired or was already used. Ask for a new one.
          </p>
        )}
        <LoginForm />
      </section>
    </main>
  );
}
