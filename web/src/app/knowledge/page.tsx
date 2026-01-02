import { auth0 } from "@/lib/auth0";
import Link from "next/link";

export default async function KnowledgePage() {
  const session = await auth0.getSession();

  return (
    <main className="min-h-screen p-8">
      {/* Header */}
      <header className="flex justify-between items-center mb-12 max-w-4xl mx-auto">
        <Link href="/" className="font-semibold text-xl">
          Biz-in-a-Box
        </Link>
        <div className="flex items-center gap-4">
          <Link
            href="/agent"
            className="text-sm text-[var(--muted)] hover:text-[var(--foreground)]"
          >
            Agent
          </Link>
          <span className="text-sm text-[var(--muted)]">
            {session?.user.name || session?.user.email}
          </span>
          <a
            href="/auth/logout"
            className="text-sm text-[var(--muted)] hover:text-[var(--foreground)]"
          >
            Logout
          </a>
        </div>
      </header>

      {/* Knowledge Base Placeholder */}
      <div className="max-w-4xl mx-auto">
        <div className="text-center py-20 border-2 border-dashed border-[var(--border)] rounded-2xl">
          <div className="text-5xl mb-4">📚</div>
          <h1 className="text-2xl font-bold mb-2">Knowledge Base</h1>
          <p className="text-[var(--muted)]">
            Coming soon... Add and manage your documents here.
          </p>
        </div>
      </div>
    </main>
  );
}

