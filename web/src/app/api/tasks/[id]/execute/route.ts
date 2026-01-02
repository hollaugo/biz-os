/**
 * Task Execution API
 *
 * POST /api/tasks/[id]/execute
 *
 * Executes an approved task (sends the email reply via MCP)
 */

import { createMCPClient } from '@ai-sdk/mcp';
import { auth0 } from '@/lib/auth0';
import { getMcpAccessTokenForAuth0Sub, getEmailMcpUrl } from '@/lib/mcp-auth';
import { getTaskById, updateTask } from '@/lib/tasks';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  const { id } = await params;
  const requestId = Math.random().toString(36).slice(2, 8);

  try {
    console.log(`[TaskExecute:${requestId}] Executing task ${id}`);

    // Check authentication
    let session = null;
    try {
      session = await auth0.getSession();
    } catch (e) {
      console.error('[TaskExecute] getSession error:', e);
      session = null;
    }

    if (!session?.user?.sub) {
      return Response.json({ error: 'unauthorized' }, { status: 401 });
    }

    const userSub = session.user.sub;

    // Get MCP access token
    const mcpAccessToken = await getMcpAccessTokenForAuth0Sub(userSub);
    if (!mcpAccessToken) {
      return Response.json(
        {
          error: 'mcp_auth_required',
          message: 'Please connect to the Email MCP server first',
        },
        { status: 401 }
      );
    }

    // Get the task
    const task = await getTaskById(id);
    if (!task) {
      return Response.json({ error: 'not_found' }, { status: 404 });
    }

    // Verify task can be executed (pending, approved, or failed for retry)
    if (task.status === 'completed' || task.status === 'rejected') {
      return Response.json(
        { error: 'invalid_status', message: `Cannot execute task with status: ${task.status}` },
        { status: 400 }
      );
    }

    // Get email details from metadata
    const { email_id, suggested_reply, from_email, subject } = task.metadata;
    if (!email_id || !suggested_reply) {
      return Response.json(
        { error: 'missing_metadata', message: 'Task is missing required email metadata' },
        { status: 400 }
      );
    }

    let mcpClient: Awaited<ReturnType<typeof createMCPClient>> | null = null;

    try {
      // Create MCP client
      mcpClient = await createMCPClient({
        transport: {
          type: 'http',
          url: getEmailMcpUrl(),
          headers: { Authorization: `Bearer ${mcpAccessToken}` },
        },
      });

      const tools = await mcpClient.tools();

      // First, create a draft with our suggested reply
      console.log(`[TaskExecute:${requestId}] Creating draft for email ${email_id}`);

      const createDraftTool = tools['create-draft'];
      if (!createDraftTool) {
        throw new Error('create-draft tool not available');
      }

      const draftResult = await createDraftTool.execute({
        email_id,
        body_text: suggested_reply,
      }, { toolCallId: `draft-${requestId}`, messages: [] });

      // Debug: log the raw result
      console.log(`[TaskExecute:${requestId}] Draft result:`, JSON.stringify(draftResult, null, 2));

      // MCP returns structuredContent with draft object
      type DraftResponse = { structuredContent?: { draft?: { id?: string } }; draft?: { id?: string } };
      const draftData = (draftResult as DraftResponse)?.structuredContent?.draft
        || (draftResult as DraftResponse)?.draft;
      const draftId = draftData?.id;

      if (!draftId) {
        throw new Error('Failed to create draft - no draft ID returned');
      }

      // Now send the draft
      console.log(`[TaskExecute:${requestId}] Sending draft ${draftId}`);

      const sendReplyTool = tools['send-reply'];
      if (!sendReplyTool) {
        throw new Error('send-reply tool not available');
      }

      const sendResult = await sendReplyTool.execute({
        draft_id: draftId,
      }, { toolCallId: `send-${requestId}`, messages: [] });

      // Debug: log the raw result
      console.log(`[TaskExecute:${requestId}] Send result:`, JSON.stringify(sendResult, null, 2));

      type SendResponse = { structuredContent?: { status?: string; gmail_message_id?: string; sent_at?: string }; status?: string; gmail_message_id?: string; sent_at?: string };
      const sendData = (sendResult as SendResponse)?.structuredContent || sendResult as SendResponse;

      // Update task as completed
      await updateTask(id, {
        status: 'completed',
        executed_at: new Date().toISOString(),
        execution_result: {
          draft_id: draftId,
          gmail_message_id: sendData?.gmail_message_id,
          sent_at: sendData?.sent_at || new Date().toISOString(),
          sent_to: from_email,
          subject: `Re: ${subject}`,
        },
      });

      console.log(`[TaskExecute:${requestId}] Task completed successfully`);

      return Response.json({
        success: true,
        message: 'Email sent successfully',
        result: {
          sent_to: from_email,
          subject: `Re: ${subject}`,
        },
      });

    } finally {
      if (mcpClient) {
        await mcpClient.close();
      }
    }

  } catch (error) {
    console.error(`[TaskExecute:${requestId}] Error:`, error);

    // Mark task as failed
    try {
      await updateTask(id, {
        status: 'failed',
        execution_result: {
          error: String(error),
          failed_at: new Date().toISOString(),
        },
      });
    } catch {
      // Ignore update error
    }

    return Response.json(
      { error: 'execution_failed', message: 'Failed to send email' },
      { status: 500 }
    );
  }
}
