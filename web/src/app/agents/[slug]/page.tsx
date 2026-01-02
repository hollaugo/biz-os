"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AgentChat } from "@/components/agent-chat";
import { TaskCard } from "@/components/task-card";
import { AgentTrigger } from "@/components/agent-trigger";
import type { Task } from "@/lib/tasks";

// Agent configuration - same as in agents list page
const AGENTS: Record<
  string,
  {
    id: string;
    name: string;
    description: string;
    agentType: string;
    icon: React.ReactNode;
  }
> = {
  "email-concierge": {
    id: "email-concierge",
    name: "Email Concierge",
    description: "Scans your inbox, classifies emails, and drafts replies for your approval",
    agentType: "email_concierge",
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
  },
};

type ViewMode = "chat" | "tasks";
type FilterStatus = "all" | "pending" | "completed";

export default function AgentPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const slug = params.slug as string;

  // Get initial view from URL param
  const initialView = (searchParams.get("view") as ViewMode) || "chat";
  const [view, setView] = useState<ViewMode>(initialView);

  // Tasks state
  const [tasks, setTasks] = useState<Task[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterStatus>("pending");

  const agent = AGENTS[slug];

  // Update URL when view changes
  const handleViewChange = (newView: ViewMode) => {
    setView(newView);
    const url = newView === "chat" ? `/agents/${slug}` : `/agents/${slug}?view=tasks`;
    router.replace(url, { scroll: false });
  };

  const fetchTasks = useCallback(async () => {
    if (!agent) return;

    try {
      // Fetch tasks filtered by agent_type
      const statusParam = filter === "all" ? "" : `status=${filter}`;
      const agentParam = `agent_type=${agent.agentType}`;
      const queryParams = [statusParam, agentParam].filter(Boolean).join("&");
      const res = await fetch(`/api/tasks?${queryParams}`);

      if (res.ok) {
        const data = await res.json();
        setTasks(data.tasks);
        setPendingCount(data.pending_count);
      }
    } catch (error) {
      console.error("Failed to fetch tasks:", error);
    } finally {
      setLoading(false);
    }
  }, [filter, agent]);

  useEffect(() => {
    fetchTasks();
  }, [fetchTasks]);

  const handleRunAgent = async () => {
    const res = await fetch("/api/agents/email/run", { method: "POST" });

    if (!res.ok) {
      const data = await res.json();
      throw new Error(data.message || "Failed to run agent");
    }

    const result = await res.json();
    await fetchTasks();
    return result;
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

  // 404 for unknown agents
  if (!agent) {
    return (
      <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)] flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-2">Agent not found</h1>
          <p className="text-[var(--muted)] mb-4">
            The agent &quot;{slug}&quot; doesn&apos;t exist.
          </p>
          <Link
            href="/agents"
            className="text-[var(--foreground)] underline underline-offset-4"
          >
            Back to Agents
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
      <div className="max-w-4xl mx-auto p-8">
        {/* Header */}
        <header className="flex justify-between items-center mb-6">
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
            <a
              href="/auth/logout"
              className="text-[var(--muted)] hover:text-[var(--foreground)] transition-colors"
            >
              Logout
            </a>
          </nav>
        </header>

        {/* Back link */}
        <Link
          href="/agents"
          className="inline-flex items-center gap-1 text-sm text-[var(--muted)] hover:text-[var(--foreground)] transition-colors mb-6"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Agents
        </Link>

        {/* Agent Header */}
        <div className="flex items-start gap-4 mb-6">
          <div className="w-14 h-14 bg-[var(--surface-soft)] border border-[var(--border)] rounded-xl flex items-center justify-center flex-shrink-0 text-[var(--foreground)]">
            {agent.icon}
          </div>
          <div>
            <h1 className="text-2xl font-bold">{agent.name}</h1>
            <p className="text-[var(--muted)] mt-1">{agent.description}</p>
          </div>
        </div>

        {/* View Toggle */}
        <div className="flex gap-1 bg-[var(--surface-soft)] rounded-lg p-1 mb-6 w-fit">
          <button
            onClick={() => handleViewChange("chat")}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
              view === "chat"
                ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            Chat
          </button>
          <button
            onClick={() => handleViewChange("tasks")}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors flex items-center gap-2 ${
              view === "tasks"
                ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
                : "text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            Tasks
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 text-xs rounded-full bg-[var(--foreground)] text-[var(--background)]">
                {pendingCount}
              </span>
            )}
          </button>
        </div>

        {/* Chat View */}
        {view === "chat" && <AgentChat />}

        {/* Tasks View */}
        {view === "tasks" && (
          <div>
            {/* Agent Trigger */}
            <section className="mb-8">
              <AgentTrigger onRun={handleRunAgent} />
            </section>

            {/* Tasks Section */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm uppercase tracking-[0.12em] text-[var(--muted)]">
                  {filter === "pending" && `Pending Tasks (${pendingCount})`}
                  {filter === "completed" && "Completed Tasks"}
                  {filter === "all" && `All Tasks (${tasks.length})`}
                </h2>

                {/* Filter Tabs */}
                <div className="flex gap-1 bg-[var(--surface-soft)] rounded-lg p-1">
                  {(["pending", "completed", "all"] as const).map((status) => (
                    <button
                      key={status}
                      onClick={() => setFilter(status)}
                      className={`px-3 py-1 text-xs uppercase tracking-[0.12em] rounded-md transition-colors ${
                        filter === status
                          ? "bg-[var(--surface)] text-[var(--foreground)] shadow-sm"
                          : "text-[var(--muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>

              {/* Task List */}
              {loading ? (
                <div className="text-center py-12 bg-[var(--surface)] rounded-2xl border border-[var(--border)]">
                  <p className="text-[var(--muted)] animate-pulse">Loading tasks...</p>
                </div>
              ) : tasks.length === 0 ? (
                <div className="text-center py-12 bg-[var(--surface)] rounded-2xl border border-[var(--border)]">
                  <p className="text-[var(--muted)]">
                    {filter === "pending"
                      ? "No pending tasks. Run the agent to scan your inbox."
                      : "No tasks found."}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {tasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      onSendReply={handleSendReply}
                      onIgnore={handleIgnore}
                      onUpdateReply={handleUpdateReply}
                    />
                  ))}
                </div>
              )}
            </section>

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
                    The agent scans your inbox and generates suggested responses.
                    You always review and approve before anything is sent.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
