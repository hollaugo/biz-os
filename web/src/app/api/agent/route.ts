/**
 * Email Agent API Route
 * 
 * Uses AI SDK 6 + MCP tools to create an email assistant.
 */

import { ToolLoopAgent, createAgentUIStreamResponse, stepCountIs } from "ai";
import { openai } from "@ai-sdk/openai";
import { createMCPClient } from "@ai-sdk/mcp";
import { auth0 } from "@/lib/auth0";
import { getEmailMcpUrl, getMcpAccessTokenForAuth0Sub } from "@/lib/mcp-auth";

// System prompt for the email agent
const SYSTEM_PROMPT = `You are an intelligent email assistant for Biz-in-a-Box. You help users manage their inbox efficiently.

## Your Capabilities:
- List and read emails from Gmail
- Classify emails into Lead, Support, or Vendor Communications
- Draft replies and save/send them via Gmail tools

## Guidelines:
1. When asked about emails, first use the MCP tool 'list-emails' to fetch them
2. Use only these MCP tools: list-emails, get-email, create-draft, save-draft, send-reply
3. Do NOT use classify-email or generate-reply; classification and drafting are done by you
4. Analyze each email's content to classify it into Lead, Support, or Vendor Communications
5. For replies, write a professional draft and then call create-draft (and save-draft if asked)
6. Always ask for explicit confirmation before calling send-reply (destructive)
7. Always provide a short, clear written response after tool results
8. Be concise but thorough in your analysis
9. When classifying, explain your reasoning briefly

## Classification Categories:
- Lead: Sales inquiries, demos, pricing, or new opportunities
- Support: Product issues, help requests, bugs, or how-to questions
- Vendor Communications: Invoices, renewals, contracts, receipts, vendor updates

## Response Format:
After using tools, always respond with:
- A 1-2 sentence summary
- A "Triage" list (email → category)
- "Suggested follow-ups" with draft-ready next actions
Never stop after tool calls only.`;

export async function POST(request: Request) {
  const requestId = Math.random().toString(36).slice(2, 8);
  const startedAt = Date.now();

  try {
    console.log(`[Agent API:${requestId}] start`);

    // Check authentication
    let session = null;
    try {
      session = await auth0.getSession();
    } catch (e) {
      // If cookies are corrupted (JWEInvalid), treat as unauthenticated
      console.error("[Agent API] getSession error:", e);
      session = null;
    }
    if (!session) {
      console.warn(`[Agent API:${requestId}] unauthorized`);
      return new Response("Unauthorized", { status: 401 });
    }

    const userSub = session.user?.sub || "unknown";
    const userHint = userSub.length > 6 ? userSub.slice(-6) : userSub;
    console.log(`[Agent API:${requestId}] session ok user=***${userHint}`);

    const mcpAccessToken = await getMcpAccessTokenForAuth0Sub(userSub);
    if (!mcpAccessToken) {
      console.warn(`[Agent API:${requestId}] missing MCP token`);
      return new Response(
        JSON.stringify({
          error: "mcp_auth_required",
          message: "MCP access token missing. Connect the MCP server first.",
          hint: {
            authorizeUrl: "/api/mcp/authorize",
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch (e) {
      console.error(`[Agent API:${requestId}] invalid JSON`, e);
      return new Response(
        JSON.stringify({ error: "invalid_json" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", "X-Request-Id": requestId },
        }
      );
    }

    const messages = Array.isArray((body as { messages?: unknown }).messages)
      ? (body as { messages: any[] }).messages
      : null;
    if (!messages) {
      console.warn(`[Agent API:${requestId}] invalid messages payload`);
      return new Response(
        JSON.stringify({ error: "invalid_messages" }),
        {
          status: 400,
          headers: { "Content-Type": "application/json", "X-Request-Id": requestId },
        }
      );
    }

    const lastUser = [...messages].reverse().find((message) => {
      return typeof message === "object" && message !== null && "role" in message
        ? (message as { role?: string }).role === "user"
        : false;
    }) as { content?: unknown; parts?: unknown } | undefined;

    const lastUserText =
      typeof lastUser?.content === "string" ? lastUser.content : "";
    const lastUserParts = lastUser && Array.isArray(lastUser.parts)
      ? lastUser.parts
      : null;
    const lastUserPartsCount = lastUserParts ? lastUserParts.length : 0;
    const lastUserSnippet = lastUserText.replace(/\s+/g, " ").slice(0, 120);

    console.log(
      `[Agent API:${requestId}] messages=${messages.length} lastUserTextLen=${lastUserText.length} lastUserParts=${lastUserPartsCount} snippet="${lastUserSnippet}"`
    );

    let mcpClient:
      | Awaited<ReturnType<typeof createMCPClient>>
      | undefined;
    try {
      mcpClient = await createMCPClient({
        transport: {
          type: "http",
          url: getEmailMcpUrl(),
          headers: { Authorization: `Bearer ${mcpAccessToken}` },
        },
      });
    } catch (e) {
      console.error("[Agent API] Failed to create MCP client:", e);
      return new Response(
        JSON.stringify({
          error: "mcp_client_init_failed",
          message: "Failed to initialize MCP client. Check EMAIL_MCP_URL.",
        }),
        { status: 502, headers: { "Content-Type": "application/json" } },
      );
    }

    let tools;
    try {
      tools = await mcpClient.tools();
    } catch (e: any) {
      const msg = String(e?.message || e);
      console.error("[Agent API] Failed to load MCP tools:", e);

      return new Response(
        JSON.stringify({
          error: "mcp_tools_load_failed",
          message: "Failed to load tools from the MCP server.",
          details: msg,
        }),
        { status: 502, headers: { "Content-Type": "application/json" } },
      );
    }

    const allowedToolNames = new Set([
      "list-emails",
      "get-email",
      "create-draft",
      "save-draft",
      "send-reply",
    ]);
    const filteredTools = Object.fromEntries(
      Object.entries(tools).filter(([name]) => allowedToolNames.has(name))
    );

    const agent = new ToolLoopAgent({
      model: openai("gpt-5.2"),
      tools: filteredTools,
      instructions: SYSTEM_PROMPT,
      stopWhen: stepCountIs(8),
      onStepFinish: (step) => {
        console.log(
          `[Agent API:${requestId}] step completed reason=${step.finishReason} textLen=${step.text.length}`
        );
      },
      onFinish: async (event) => {
        const usage = event.totalUsage as { promptTokens?: number; completionTokens?: number; totalTokens?: number } | undefined;
        const usageInfo = usage
          ? `prompt=${usage.promptTokens ?? 0} completion=${usage.completionTokens ?? 0} total=${usage.totalTokens ?? 0}`
          : "usage=unknown";

        console.log(
          `[Agent API:${requestId}] finished reason=${event.finishReason} textLen=${event.text.length} ${usageInfo} elapsedMs=${Date.now() - startedAt}`
        );
        await mcpClient?.close();
      },
    });

    const uiMessages = messages.map((message) => {
      if (Array.isArray((message as { parts?: unknown }).parts)) {
        return message;
      }
      const content =
        typeof (message as { content?: unknown }).content === "string"
          ? (message as { content: string }).content
          : "";
      return {
        ...message,
        parts: content ? [{ type: "text", text: content }] : [],
      };
    });

    const response = await createAgentUIStreamResponse({
      agent,
      uiMessages,
      headers: { "X-Request-Id": requestId },
    });

    console.log(`[Agent API:${requestId}] first chunk received`);
    return response;
  } catch (error) {
    console.error("[Agent API] Error:", error);
    return new Response(
      JSON.stringify({ error: "Failed to process request" }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
          "X-Request-Id": requestId,
        },
      }
    );
  }
}
