import { auth0 } from "@/lib/auth0";
import Link from "next/link";

export default async function OnboardingPage() {
  const session = await auth0.getSession();

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-8">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <div className="text-5xl mb-4">👋</div>
          <h1 className="text-2xl font-bold mb-2">
            Welcome, {session?.user.name || "friend"}!
          </h1>
          <p className="text-[var(--muted)]">
            Let&apos;s get you set up in just a few steps.
          </p>
        </div>

        {/* Step 1: Connect Gmail (Placeholder) */}
        <div className="border border-[var(--border)] rounded-xl p-6 mb-4">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-xl">
              📧
            </div>
            <div className="flex-1">
              <h3 className="font-medium">Connect Gmail</h3>
              <p className="text-sm text-[var(--muted)]">
                Allow access to your inbox
              </p>
            </div>
            <button className="px-4 py-2 text-sm rounded-lg bg-[var(--primary)] text-[var(--background)] hover:bg-[var(--primary-hover)] transition-colors">
              Connect
            </button>
          </div>
        </div>

        {/* Continue Button */}
        <Link
          href="/agent"
          className="block w-full text-center px-6 py-3 rounded-xl bg-[var(--foreground)] text-[var(--background)] font-medium hover:opacity-90 transition-opacity"
        >
          Continue to Agent →
        </Link>

        <p className="text-center text-sm text-[var(--muted)] mt-4">
          You can skip this for now and connect later.
        </p>
      </div>
    </main>
  );
}
