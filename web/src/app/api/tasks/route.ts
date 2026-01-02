/**
 * Tasks API
 *
 * GET /api/tasks - List tasks for current user
 * POST /api/tasks - Create a new task (internal use)
 */

import { auth0 } from '@/lib/auth0';
import { getTasksForUser, createTask, getPendingTaskCount, type TaskStatus, type AgentType, type CreateTaskInput } from '@/lib/tasks';

export async function GET(request: Request) {
  try {
    // Check authentication
    let session = null;
    try {
      session = await auth0.getSession();
    } catch (e) {
      console.error('[Tasks API] getSession error:', e);
      session = null;
    }

    if (!session?.user?.sub) {
      return Response.json(
        { error: 'unauthorized' },
        { status: 401 }
      );
    }

    const userSub = session.user.sub;

    // Parse query params
    const url = new URL(request.url);
    const statusParam = url.searchParams.get('status') as TaskStatus | null;
    const agentTypeParam = url.searchParams.get('agent_type') as AgentType | null;

    // Fetch tasks
    const tasks = await getTasksForUser(userSub, statusParam || undefined, agentTypeParam || undefined);
    const pendingCount = await getPendingTaskCount(userSub);

    return Response.json({
      tasks,
      pending_count: pendingCount,
    });

  } catch (error) {
    console.error('[Tasks API] GET error:', error);
    return Response.json(
      { error: 'fetch_failed', message: 'Failed to fetch tasks' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    // Check authentication
    let session = null;
    try {
      session = await auth0.getSession();
    } catch (e) {
      console.error('[Tasks API] getSession error:', e);
      session = null;
    }

    if (!session?.user?.sub) {
      return Response.json(
        { error: 'unauthorized' },
        { status: 401 }
      );
    }

    const userSub = session.user.sub;

    // Parse body
    let body: CreateTaskInput;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: 'invalid_json' },
        { status: 400 }
      );
    }

    // Validate required fields
    if (!body.title || !body.agent_type || !body.metadata) {
      return Response.json(
        { error: 'missing_fields', message: 'title, agent_type, and metadata are required' },
        { status: 400 }
      );
    }

    // Create task
    const task = await createTask(userSub, body);

    if (!task) {
      return Response.json(
        { error: 'create_failed', message: 'Failed to create task' },
        { status: 500 }
      );
    }

    return Response.json({ task }, { status: 201 });

  } catch (error) {
    console.error('[Tasks API] POST error:', error);
    return Response.json(
      { error: 'create_failed', message: 'Failed to create task' },
      { status: 500 }
    );
  }
}
