"use client";

import { DefaultChatTransport } from "ai";
import { useChat } from "@ai-sdk/react";
import { useRef, useEffect, useState, useMemo, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

type EmailAction = "draft" | "classify";

// Email component for displaying emails in tool results
function EmailCard({
  email,
  onAction,
  isLoading,
}: {
  email: Record<string, unknown>;
  onAction?: (action: EmailAction, email: Record<string, unknown>) => void;
  isLoading?: boolean;
}) {
  const isUnread = email.is_read === false;
  const emailId = typeof email.id === "string" ? (email.id as string) : "";
  const canAct = !!onAction && !!emailId && !isLoading;
  return (
    <div
      className={`p-4 rounded-2xl border transition-colors bg-[var(--surface)] ${
        isUnread
          ? "border-[var(--foreground)]/20 shadow-[0_6px_18px_rgba(0,0,0,0.08)]"
          : "border-[var(--border)]"
      }`}
    >
      <div className="flex justify-between items-start gap-3">
        <span className="font-medium text-base truncate flex-1">
          {(email.from_name as string) || (email.from_email as string)}
        </span>
        <span className="text-xs text-[var(--muted)] whitespace-nowrap">
          {email.received_at
            ? new Date(email.received_at as string).toLocaleDateString()
            : ""}
        </span>
      </div>
      <div className="font-semibold text-base mt-1 truncate">
        {email.subject as string}
      </div>
      <div className="text-sm text-[var(--muted)] mt-1 line-clamp-2">
        {email.snippet as string}
      </div>
      {Array.isArray(email.labels) && email.labels.length > 0 ? (
        <div className="flex gap-1 mt-2 flex-wrap">
          {(email.labels as string[]).slice(0, 3).map((label) => (
            <span
              key={label}
              className="text-[11px] uppercase tracking-[0.12em] px-2 py-1 border border-[var(--border)] rounded-full text-[var(--muted)]"
            >
              {label}
            </span>
          ))}
        </div>
      ) : null}
      {onAction && (
        <div className="flex flex-wrap gap-2 mt-3">
          <button
            type="button"
            onClick={() => onAction("draft", email)}
            disabled={!canAct}
            className="text-xs uppercase tracking-[0.18em] px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Draft reply
          </button>
          <button
            type="button"
            onClick={() => onAction("classify", email)}
            disabled={!canAct}
            className="text-xs uppercase tracking-[0.18em] px-3 py-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Classify
          </button>
        </div>
      )}
    </div>
  );
}

// Tool call visualization
function ToolCallBlock({
  toolName,
  args,
  result,
  isLoading,
  errorText,
  onEmailAction,
}: {
  toolName: string;
  args: Record<string, unknown>;
  result?: unknown;
  isLoading?: boolean;
  errorText?: string;
  onEmailAction?: (action: EmailAction, email: Record<string, unknown>) => void;
}) {
  // Icon based on tool type
  const getToolIcon = (name: string) => {
    if (name.includes("email") || name.includes("list")) return "📧";
    if (name.includes("label")) return "🏷️";
    if (name.includes("reply") || name.includes("send")) return "✉️";
    if (name.includes("draft")) return "📝";
    return "🔧";
  };

  // Render result based on tool type
  const renderResult = () => {
    if (errorText) {
      return (
        <div className="mt-2 text-sm text-red-500">{errorText}</div>
      );
    }

    if (!result || typeof result !== "object") return null;
    const data = result as Record<string, unknown>;

    // Email list
    if (data.emails && Array.isArray(data.emails)) {
      return (
        <div className="space-y-2 mt-2">
          {typeof data.source === "string" && (
            <div className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
              Source: {data.source}
            </div>
          )}
          {(data.emails as Record<string, unknown>[]).map((email, i) => (
            <EmailCard
              key={(email.id as string) || i}
              email={email}
              onAction={onEmailAction}
              isLoading={isLoading}
            />
          ))}
          {(data.emails as unknown[]).length === 0 && (
            <p className="text-sm text-[var(--muted)]">No emails found</p>
          )}
        </div>
      );
    }

    // Single email
    if (data.email && typeof data.email === "object") {
      return (
        <div className="mt-2">
          <EmailCard
            email={data.email as Record<string, unknown>}
            onAction={onEmailAction}
            isLoading={isLoading}
          />
        </div>
      );
    }

    // Labels list
    if (data.labels && Array.isArray(data.labels)) {
      return (
        <div className="flex flex-wrap gap-1 mt-2">
          {(data.labels as { name: string; type: string }[]).map((label) => (
            <span
              key={label.name}
              className="text-xs px-2 py-1 rounded-full border border-[var(--border)] bg-[var(--surface-soft)]"
            >
              {label.name}
            </span>
          ))}
        </div>
      );
    }

    // Draft/reply result
    if (data.draft && typeof data.draft === "object") {
      const draft = data.draft as Record<string, unknown>;
      return (
        <div className="mt-2 p-3 bg-[var(--surface)] rounded-xl border border-[var(--border)]">
          <div className="text-sm font-medium">Draft Reply</div>
          <div className="text-xs text-[var(--muted)] mt-1">
            To: {draft.to_email as string}
          </div>
          <div className="text-sm mt-2 whitespace-pre-wrap">
            {draft.body_text as string}
          </div>
        </div>
      );
    }

    if (typeof data.category === "string") {
      const categoryLabel = (data.category as string)
        .replace(/_/g, " ")
        .replace(/\b\w/g, (char) => char.toUpperCase());
      const confidence =
        typeof data.confidence === "number"
          ? `${Math.round((data.confidence as number) * 100)}%`
          : "-";
      return (
        <div className="mt-2 flex items-center gap-3 text-sm">
          <span className="px-2 py-1 rounded-full border border-[var(--border)] bg-[var(--surface-soft)]">
            {categoryLabel}
          </span>
          <span className="text-[var(--muted)]">Confidence: {confidence}</span>
        </div>
      );
    }

    if (Array.isArray(data.suggested_actions)) {
      return (
        <div className="flex flex-wrap gap-2 mt-2">
          {(data.suggested_actions as string[]).map((action) => (
            <span
              key={action}
              className="text-xs px-2.5 py-1 rounded-full border border-[var(--border)] text-[var(--muted)]"
            >
              {action}
            </span>
          ))}
        </div>
      );
    }

    // Text content fallback
    if (Array.isArray(data.content)) {
      const text = (data.content as Array<{ type?: string; text?: string }>)
        .filter((item) => item.type === "text" && item.text)
        .map((item) => item.text)
        .join("\n");
      if (text) {
        return (
          <div className="mt-2 whitespace-pre-wrap text-sm">{text}</div>
        );
      }
    }

    // Generic JSON result
    return (
      <pre className="mt-2 p-2 bg-[var(--surface-soft)] rounded-xl text-xs overflow-x-auto">
        {JSON.stringify(data, null, 2)}
      </pre>
    );
  };

  return (
    <div className="my-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center gap-2 px-4 py-3">
        <span>{getToolIcon(toolName)}</span>
        <span className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
          {toolName}
        </span>
        {isLoading && (
          <span className="ml-auto text-xs text-[var(--muted)] animate-pulse">
            Running
          </span>
        )}
      </div>
      <div className="px-4 pb-4">
        {result ? renderResult() : null}
        <details className="mt-3 text-xs text-[var(--muted)]">
          <summary className="cursor-pointer select-none">Show details</summary>
          <pre className="mt-2 p-2 rounded-xl bg-[var(--surface-soft)] overflow-x-auto">
            {JSON.stringify(args, null, 2)}
          </pre>
        </details>
      </div>
    </div>
  );
}

function getMessageText(message: {
  content?: unknown;
  parts?: Array<{ type?: string; text?: unknown }>;
}) {
  if (typeof message.content === "string" && message.content.trim().length > 0) {
    return message.content;
  }

  if (Array.isArray(message.parts)) {
    const textParts = message.parts
      .filter((part) => part?.type === "text" && typeof part.text === "string")
      .map((part) => part.text as string);

    if (textParts.length > 0) {
      return textParts.join("");
    }
  }

  return "";
}

const markdownComponents = {
  h1: ({ children }: { children: ReactNode }) => (
    <h1 className="text-2xl font-semibold mb-3">{children}</h1>
  ),
  h2: ({ children }: { children: ReactNode }) => (
    <h2 className="text-xl font-semibold mb-3">{children}</h2>
  ),
  h3: ({ children }: { children: ReactNode }) => (
    <h3 className="text-lg font-semibold mb-2">{children}</h3>
  ),
  p: ({ children }: { children: ReactNode }) => (
    <p className="mb-3 last:mb-0 leading-relaxed">{children}</p>
  ),
  ul: ({ children }: { children: ReactNode }) => (
    <ul className="mb-3 list-disc pl-5 space-y-1">{children}</ul>
  ),
  ol: ({ children }: { children: ReactNode }) => (
    <ol className="mb-3 list-decimal pl-5 space-y-1">{children}</ol>
  ),
  li: ({ children }: { children: ReactNode }) => (
    <li className="leading-relaxed">{children}</li>
  ),
  blockquote: ({ children }: { children: ReactNode }) => (
    <blockquote className="border-l-2 border-[var(--border)] pl-3 italic text-[var(--muted)] mb-3">
      {children}
    </blockquote>
  ),
  a: ({ href, children }: { href?: string; children: ReactNode }) => (
    <a
      href={href}
      className="text-blue-600 underline underline-offset-2"
      target="_blank"
      rel="noreferrer"
    >
      {children}
    </a>
  ),
  code: (props: { inline?: boolean; children?: ReactNode; className?: string }) => {
    const { inline, children } = props;
    return inline ? (
      <code className="px-1 py-0.5 rounded bg-[var(--muted)]/20 font-mono text-xs">
        {children}
      </code>
    ) : (
      <code className="block font-mono text-xs whitespace-pre-wrap">
        {children}
      </code>
    );
  },
  pre: ({ children }: { children: ReactNode }) => (
    <pre className="mb-3 rounded-lg bg-[var(--card)] p-3 overflow-x-auto">
      {children}
    </pre>
  ),
  hr: () => <hr className="my-4 border-[var(--border)]" />,
};

function extractToolParts(parts: any[]) {
  return parts.filter((part: any) => {
    if (part?.type === "tool-invocation") return true;
    if (typeof part?.type === "string" && part.type.startsWith("tool-")) return true;
    if (part?.type === "dynamic-tool") return true;
    return false;
  });
}

// Main chat component
export function AgentChat() {
  const transport = useMemo(
    () => new DefaultChatTransport({ api: "/api/chat" }),
    []
  );

  // AI SDK default endpoint is POST /api/chat (we add an alias to /api/agent).
  const { messages, sendMessage, status, error } = useChat({
    transport,
    onError: (err) => {
      console.error("[AgentChat] stream error:", err);
    },
    onFinish: ({ finishReason, isAbort, isDisconnect, isError, message, messages }) => {
      console.debug("[AgentChat] stream finish", {
        finishReason,
        isAbort,
        isDisconnect,
        isError,
        messageId: message.id,
        totalMessages: messages.length,
      });
    },
  });
  const isLoading = status === "streaming" || status === "submitted";

  // Keep input local so typing always works (avoids hook version mismatches).
  const [draft, setDraft] = useState("");

  const submitText = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || isLoading) return;
    setDraft("");
    // sendMessage exists on @ai-sdk/react's hook; it posts to /api/chat by default.
    await (sendMessage as any)({ role: "user", content: trimmed });
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);

  useEffect(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const onScroll = () => {
      const distanceFromBottom =
        container.scrollHeight - container.scrollTop - container.clientHeight;
      stickToBottomRef.current = distanceFromBottom < 120;
    };
    onScroll();
    container.addEventListener("scroll", onScroll);
    return () => {
      container.removeEventListener("scroll", onScroll);
    };
  }, []);

  // Auto-scroll to bottom when new content arrives
  useEffect(() => {
    if (!stickToBottomRef.current) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "auto" });
  }, [messages]);

  useEffect(() => {
    console.debug("[AgentChat] status:", status);
  }, [status]);

  useEffect(() => {
    if (error) {
      console.error("[AgentChat] error state:", error);
    }
  }, [error]);

  // Focus input on load
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const renderedMessages = useMemo(() => {
    const grouped: Array<{
      id: string;
      role: string;
      text: string;
      toolParts: any[];
    }> = [];
    let pendingToolParts: any[] = [];
    let pendingKey: string | null = null;

    for (const message of messages) {
      const text = getMessageText(message);
      const parts = Array.isArray(message.parts) ? message.parts : [];
      const toolParts = extractToolParts(parts);

      if (message.role !== "assistant") {
        if (pendingToolParts.length > 0) {
          grouped.push({
            id: pendingKey ? `tools-${pendingKey}` : `tools-${grouped.length}`,
            role: "assistant",
            text: "",
            toolParts: pendingToolParts,
          });
          pendingToolParts = [];
          pendingKey = null;
        }
        grouped.push({
          id: message.id,
          role: message.role,
          text,
          toolParts: [],
        });
        continue;
      }

      if (text) {
        const mergedToolParts =
          pendingToolParts.length > 0
            ? [...pendingToolParts, ...toolParts]
            : toolParts;
        const id = pendingKey ? `${message.id}-with-${pendingKey}` : message.id;
        grouped.push({
          id,
          role: message.role,
          text,
          toolParts: mergedToolParts,
        });
        pendingToolParts = [];
        pendingKey = null;
        continue;
      }

      if (toolParts.length > 0) {
        if (!pendingKey) pendingKey = message.id;
        pendingToolParts = [...pendingToolParts, ...toolParts];
      }
    }

    if (pendingToolParts.length > 0) {
      grouped.push({
        id: pendingKey ? `tools-${pendingKey}` : `tools-${grouped.length}`,
        role: "assistant",
        text: "",
        toolParts: pendingToolParts,
      });
    }

    return grouped;
  }, [messages]);

  const handleEmailAction = (action: EmailAction, email: Record<string, unknown>) => {
    if (isLoading) return;
    const emailId = typeof email.id === "string" ? (email.id as string) : "";
    if (!emailId) return;

    if (action === "draft") {
      void submitText(
        `Read email ${emailId}, draft a reply, then save it as a draft.`
      );
      return;
    }

    if (action === "classify") {
      void submitText(
        `Read email ${emailId} and classify it as Lead, Support, or Vendor Communications. Explain briefly.`
      );
    }
  };

  const renderToolPart = (part: any, key: number) => {
    if (part.type === "tool-invocation") {
      if (!part.toolInvocation?.result && !part.toolInvocation?.errorText) {
        return null;
      }
      return (
        <ToolCallBlock
          key={key}
          toolName={part.toolInvocation.toolName}
          args={part.toolInvocation.args as Record<string, unknown>}
          result={part.toolInvocation.result}
          isLoading={part.toolInvocation.state === "call"}
          onEmailAction={handleEmailAction}
        />
      );
    }

    if (typeof part.type === "string" && part.type.startsWith("tool-")) {
      const toolName = part.type.replace(/^tool-/, "");
      const args = (part.input || part.rawInput || {}) as Record<string, unknown>;
      const output = part.output as Record<string, unknown> | undefined;
      const result = output?.structuredContent ? output.structuredContent : output;
      if (!result && !part.errorText) {
        return null;
      }
      const isLoading =
        part.state !== "output-available" &&
        part.state !== "output-error" &&
        part.state !== "output-denied";
      return (
        <ToolCallBlock
          key={key}
          toolName={toolName}
          args={args}
          result={result}
          isLoading={isLoading}
          errorText={part.errorText as string | undefined}
          onEmailAction={handleEmailAction}
        />
      );
    }

    if (part.type === "dynamic-tool") {
      const args = (part.input || part.rawInput || {}) as Record<string, unknown>;
      const output = part.output as Record<string, unknown> | undefined;
      const result = output?.structuredContent ? output.structuredContent : output;
      if (!result && !part.errorText) {
        return null;
      }
      const isLoading =
        part.state !== "output-available" &&
        part.state !== "output-error" &&
        part.state !== "output-denied";
      return (
        <ToolCallBlock
          key={key}
          toolName={part.toolName}
          args={args}
          result={result}
          isLoading={isLoading}
          errorText={part.errorText as string | undefined}
          onEmailAction={handleEmailAction}
        />
      );
    }

    return null;
  };

  return (
    <section className="max-w-4xl mx-auto flex flex-col h-[calc(100vh-200px)]">
      {/* Messages area */}
      <div
        ref={messagesContainerRef}
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-6 space-y-6 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      >
        {messages.length === 0 && (
          <div className="text-center py-16">
            <div className="text-5xl mb-4">📬</div>
            <h2 className="text-2xl font-semibold mb-3">
              Ask me to triage your inbox
            </h2>
            <p className="text-[var(--muted)] mb-8 text-base">
              I can scan your inbox, classify emails, and draft follow-ups.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              {[
                "Show me my latest emails",
                "List my unread messages",
                "Classify my inbox into Lead, Support, and Vendor Communications",
                "Draft replies to my top 3 emails",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  onClick={() => submitText(suggestion)}
                  className="px-4 py-2 text-sm rounded-full border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-soft)] transition-colors"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {renderedMessages.map((message) => {
          const text = message.text;
          const toolParts = message.toolParts;
          const renderedToolParts = toolParts
            .map((part: any, i: number) => renderToolPart(part, i))
            .filter(Boolean) as ReactNode[];
          const hasToolParts = renderedToolParts.length > 0;
          const showToolsFirst = message.role === "assistant" && hasToolParts;

          return (
            <div key={message.id} className="space-y-4 animate-[fade-up_0.35s_ease]">
              {showToolsFirst && (
                <div className="flex justify-start">
                  <div className="w-full max-w-[92%] space-y-3">
                    {!text && message.role === "assistant" && (
                      <div className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
                        Results
                      </div>
                    )}
                    {renderedToolParts}
                  </div>
                </div>
              )}

              {text && (
                <div
                  className={`flex ${
                    message.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[80%] rounded-2xl px-5 py-4 text-[17px] leading-relaxed ${
                      message.role === "user"
                        ? "bg-[var(--foreground)] text-[var(--background)]"
                        : "bg-[var(--surface)] border border-[var(--border)]"
                    }`}
                  >
                    {message.role === "assistant" ? (
                      <ReactMarkdown
                        remarkPlugins={[remarkGfm]}
                        components={markdownComponents as any}
                      >
                        {text}
                      </ReactMarkdown>
                    ) : (
                      <div className="whitespace-pre-wrap">{text}</div>
                    )}
                  </div>
                </div>
              )}

              {!showToolsFirst && hasToolParts && (
                <div className="flex justify-start">
                  <div className="w-full max-w-[92%] space-y-3">
                    {!text && message.role === "assistant" && (
                      <div className="text-xs uppercase tracking-[0.2em] text-[var(--muted)]">
                        Results
                      </div>
                    )}
                    {renderedToolParts}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Loading indicator */}
        {isLoading && messages[messages.length - 1]?.role === "user" && (
          <div className="flex justify-start">
            <div className="bg-[var(--surface-soft)] border border-[var(--border)] rounded-2xl px-4 py-3">
              <div className="flex items-center gap-2">
                <div className="animate-bounce">🤔</div>
                <span className="text-sm text-[var(--muted)]">Thinking...</span>
              </div>
            </div>
          </div>
        )}

        {/* Error display */}
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl text-red-600 text-sm">
            Error: {error.message}
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submitText(draft);
        }}
        className="flex flex-wrap gap-3 px-4 sm:px-6 py-5 border-t border-[var(--border)] bg-[var(--surface)]"
      >
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask about your emails..."
          className="flex-1 min-w-[220px] px-5 py-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-[17px] text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:ring-2 focus:ring-[var(--foreground)] focus:border-transparent"
          disabled={isLoading}
        />
        <button
          type="submit"
          disabled={isLoading || !draft.trim()}
          className="px-6 py-3 bg-[var(--foreground)] text-[var(--background)] rounded-2xl font-medium hover:bg-[var(--primary-hover)] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isLoading ? "..." : "Send"}
        </button>
      </form>
    </section>
  );
}
