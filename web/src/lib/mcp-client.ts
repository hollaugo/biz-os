/**
 * MCP Client - Calls the Email MCP Server
 * 
 * This is a simple HTTP client that calls tools on the MCP server.
 * In production, you'd use a proper MCP client library.
 */

const MCP_SERVER_URL = process.env.EMAIL_MCP_URL || "http://localhost:8001";

interface MCPToolResult {
  content: Array<{ type: string; text: string }>;
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

/**
 * Call a tool on the MCP server
 */
export async function callMCPTool(
  toolName: string,
  args: Record<string, unknown>,
  userSubject: string
): Promise<MCPToolResult> {
  try {
    // For now, we'll call the MCP server's tool endpoint directly
    // In production with auth, you'd pass the MCP access token
    const response = await fetch(`${MCP_SERVER_URL}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // In production, include MCP OAuth token
        // "Authorization": `Bearer ${mcpToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method: "tools/call",
        params: {
          name: toolName,
          arguments: args,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`MCP server error: ${response.status}`);
    }

    const result = await response.json();
    
    if (result.error) {
      return {
        content: [{ type: "text", text: result.error.message || "MCP tool error" }],
        isError: true,
      };
    }

    return result.result || result;
  } catch (error) {
    console.error(`[MCP Client] Error calling ${toolName}:`, error);
    return {
      content: [{ type: "text", text: `Failed to call MCP tool: ${error}` }],
      isError: true,
    };
  }
}

/**
 * List available tools from the MCP server
 */
export async function listMCPTools(): Promise<string[]> {
  try {
    const response = await fetch(`${MCP_SERVER_URL}/mcp`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: Date.now(),
        method: "tools/list",
        params: {},
      }),
    });

    if (!response.ok) {
      throw new Error(`MCP server error: ${response.status}`);
    }

    const result = await response.json();
    return result.result?.tools?.map((t: { name: string }) => t.name) || [];
  } catch (error) {
    console.error("[MCP Client] Error listing tools:", error);
    return [];
  }
}

