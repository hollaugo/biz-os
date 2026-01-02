"use client";

import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Task } from "@/lib/tasks";

// Agent display names
const AGENT_NAMES: Record<string, string> = {
  email_concierge: "Email Concierge",
  order_manager: "Order Manager",
  content_scheduler: "Content Scheduler",
};

interface TaskCardProps {
  task: Task;
  onSendReply: (taskId: string) => Promise<void>;
  onIgnore: (taskId: string) => Promise<void>;
  onUpdateReply: (taskId: string, newReply: string) => Promise<void>;
  showAgentBadge?: boolean;
}

export function TaskCard({ task, onSendReply, onIgnore, onUpdateReply, showAgentBadge }: TaskCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editedReply, setEditedReply] = useState(task.metadata.suggested_reply);
  const [isLoading, setIsLoading] = useState<string | null>(null);

  const handleSendReply = async () => {
    setIsLoading("send");
    try {
      // If edited, save first
      if (isEditing && editedReply !== task.metadata.suggested_reply) {
        await onUpdateReply(task.id, editedReply);
      }
      await onSendReply(task.id);
    } finally {
      setIsLoading(null);
    }
  };

  const handleIgnore = async () => {
    setIsLoading("ignore");
    try {
      await onIgnore(task.id);
    } finally {
      setIsLoading(null);
    }
  };

  const handleEditToggle = () => {
    if (isEditing) {
      // Save changes
      if (editedReply !== task.metadata.suggested_reply) {
        onUpdateReply(task.id, editedReply);
      }
    }
    setIsEditing(!isEditing);
    setIsExpanded(true);
  };

  const categoryVariant = task.metadata.category as "lead" | "vendor" | "support";
  const priorityVariant = task.priority as "urgent" | "high" | "medium" | "low";

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        {/* Header */}
        <div className="p-4 border-b border-[var(--border)]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              {/* Agent Badge */}
              {showAgentBadge && (
                <div className="text-xs text-[var(--muted)] mb-2 flex items-center gap-1">
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                  </svg>
                  {AGENT_NAMES[task.agent_type] || task.agent_type}
                </div>
              )}
              {/* Badges */}
              <div className="flex gap-2 mb-2">
                <Badge variant={categoryVariant}>{task.metadata.category}</Badge>
                <Badge variant={priorityVariant}>{task.priority}</Badge>
              </div>

              {/* Title */}
              <h3 className="font-semibold text-base truncate">{task.title}</h3>

              {/* From */}
              <p className="text-sm text-[var(--muted)] mt-1">
                From: {task.metadata.from_name || task.metadata.from_email}
                {task.metadata.from_name && (
                  <span className="text-xs ml-1">({task.metadata.from_email})</span>
                )}
              </p>

              {/* Subject preview */}
              <p className="text-sm text-[var(--muted)] mt-1 truncate">
                Subject: {task.metadata.subject}
              </p>
            </div>
          </div>
        </div>

        {/* Reply Preview / Editor */}
        <div className="p-4 bg-[var(--surface-soft)]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs uppercase tracking-[0.12em] text-[var(--muted)]">
              Suggested Reply
            </span>
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="text-xs text-[var(--muted)] hover:text-[var(--foreground)]"
            >
              {isExpanded ? "Collapse" : "Expand"}
            </button>
          </div>

          {isEditing ? (
            <textarea
              value={editedReply}
              onChange={(e) => setEditedReply(e.target.value)}
              className={`w-full bg-[var(--background)] border border-[var(--border)] rounded-lg p-3 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--foreground)] ${
                isExpanded ? "h-48" : "h-24"
              }`}
            />
          ) : (
            <div
              className={`text-sm whitespace-pre-wrap ${
                isExpanded ? "" : "line-clamp-3"
              }`}
            >
              {task.metadata.suggested_reply}
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="p-4 flex items-center gap-2 border-t border-[var(--border)]">
          <Button
            onClick={handleSendReply}
            disabled={isLoading !== null}
            size="sm"
          >
            {isLoading === "send" ? "Sending..." : "Send Reply"}
          </Button>

          <Button
            onClick={handleEditToggle}
            variant="outline"
            size="sm"
            disabled={isLoading !== null}
          >
            {isEditing ? "Save" : "Edit"}
          </Button>

          <Button
            onClick={handleIgnore}
            variant="ghost"
            size="sm"
            disabled={isLoading !== null}
            className="ml-auto text-[var(--muted)]"
          >
            {isLoading === "ignore" ? "..." : "Ignore"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
