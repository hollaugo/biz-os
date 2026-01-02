"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// Agent configuration
const AGENTS = [
  {
    id: "email-concierge",
    name: "Email Concierge",
    description: "Scans your inbox, classifies emails, and drafts replies for your approval",
    icon: (
      <svg
        className="w-8 h-8"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
        />
      </svg>
    ),
    agentType: "email_concierge",
    comingSoon: false,
  },
  {
    id: "order-manager",
    name: "Order Manager",
    description: "Tracks orders, manages inventory, and handles customer inquiries",
    icon: (
      <svg
        className="w-8 h-8"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
        />
      </svg>
    ),
    agentType: "order_manager",
    comingSoon: true,
  },
  {
    id: "content-scheduler",
    name: "Content Scheduler",
    description: "Plans and schedules social media content across platforms",
    icon: (
      <svg
        className="w-8 h-8"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={1.5}
          d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
        />
      </svg>
    ),
    agentType: "content_scheduler",
    comingSoon: true,
  },
];

interface TaskCounts {
  [agentType: string]: number;
}

export default function AgentsPage() {
  const [taskCounts, setTaskCounts] = useState<TaskCounts>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchTaskCounts() {
      try {
        const res = await fetch("/api/tasks?status=pending");
        if (res.ok) {
          const data = await res.json();
          // Count tasks by agent_type
          const counts: TaskCounts = {};
          for (const task of data.tasks || []) {
            const type = task.agent_type || "unknown";
            counts[type] = (counts[type] || 0) + 1;
          }
          setTaskCounts(counts);
        }
      } catch (error) {
        console.error("Failed to fetch task counts:", error);
      } finally {
        setLoading(false);
      }
    }

    fetchTaskCounts();
  }, []);

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="max-w-4xl mx-auto p-8">
        {/* Header */}
        <header className="flex justify-between items-center mb-8">
          <div>
            <Link
              href="/"
              className="font-semibold text-2xl hover:opacity-80 transition-opacity"
            >
              Biz-in-a-Box
            </Link>
          </div>
          <nav className="flex items-center gap-5">
            <span className="text-[var(--foreground)] font-medium">Agents</span>
            <Link
              href="/connections"
              className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
            >
              Settings
            </Link>
            <a
              href="/auth/logout"
              className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
            >
              Logout
            </a>
          </nav>
        </header>

        {/* Page Title */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold">Your Agents</h1>
          <p className="text-[var(--muted)] mt-2">
            AI assistants that help run your business
          </p>
        </div>

        {/* Agents List */}
        <div className="space-y-4">
          {AGENTS.map((agent) => (
            <AgentCard
              key={agent.id}
              agent={agent}
              pendingCount={taskCounts[agent.agentType] || 0}
              loading={loading}
            />
          ))}
        </div>

        {/* Info Box */}
        <div className="mt-8 bg-[var(--surface-soft)] rounded-lg border border-[var(--border)] p-4">
          <div className="flex gap-3">
            <svg
              className="w-5 h-5 text-[var(--foreground)] flex-shrink-0 mt-0.5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <div className="text-sm text-[var(--muted)]">
              <p className="font-medium text-[var(--foreground)] mb-1">
                Human-in-the-Loop
              </p>
              <p>
                All agents create tasks for your review before taking action.
                You always have final approval over automated actions.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface AgentCardProps {
  agent: {
    id: string;
    name: string;
    description: string;
    icon: React.ReactNode;
    comingSoon: boolean;
  };
  pendingCount: number;
  loading: boolean;
}

function AgentCard({ agent, pendingCount, loading }: AgentCardProps) {
  return (
    <div
      className={`bg-[var(--surface)] rounded-xl border border-[var(--border)] p-6 ${
        agent.comingSoon ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start gap-4">
        <div className="w-14 h-14 bg-[var(--surface-soft)] border border-[var(--border)] rounded-xl flex items-center justify-center flex-shrink-0 text-[var(--foreground)]">
          {agent.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-semibold">{agent.name}</h2>
            {agent.comingSoon && (
              <span className="px-2 py-0.5 text-xs rounded-full bg-[var(--surface-soft)] text-[var(--muted)]">
                Coming Soon
              </span>
            )}
          </div>
          <p className="text-[var(--muted)] mt-1">{agent.description}</p>

          {!agent.comingSoon && (
            <div className="flex items-center justify-between mt-4">
              <div className="text-sm">
                {loading ? (
                  <span className="text-[var(--muted)]">Loading...</span>
                ) : pendingCount > 0 ? (
                  <span className="text-[var(--foreground)] font-medium">
                    {pendingCount} pending task{pendingCount !== 1 ? "s" : ""}
                  </span>
                ) : (
                  <span className="text-[var(--muted)]">No pending tasks</span>
                )}
              </div>
              <Link
                href={`/agents/${agent.id}`}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[var(--foreground)] text-[var(--background)] rounded-lg font-medium text-sm hover:opacity-90 transition-opacity"
              >
                Open
                <svg
                  className="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 5l7 7-7 7"
                  />
                </svg>
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
