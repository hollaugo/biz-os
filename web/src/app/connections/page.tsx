"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import Link from "next/link";

interface Connection {
  id: string;
  name: string;
  provider: string;
  connected: boolean;
  connectedAt?: string;
  email?: string;
}

interface McpStatus {
  connected: boolean;
  expiresAt?: string | null;
  expired?: boolean;
}

// Integration configuration
const INTEGRATIONS = {
  communication: [
    {
      id: "gmail",
      name: "Gmail",
      description: "Read, classify, and respond to emails with AI assistance",
      icon: (
        <svg viewBox="0 0 24 24" className="w-8 h-8">
          <path
            fill="#EA4335"
            d="M24 5.457v13.909c0 .904-.732 1.636-1.636 1.636h-3.819V11.73L12 16.64l-6.545-4.91v9.273H1.636A1.636 1.636 0 0 1 0 19.366V5.457c0-2.023 2.309-3.178 3.927-1.964L5.455 4.64 12 9.548l6.545-4.91 1.528-1.145C21.69 2.28 24 3.434 24 5.457z"
          />
        </svg>
      ),
      comingSoon: false,
    },
    {
      id: "slack",
      name: "Slack",
      description: "Get notified and manage tasks from Slack",
      icon: (
        <svg viewBox="0 0 24 24" className="w-8 h-8">
          <path fill="#E01E5A" d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52zM6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313zM8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834zM8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312zM18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834zM17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312zM15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52zM15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z"/>
        </svg>
      ),
      comingSoon: true,
    },
  ],
  scheduling: [
    {
      id: "calendar",
      name: "Google Calendar",
      description: "Sync meetings and schedule appointments automatically",
      icon: (
        <svg viewBox="0 0 24 24" className="w-8 h-8">
          <path fill="#4285F4" d="M19.5 3.75h-15A2.25 2.25 0 0 0 2.25 6v13.5a2.25 2.25 0 0 0 2.25 2.25h15a2.25 2.25 0 0 0 2.25-2.25V6a2.25 2.25 0 0 0-2.25-2.25zM6.75 2.25v3M17.25 2.25v3M2.25 9h19.5"/>
          <rect x="6" y="11" width="3" height="3" fill="#EA4335"/>
          <rect x="10.5" y="11" width="3" height="3" fill="#FBBC04"/>
          <rect x="15" y="11" width="3" height="3" fill="#34A853"/>
          <rect x="6" y="15.5" width="3" height="3" fill="#4285F4"/>
        </svg>
      ),
      comingSoon: true,
    },
  ],
  ecommerce: [
    {
      id: "shopify",
      name: "Shopify",
      description: "Manage orders, inventory, and customer inquiries",
      icon: (
        <svg viewBox="0 0 24 24" className="w-8 h-8">
          <path fill="#96BF48" d="M15.337 3.424c-.024-.148-.147-.222-.247-.234-.1-.012-2.093-.155-2.093-.155s-1.39-1.377-1.54-1.54c-.148-.159-.437-.111-.549-.074-.017.005-.3.093-.764.237a5.8 5.8 0 0 0-.358-1.025C9.297.083 8.617 0 8.106 0 8.088 0 8.07 0 8.05.002 7.972-.01 7.892.002 7.815.037c-.88.4-1.265 2.003-1.414 3.02a47.313 47.313 0 0 0-1.846.571c-.558.173-.574.19-.647.718-.058.41-1.532 11.79-1.532 11.79L14.55 18l6.582-1.42s-2.857-12.94-2.88-13.088c-.025-.148-.124-.234-.223-.246l-.692-.076V3.17l-2-.254v.508zM11.627 4.76l-.987.306c0-.012 0-.025-.002-.037a6.18 6.18 0 0 0-.358-1.693l.86.087c.173.49.35 1.09.487 1.337zM10.162 3.32c.123.42.271 1.014.37 1.628l-1.804.558c.173-.904.498-1.687.86-2.156a.864.864 0 0 1 .574-.03zm-.648-.792c.099 0 .198.025.297.074-.515.608-.964 1.559-1.165 2.632l-1.39.43c.29-1.41 1.384-3.099 2.258-3.136z"/>
          <path fill="#5E8E3E" d="M15.09 3.19c-.1-.012-2.093-.155-2.093-.155s-1.39-1.377-1.54-1.54a.307.307 0 0 0-.172-.098L9.874 18l6.676-1.445s-2.858-12.94-2.881-13.088c-.024-.148-.136-.234-.235-.246l-.344-.03z"/>
          <path fill="#FFF" d="M9.38 8.088l-.81 3.027s-.712-.38-1.575-.38c-1.277 0-1.34.8-1.34 1.002 0 1.1 2.87 1.52 2.87 4.093 0 2.024-1.283 3.326-3.015 3.326-2.08 0-3.143-1.294-3.143-1.294l.556-1.84s1.092.937 2.014.937c.6 0 .847-.474.847-.82 0-1.434-2.356-1.497-2.356-3.854 0-1.984 1.42-3.904 4.293-3.904.94 0 1.66.27 1.66.27z"/>
        </svg>
      ),
      comingSoon: true,
    },
  ],
  social: [
    {
      id: "youtube",
      name: "YouTube",
      description: "Manage comments and engage with your audience",
      icon: (
        <svg viewBox="0 0 24 24" className="w-8 h-8">
          <path fill="#FF0000" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
        </svg>
      ),
      comingSoon: true,
    },
    {
      id: "instagram",
      name: "Instagram",
      description: "Schedule posts and respond to DMs",
      icon: (
        <svg viewBox="0 0 24 24" className="w-8 h-8">
          <defs>
            <linearGradient id="instagram-gradient" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FFDC80"/>
              <stop offset="50%" stopColor="#F56040"/>
              <stop offset="100%" stopColor="#833AB4"/>
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="20" height="20" rx="5" fill="url(#instagram-gradient)"/>
          <circle cx="12" cy="12" r="4" fill="none" stroke="#FFF" strokeWidth="2"/>
          <circle cx="17.5" cy="6.5" r="1.5" fill="#FFF"/>
        </svg>
      ),
      comingSoon: true,
    },
    {
      id: "discord",
      name: "Discord",
      description: "Connect with your community and manage notifications",
      icon: (
        <svg viewBox="0 0 24 24" className="w-8 h-8">
          <path fill="#5865F2" d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
        </svg>
      ),
      comingSoon: true,
    },
  ],
};

export default function SettingsPage() {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState<string | null>(null);
  const [disconnecting, setDisconnecting] = useState<string | null>(null);
  const [mcpStatus, setMcpStatus] = useState<McpStatus | null>(null);

  useEffect(() => {
    fetchConnections();
  }, []);

  async function fetchConnections() {
    try {
      const [connectionsRes, mcpRes] = await Promise.all([
        fetch("/api/connections"),
        fetch("/api/mcp/status"),
      ]);

      if (connectionsRes.ok) {
        const data = await connectionsRes.json();
        setConnections(data.connections);
      }

      if (mcpRes.ok) {
        const data = await mcpRes.json();
        setMcpStatus(data);
      }
    } catch (error) {
      console.error("Failed to fetch connections:", error);
    } finally {
      setLoading(false);
    }
  }

  async function handleConnect(provider: string) {
    setConnecting(provider);
    window.location.href = `/api/connections/${provider}/authorize`;
  }

  function handleMcpAuthorize() {
    window.location.href = "/api/mcp/authorize";
  }

  async function handleDisconnect(provider: string) {
    try {
      setDisconnecting(provider);
      const res = await fetch(`/api/connections/${provider}`, {
        method: "DELETE",
      });
      if (res.ok) {
        fetchConnections();
      }
    } catch (error) {
      console.error("Failed to disconnect:", error);
    } finally {
      setDisconnecting(null);
    }
  }

  async function handleMcpDisconnect() {
    try {
      setDisconnecting("mcp");
      const res = await fetch("/api/mcp/disconnect", { method: "DELETE" });
      if (res.ok) {
        fetchConnections();
      }
    } catch (error) {
      console.error("Failed to disconnect MCP:", error);
    } finally {
      setDisconnecting(null);
    }
  }

  const isConnected = (provider: string) =>
    connections.find((c) => c.provider === provider)?.connected;

  const getConnectionEmail = (provider: string) =>
    connections.find((c) => c.provider === provider)?.email;

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)] flex items-center justify-center">
        <div className="animate-pulse">Loading settings...</div>
      </div>
    );
  }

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
            <span className="text-[var(--foreground)] font-medium">Settings</span>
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
          <h1 className="text-3xl font-bold">Settings</h1>
          <p className="text-[var(--muted)] mt-2">
            Connect your tools to automate your business
          </p>
        </div>

        {/* Communication Section */}
        <section className="mb-8">
          <h2 className="text-sm uppercase tracking-[0.12em] text-[var(--muted)] mb-3">
            Communication
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            {INTEGRATIONS.communication.map((integration) => (
              <IntegrationCard
                key={integration.id}
                integration={integration}
                isConnected={isConnected(integration.id)}
                email={getConnectionEmail(integration.id)}
                connecting={connecting === integration.id}
                disconnecting={disconnecting === integration.id}
                onConnect={() => handleConnect(integration.id)}
                onDisconnect={() => handleDisconnect(integration.id)}
              />
            ))}
          </div>
        </section>

        {/* Scheduling Section */}
        <section className="mb-8">
          <h2 className="text-sm uppercase tracking-[0.12em] text-[var(--muted)] mb-3">
            Scheduling
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            {INTEGRATIONS.scheduling.map((integration) => (
              <IntegrationCard
                key={integration.id}
                integration={integration}
                isConnected={false}
                connecting={false}
                disconnecting={false}
                onConnect={() => {}}
                onDisconnect={() => {}}
              />
            ))}
          </div>
        </section>

        {/* E-Commerce Section */}
        <section className="mb-8">
          <h2 className="text-sm uppercase tracking-[0.12em] text-[var(--muted)] mb-3">
            E-Commerce
          </h2>
          <div className="grid md:grid-cols-2 gap-4">
            {INTEGRATIONS.ecommerce.map((integration) => (
              <IntegrationCard
                key={integration.id}
                integration={integration}
                isConnected={false}
                connecting={false}
                disconnecting={false}
                onConnect={() => {}}
                onDisconnect={() => {}}
              />
            ))}
          </div>
        </section>

        {/* Social & Content Section */}
        <section className="mb-8">
          <h2 className="text-sm uppercase tracking-[0.12em] text-[var(--muted)] mb-3">
            Social & Content
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            {INTEGRATIONS.social.map((integration) => (
              <IntegrationCard
                key={integration.id}
                integration={integration}
                isConnected={false}
                connecting={false}
                disconnecting={false}
                onConnect={() => {}}
                onDisconnect={() => {}}
              />
            ))}
          </div>
        </section>

        {/* Agent Authorization Section */}
        <section className="mb-8">
          <h2 className="text-sm uppercase tracking-[0.12em] text-[var(--muted)] mb-3">
            Agent Authorization
          </h2>
          <div className="bg-[var(--surface)] rounded-xl border border-[var(--border)] p-6">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-semibold">Email MCP Access</h3>
                <p className="text-[var(--muted)] text-sm mt-1">
                  Authorize the agent to call the Email MCP tools on your behalf
                </p>
              </div>

              <div className="text-right">
                {mcpStatus?.connected ? (
                  <div>
                    <div className="flex items-center gap-2 text-[var(--foreground)] mb-2">
                      <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                        <path
                          fillRule="evenodd"
                          d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                          clipRule="evenodd"
                        />
                      </svg>
                      <span className="text-sm font-medium">Authorized</span>
                    </div>
                    {mcpStatus.expiresAt && (
                      <p className="text-[var(--muted)] text-xs mb-2">
                        Expires {new Date(mcpStatus.expiresAt).toLocaleString()}
                      </p>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleMcpDisconnect}
                      disabled={disconnecting === "mcp"}
                      className="border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--surface-soft)]"
                    >
                      {disconnecting === "mcp" ? "Disconnecting..." : "Disconnect"}
                    </Button>
                  </div>
                ) : (
                  <Button
                    onClick={handleMcpAuthorize}
                    className="bg-[var(--foreground)] text-[var(--background)] hover:bg-[var(--primary-hover)]"
                  >
                    Authorize MCP
                  </Button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Info Box */}
        <div className="bg-[var(--surface-soft)] rounded-lg border border-[var(--border)] p-4">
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
                Your data is secure
              </p>
              <p>
                We use OAuth 2.0 and Auth0 Token Vault to securely access your
                accounts. Your credentials are never stored directly. You can
                disconnect at any time.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface IntegrationCardProps {
  integration: {
    id: string;
    name: string;
    description: string;
    icon: React.ReactNode;
    comingSoon: boolean;
  };
  isConnected?: boolean;
  email?: string;
  connecting: boolean;
  disconnecting: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}

function IntegrationCard({
  integration,
  isConnected,
  email,
  connecting,
  disconnecting,
  onConnect,
  onDisconnect,
}: IntegrationCardProps) {
  return (
    <div
      className={`bg-[var(--surface)] rounded-xl border border-[var(--border)] p-5 ${
        integration.comingSoon ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 bg-[var(--surface-soft)] border border-[var(--border)] rounded-lg flex items-center justify-center flex-shrink-0">
          {integration.icon}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold">{integration.name}</h3>
            {integration.comingSoon && (
              <span className="px-2 py-0.5 text-xs rounded-full bg-[var(--surface-soft)] text-[var(--muted)]">
                Coming Soon
              </span>
            )}
          </div>
          <p className="text-[var(--muted)] text-sm mt-1">
            {integration.description}
          </p>

          {!integration.comingSoon && (
            <div className="mt-3">
              {isConnected ? (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-sm">
                    <svg className="w-4 h-4 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                      <path
                        fillRule="evenodd"
                        d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                        clipRule="evenodd"
                      />
                    </svg>
                    <span className="text-[var(--muted)]">{email || "Connected"}</span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onDisconnect}
                    disabled={disconnecting}
                    className="border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--surface-soft)]"
                  >
                    {disconnecting ? "..." : "Disconnect"}
                  </Button>
                </div>
              ) : (
                <Button
                  onClick={onConnect}
                  disabled={connecting}
                  size="sm"
                  className="bg-[var(--foreground)] text-[var(--background)] hover:bg-[var(--primary-hover)]"
                >
                  {connecting ? "Connecting..." : "Connect"}
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
