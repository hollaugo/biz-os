import { auth0 } from "@/lib/auth0";
import { upsertUserFromSession } from "@/lib/supabase-admin";
import Link from "next/link";
import { Dashboard } from "@/components/dashboard";

export default async function Home() {
  // Try to get session, but handle errors gracefully
  let session = null;
  try {
    session = await auth0.getSession();
  } catch (error) {
    // Invalid session - treat as logged out
    // Suppress JWEInvalid errors which happen when secrets change or cookies are stale
    const isJweError = error instanceof Error && (error.message.includes('JWEInvalid') || (error as any).code === 'ERR_JWE_INVALID');
    if (!isJweError) {
      console.error("Session error on home page:", error);
    }
  }
  await upsertUserFromSession(session);

  // Show dashboard for authenticated users
  if (session?.user) {
    return <Dashboard user={session.user} />;
  }

  // Show marketing page for guests
  return (
    <main className="min-h-screen bg-gradient-to-b from-[var(--background)] to-[#f0f4f8] dark:to-[#111]">
      {/* Navigation */}
      <nav className="flex justify-between items-center p-6 max-w-6xl mx-auto">
        <div className="font-semibold text-xl tracking-tight">
          Biz-in-a-Box
        </div>
        <div className="flex gap-3">
          <a
            href="/auth/login"
            className="px-4 py-2 text-sm rounded-lg border border-[var(--border)] hover:bg-[var(--border)] transition-colors"
          >
            Login
          </a>
          <a
            href="/auth/login?screen_hint=signup"
            className="px-4 py-2 text-sm rounded-lg bg-[var(--primary)] text-[var(--background)] hover:bg-[var(--primary-hover)] transition-colors"
          >
            Sign Up
          </a>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="flex flex-col items-center justify-center text-center px-6 py-24 max-w-4xl mx-auto">
        <div className="inline-block px-3 py-1 mb-6 text-xs font-medium rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
          AI Agents for Solopreneurs
        </div>

        <h1 className="text-5xl sm:text-6xl font-bold tracking-tight mb-6 bg-gradient-to-r from-gray-900 to-gray-600 dark:from-white dark:to-gray-400 bg-clip-text text-transparent">
          Your Business,<br />On Autopilot
        </h1>

        <p className="text-lg text-[var(--muted)] max-w-2xl mb-10">
          AI agents that handle your emails, manage tasks, and keep your
          business running smoothly. You stay in control with human-in-the-loop
          approval for every action.
        </p>

        <div className="flex gap-4">
          <a
            href="/auth/login?screen_hint=signup"
            className="px-8 py-4 text-lg font-medium rounded-xl bg-[var(--primary)] text-[var(--background)] hover:bg-[var(--primary-hover)] transition-colors"
          >
            Get Started Free
          </a>
          <a
            href="/auth/login"
            className="px-8 py-4 text-lg font-medium rounded-xl border-2 border-[var(--border)] hover:border-[var(--primary)] transition-colors"
          >
            Sign In
          </a>
        </div>
      </section>

      {/* How It Works */}
      <section className="max-w-5xl mx-auto px-6 py-16">
        <h2 className="text-2xl font-bold text-center mb-12">How It Works</h2>
        <div className="grid md:grid-cols-3 gap-8">
          <StepCard
            step="1"
            title="Connect Your Tools"
            description="Link your Gmail, calendar, and other business tools in Settings."
          />
          <StepCard
            step="2"
            title="Agents Do The Work"
            description="AI agents scan your inbox, classify messages, and draft responses."
          />
          <StepCard
            step="3"
            title="You Approve Actions"
            description="Review suggested actions and approve with one click. Nothing happens without your consent."
          />
        </div>
      </section>
    </main>
  );
}

function StepCard({
  step,
  title,
  description,
}: {
  step: string;
  title: string;
  description: string;
}) {
  return (
    <div className="p-6 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]">
      <div className="w-10 h-10 rounded-full bg-[var(--foreground)] text-[var(--background)] flex items-center justify-center font-bold mb-4">
        {step}
      </div>
      <h3 className="font-semibold text-lg mb-2">{title}</h3>
      <p className="text-[var(--muted)] text-sm">{description}</p>
    </div>
  );
}
