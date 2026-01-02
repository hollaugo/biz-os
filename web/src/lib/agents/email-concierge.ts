/**
 * Email Concierge - Orchestrates the multi-agent email workflow
 *
 * Flow:
 * 1. Fetch unread emails via MCP
 * 2. Triage: AI classifies each email using structured output
 * 3. Route to specialist: AI generates reply using structured output
 * 4. Create task for human approval
 */

import { createMCPClient } from '@ai-sdk/mcp';
import { getEmailMcpUrl } from '@/lib/mcp-auth';
import { createTask, type CreateTaskInput } from '@/lib/tasks';
import { runTriageAgent } from './triage-agent';
import { runLeadAgent } from './lead-agent';
import { runVendorAgent } from './vendor-agent';
import { runSupportAgent } from './support-agent';
import type { Email, EmailConciergeResult, AgentResult } from './types';

// Process last 3 unread emails
const EMAIL_LIMIT = 3;

/**
 * Fetch unread emails via MCP list-emails tool
 */
async function fetchUnreadEmails(
  mcpClient: Awaited<ReturnType<typeof createMCPClient>>
): Promise<Email[]> {
  try {
    const tools = await mcpClient.tools();
    const listEmailsTool = tools['list-emails'];

    if (!listEmailsTool) {
      console.error('[EmailConcierge] list-emails tool not found');
      return [];
    }

    console.log(`[EmailConcierge] Fetching last ${EMAIL_LIMIT} emails...`);

    const result = await listEmailsTool.execute({
      label: 'INBOX',
      limit: EMAIL_LIMIT,
    }, { toolCallId: `list-emails-${Date.now()}`, messages: [] });

    // Debug: log the raw result structure
    console.log('[EmailConcierge] Raw tool result:', JSON.stringify(result, null, 2));

    // The MCP tool returns structuredContent with emails array
    const structured = (result as { structuredContent?: { emails?: Email[] } })?.structuredContent;
    const emails = structured?.emails || (result as { emails?: Email[] })?.emails || [];

    console.log(`[EmailConcierge] Extracted ${emails.length} emails`);
    return emails;
  } catch (error) {
    console.error('[EmailConcierge] Failed to fetch emails:', error);
    return [];
  }
}

/**
 * Create a task from an agent result
 */
async function createTaskFromResult(
  auth0Sub: string,
  result: AgentResult
): Promise<boolean> {
  const taskInput: CreateTaskInput = {
    agent_type: 'email_concierge',
    priority: result.priority,
    title: `Respond to: ${result.email.subject}`,
    description: `Email from ${result.email.from_name || result.email.from_email}`,
    metadata: {
      email_id: result.email.id,
      from_email: result.email.from_email,
      from_name: result.email.from_name || '',
      subject: result.email.subject,
      snippet: result.email.snippet || result.email.body_text?.slice(0, 200) || '',
      category: result.email.category,
      suggested_reply: result.suggested_reply,
    },
  };

  const task = await createTask(auth0Sub, taskInput);
  return task !== null;
}

/**
 * Run the Email Concierge workflow
 */
export async function runEmailConcierge(
  auth0Sub: string,
  mcpAccessToken: string
): Promise<EmailConciergeResult> {
  const result: EmailConciergeResult = {
    tasks_created: 0,
    by_category: {
      lead: 0,
      vendor: 0,
      support: 0,
    },
    errors: [],
  };

  let mcpClient: Awaited<ReturnType<typeof createMCPClient>> | null = null;

  try {
    // 1. Create MCP client to fetch emails
    console.log('[EmailConcierge] Creating MCP client...');
    mcpClient = await createMCPClient({
      transport: {
        type: 'http',
        url: getEmailMcpUrl(),
        headers: { Authorization: `Bearer ${mcpAccessToken}` },
      },
    });

    // 2. Fetch unread emails
    const emails = await fetchUnreadEmails(mcpClient);

    if (emails.length === 0) {
      console.log('[EmailConcierge] No emails found in inbox');
      return result;
    }

    console.log(`[EmailConcierge] Found ${emails.length} emails to process`);

    // 3. Run Triage Agent - AI classifies each email
    console.log('[EmailConcierge] Running Triage Agent (AI classification)...');
    const triageResult = await runTriageAgent(emails);

    // 4. Process leads with Lead Agent
    for (const email of triageResult.leads) {
      try {
        console.log(`[EmailConcierge] Processing lead: ${email.subject}`);
        const agentResult = await runLeadAgent(email);
        if (await createTaskFromResult(auth0Sub, agentResult)) {
          result.tasks_created++;
          result.by_category.lead++;
          console.log(`[EmailConcierge] Created task for lead: ${email.subject}`);
        }
      } catch (error) {
        const msg = `Failed to process lead ${email.id}: ${error}`;
        console.error(`[EmailConcierge] ${msg}`);
        result.errors.push(msg);
      }
    }

    // 5. Process vendor emails with Vendor Agent
    for (const email of triageResult.vendors) {
      try {
        console.log(`[EmailConcierge] Processing vendor email: ${email.subject}`);
        const agentResult = await runVendorAgent(email);
        if (await createTaskFromResult(auth0Sub, agentResult)) {
          result.tasks_created++;
          result.by_category.vendor++;
          console.log(`[EmailConcierge] Created task for vendor: ${email.subject}`);
        }
      } catch (error) {
        const msg = `Failed to process vendor ${email.id}: ${error}`;
        console.error(`[EmailConcierge] ${msg}`);
        result.errors.push(msg);
      }
    }

    // 6. Process support emails with Support Agent
    for (const email of triageResult.support) {
      try {
        console.log(`[EmailConcierge] Processing support email: ${email.subject}`);
        const agentResult = await runSupportAgent(email);
        if (await createTaskFromResult(auth0Sub, agentResult)) {
          result.tasks_created++;
          result.by_category.support++;
          console.log(`[EmailConcierge] Created task for support: ${email.subject}`);
        }
      } catch (error) {
        const msg = `Failed to process support ${email.id}: ${error}`;
        console.error(`[EmailConcierge] ${msg}`);
        result.errors.push(msg);
      }
    }

    // Note: 'other' category emails are skipped - they don't need responses

    console.log(
      `[EmailConcierge] Complete: ${result.tasks_created} tasks created ` +
        `(${result.by_category.lead} leads, ${result.by_category.vendor} vendor, ${result.by_category.support} support)`
    );

  } catch (error) {
    const msg = `Email Concierge error: ${error}`;
    console.error(`[EmailConcierge] ${msg}`);
    result.errors.push(msg);
  } finally {
    // Close MCP client
    if (mcpClient) {
      await mcpClient.close();
    }
  }

  return result;
}
