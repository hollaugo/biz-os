"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { TaskCard } from "@/components/task-card";
import type { Task } from "@/lib/tasks";

// Agent configuration
const AGENTS = [
  {
    id: "email-concierge",
    name: "Email Concierge",
    description: "Scans inbox and drafts replies",
    agentType: "email_concierge",
    icon: (
      <svg
        className="w-6 h-6"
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
    comingSoon: false,
  },
  {
    id: "order-manager",
    name: "Order Manager",
    description: "Tracks orders and inquiries",
    agentType: "order_manager",
    icon: (
      <svg
        className="w-6 h-6"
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
    comingSoon: true,
  },
];

interface DashboardProps {
  user: {
    name?: string | null;
    email?: string | null;
    sub?: string;
  };
}

interface TaskCounts {
  [agentType: string]: number;
}

export function Dashboard({ user }: DashboardProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [taskCounts, setTaskCounts] = useState<TaskCounts>({});
  const [loading, setLoading] = useState(true);
  const [runningAgent, setRunningAgent] = useState(false);

  const fetchTasks = useCallback(async () => {
    try {
      const res = await fetch("/api/tasks?status=pending");
      if (res.ok) {
        const data = await res.json();
        setTasks(data.tasks?.slice(0, 5) || []); // Top 5 tasks
        setPendingCount(data.pending_count || 0);

        // Count tasks by agent_type
        const counts: TaskCounts = {};
        for (const task of data.tasks || []) {
          const type = task.agent_type || "unknown";
          counts[type] = (counts[type] || 0) + 1;
        }
        setTaskCounts(counts);
      }
    } catch (error) {
      console.error("Failed to fetch tasks:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const handleRunAgent = async () => {
    setRunningAgent(true);
    try {
      const res = await fetch("/api/agents/email/run", { method: "POST" });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.message || "Failed to run agent");
      }
      await fetchTasks();
    } catch (error) {
      console.error("Agent run error:", error);
    } finally {
      setRunningAgent(false);
    }
  };

  const handleSendReply = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}/execute`, { method: "POST" });
    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.message || "Failed to send reply");
    }
    await fetchTasks();
  };

  const handleIgnore = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "rejected" }),
    });
    if (!res.ok) {
      throw new Error("Failed to ignore task");
    }
    await fetchTasks();
  };

  const handleUpdateReply = async (taskId: string, newReply: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ metadata: { suggested_reply: newReply } }),
    });
    if (!res.ok) {
      throw new Error("Failed to update reply");
    }
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, metadata: { ...t.metadata, suggested_reply: newReply } }
          : t
      )
    );
  };

  // Get greeting based on time of day
  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  };

  const firstName = user.name?.split(" ")[0] || "there";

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
            <Link
              href="/agents"
              className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
            >
              Agents
            </Link>
            <Link
              href="/connections"
              className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
            >
              Settings
            </Link>
            <span className="text-[var(--muted)]">
              {user.name || user.email}
            </span>
            <a
              href="/auth/logout"
              className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
            >
              Logout
            </a>
          </nav>
        </header>

        {/* Greeting */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold">
            {getGreeting()}, {firstName}
          </h1>
          <p className="text-[var(--muted)] mt-2">
            {loading ? (
              "Loading your tasks..."
            ) : pendingCount > 0 ? (
              <>
                You have{" "}
                <span className="text-[var(--foreground)] font-medium">
                  {pendingCount} item{pendingCount !== 1 ? "s" : ""}
                </span>{" "}
                needing attention
              </>
            ) : (
              "You're all caught up!"
            )}
          </p>
        </div>

        {/* Quick Actions */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-sm uppercase tracking-[0.12em] text-[var(--muted)]">
            Tasks Needing Attention
          </h2>
          <div className="flex items-center gap-3">
            <button
              onClick={handleRunAgent}
              disabled={runningAgent}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:bg-[var(--surface-soft)] transition-colors disabled:opacity-50"
            >
              {runningAgent ? "Scanning..." : "Scan Inbox"}
            </button>
            <Link
              href="/agents/email-concierge?view=tasks"
              className="text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
            >
              View all →
            </Link>
          </div>
        </div>

        {/* Task List */}
        {loading ? (
          <div className="text-center py-12 bg-[var(--surface)] rounded-2xl border border-[var(--border)]">
            <p className="text-[var(--muted)] animate-pulse">Loading tasks...</p>
          </div>
        ) : tasks.length === 0 ? (
          <div className="text-center py-12 bg-[var(--surface)] rounded-2xl border border-[var(--border)]">
            <div className="text-4xl mb-4">✨</div>
            <p className="text-[var(--muted)]">
              No pending tasks. Click &quot;Scan Inbox&quot; to check for new emails.
            </p>
          </div>
        ) : (
          <div className="space-y-4 mb-8">
            {tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                onSendReply={handleSendReply}
                onIgnore={handleIgnore}
                onUpdateReply={handleUpdateReply}
                showAgentBadge
              />
            ))}
          </div>
        )}

        {/* Your Agents Section */}
        <section className="mt-12">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm uppercase tracking-[0.12em] text-[var(--muted)]">
              Your Agents
            </h2>
            <Link
              href="/agents"
              className="text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
            >
              View all →
            </Link>
          </div>
          <div className="grid md:grid-cols-2 gap-4">
            {AGENTS.map((agent) => (
              <AgentCard
                key={agent.id}
                agent={agent}
                pendingCount={taskCounts[agent.agentType] || 0}
              />
            ))}
          </div>
        </section>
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
}

function AgentCard({ agent, pendingCount }: AgentCardProps) {
  return (
    <div
      className={`bg-[var(--surface)] rounded-xl border border-[var(--border)] p-5 ${
        agent.comingSoon ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 bg-[var(--surface-soft)] border border-[var(--border)] rounded-lg flex items-center justify-center flex-shrink-0 text-[var(--foreground)]">
          {agent.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold">{agent.name}</h3>
            {agent.comingSoon && (
              <span className="px-2 py-0.5 text-xs rounded-full bg-[var(--surface-soft)] text-[var(--muted)]">
                Coming Soon
              </span>
            )}
          </div>
          <p className="text-[var(--muted)] text-sm mt-1">{agent.description}</p>

          {!agent.comingSoon && (
            <div className="flex items-center justify-between mt-3">
              <span className="text-sm text-[var(--muted)]">
                {pendingCount > 0 ? (
                  <span className="text-[var(--foreground)]">
                    {pendingCount} pending
                  </span>
                ) : (
                  "No pending tasks"
                )}
              </span>
              <Link
                href={`/agents/${agent.id}`}
                className="text-sm font-medium text-[var(--foreground)] hover:opacity-80 transition-opacity"
              >
                Open →
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
