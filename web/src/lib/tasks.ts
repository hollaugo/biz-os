/**
 * Tasks Supabase CRUD helpers
 * Follows the same REST API pattern as supabase-admin.ts
 */

export type TaskStatus = 'pending' | 'approved' | 'rejected' | 'completed' | 'failed';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
export type AgentType = 'email_concierge';
export type EmailCategory = 'lead' | 'vendor' | 'support' | 'other';

export interface EmailTaskMetadata {
  email_id: string;
  from_email: string;
  from_name: string;
  subject: string;
  snippet: string;
  category: EmailCategory;
  suggested_reply: string;
}

export interface Task {
  id: string;
  user_id: string;
  agent_type: AgentType;
  status: TaskStatus;
  priority: TaskPriority;
  title: string;
  description: string | null;
  metadata: EmailTaskMetadata;
  executed_at: string | null;
  execution_result: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface CreateTaskInput {
  agent_type: AgentType;
  priority?: TaskPriority;
  title: string;
  description?: string;
  metadata: EmailTaskMetadata;
}

function getSupabaseConfig() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn("[Tasks] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
    return null;
  }

  const trimmedUrl = supabaseUrl.endsWith("/")
    ? supabaseUrl.slice(0, -1)
    : supabaseUrl;

  return { url: trimmedUrl, key: serviceRoleKey };
}

async function getUserIdByAuth0Sub(auth0Sub: string): Promise<string | null> {
  const config = getSupabaseConfig();
  if (!config) return null;

  try {
    const res = await fetch(
      `${config.url}/rest/v1/users?auth0_sub=eq.${encodeURIComponent(auth0Sub)}&select=id`,
      {
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${config.key}`,
        },
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      return data[0].id as string;
    }
  } catch (error) {
    console.error("[Tasks] User lookup error:", error);
  }

  return null;
}

/**
 * Create a new task for a user
 */
export async function createTask(
  auth0Sub: string,
  input: CreateTaskInput
): Promise<Task | null> {
  const config = getSupabaseConfig();
  if (!config) return null;

  const userId = await getUserIdByAuth0Sub(auth0Sub);
  if (!userId) {
    console.warn("[Tasks] Could not resolve user id for task creation");
    return null;
  }

  const payload = {
    user_id: userId,
    agent_type: input.agent_type,
    priority: input.priority || 'medium',
    title: input.title,
    description: input.description || null,
    metadata: input.metadata,
  };

  try {
    const res = await fetch(`${config.url}/rest/v1/tasks`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        Prefer: "return=representation",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const text = await res.text();
      console.error(`[Tasks] Create failed: ${res.status} ${text}`);
      return null;
    }

    const data = await res.json();
    return Array.isArray(data) && data.length > 0 ? data[0] : null;
  } catch (error) {
    console.error("[Tasks] Create error:", error);
    return null;
  }
}

/**
 * Get all tasks for a user, optionally filtered by status and agent_type
 */
export async function getTasksForUser(
  auth0Sub: string,
  status?: TaskStatus,
  agentType?: AgentType
): Promise<Task[]> {
  const config = getSupabaseConfig();
  if (!config) return [];

  const userId = await getUserIdByAuth0Sub(auth0Sub);
  if (!userId) return [];

  let url = `${config.url}/rest/v1/tasks?user_id=eq.${encodeURIComponent(userId)}&order=created_at.desc`;
  if (status) {
    url += `&status=eq.${encodeURIComponent(status)}`;
  }
  if (agentType) {
    url += `&agent_type=eq.${encodeURIComponent(agentType)}`;
  }

  try {
    const res = await fetch(url, {
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
      },
    });

    if (!res.ok) {
      const text = await res.text();
      console.error(`[Tasks] Fetch failed: ${res.status} ${text}`);
      return [];
    }

    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error("[Tasks] Fetch error:", error);
    return [];
  }
}

/**
 * Get a single task by ID
 */
export async function getTaskById(taskId: string): Promise<Task | null> {
  const config = getSupabaseConfig();
  if (!config) return null;

  try {
    const res = await fetch(
      `${config.url}/rest/v1/tasks?id=eq.${encodeURIComponent(taskId)}`,
      {
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${config.key}`,
        },
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data) && data.length > 0 ? data[0] : null;
  } catch (error) {
    console.error("[Tasks] Get by ID error:", error);
    return null;
  }
}

/**
 * Update a task (status, metadata, execution result)
 */
export async function updateTask(
  taskId: string,
  updates: Partial<Pick<Task, 'status' | 'metadata' | 'executed_at' | 'execution_result'>>
): Promise<Task | null> {
  const config = getSupabaseConfig();
  if (!config) return null;

  try {
    const res = await fetch(
      `${config.url}/rest/v1/tasks?id=eq.${encodeURIComponent(taskId)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          apikey: config.key,
          Authorization: `Bearer ${config.key}`,
          Prefer: "return=representation",
        },
        body: JSON.stringify(updates),
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(`[Tasks] Update failed: ${res.status} ${text}`);
      return null;
    }

    const data = await res.json();
    return Array.isArray(data) && data.length > 0 ? data[0] : null;
  } catch (error) {
    console.error("[Tasks] Update error:", error);
    return null;
  }
}

/**
 * Delete a task
 */
export async function deleteTask(taskId: string): Promise<boolean> {
  const config = getSupabaseConfig();
  if (!config) return false;

  try {
    const res = await fetch(
      `${config.url}/rest/v1/tasks?id=eq.${encodeURIComponent(taskId)}`,
      {
        method: "DELETE",
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${config.key}`,
        },
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(`[Tasks] Delete failed: ${res.status} ${text}`);
      return false;
    }

    return true;
  } catch (error) {
    console.error("[Tasks] Delete error:", error);
    return false;
  }
}

/**
 * Get count of pending tasks for a user (for badge display)
 */
export async function getPendingTaskCount(auth0Sub: string): Promise<number> {
  const config = getSupabaseConfig();
  if (!config) return 0;

  const userId = await getUserIdByAuth0Sub(auth0Sub);
  if (!userId) return 0;

  try {
    const res = await fetch(
      `${config.url}/rest/v1/tasks?user_id=eq.${encodeURIComponent(userId)}&status=eq.pending&select=id`,
      {
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${config.key}`,
          Prefer: "count=exact",
        },
      }
    );

    if (!res.ok) return 0;

    const countHeader = res.headers.get("content-range");
    if (countHeader) {
      const match = countHeader.match(/\/(\d+)$/);
      if (match) return parseInt(match[1], 10);
    }

    const data = await res.json();
    return Array.isArray(data) ? data.length : 0;
  } catch (error) {
    console.error("[Tasks] Count error:", error);
    return 0;
  }
}
