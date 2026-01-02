/**
 * Email Concierge Agent Trigger
 *
 * POST /api/agents/email/run
 *
 * Manually triggers the Email Concierge workflow:
 * 1. Fetches unread emails
 * 2. Classifies and routes to specialist agents
 * 3. Creates tasks with suggested replies
 */

import { auth0 } from '@/lib/auth0';
import { getMcpAccessTokenForAuth0Sub } from '@/lib/mcp-auth';
import { runEmailConcierge } from '@/lib/agents/email-concierge';

export async function POST() {
  const requestId = Math.random().toString(36).slice(2, 8);

  try {
    console.log(`[AgentRun:${requestId}] Starting Email Concierge`);

    // Check authentication
    let session = null;
    try {
      session = await auth0.getSession();
    } catch (e) {
      console.error('[AgentRun] getSession error:', e);
      session = null;
    }

    if (!session) {
      return Response.json(
        { error: 'unauthorized', message: 'Please log in to run the agent' },
        { status: 401 }
      );
    }

    const userSub = session.user?.sub;
    if (!userSub) {
      return Response.json(
        { error: 'invalid_session', message: 'Invalid session' },
        { status: 401 }
      );
    }

    // Get MCP access token
    const mcpAccessToken = await getMcpAccessTokenForAuth0Sub(userSub);
    if (!mcpAccessToken) {
      return Response.json(
        {
          error: 'mcp_auth_required',
          message: 'Please connect to the Email MCP server first',
          hint: { authorizeUrl: '/api/mcp/authorize' },
        },
        { status: 401 }
      );
    }

    // Run the Email Concierge workflow
    console.log(`[AgentRun:${requestId}] Running workflow for user ${userSub.slice(-6)}`);
    const result = await runEmailConcierge(userSub, mcpAccessToken);

    console.log(`[AgentRun:${requestId}] Complete: ${result.tasks_created} tasks created`);

    return Response.json({
      success: true,
      tasks_created: result.tasks_created,
      by_category: result.by_category,
      errors: result.errors.length > 0 ? result.errors : undefined,
    });

  } catch (error) {
    console.error(`[AgentRun:${requestId}] Error:`, error);
    return Response.json(
      { error: 'agent_error', message: 'Failed to run Email Concierge' },
      { status: 500 }
    );
  }
}
