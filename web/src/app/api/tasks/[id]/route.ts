/**
 * Single Task API
 *
 * GET /api/tasks/[id] - Get task details
 * PATCH /api/tasks/[id] - Update task (status, metadata)
 * DELETE /api/tasks/[id] - Delete/reject task
 */

import { auth0 } from '@/lib/auth0';
import { getTaskById, updateTask, deleteTask } from '@/lib/tasks';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params;

    // Check authentication
    let session = null;
    try {
      session = await auth0.getSession();
    } catch (e) {
      console.error('[Task API] getSession error:', e);
      session = null;
    }

    if (!session?.user?.sub) {
      return Response.json({ error: 'unauthorized' }, { status: 401 });
    }

    const task = await getTaskById(id);

    if (!task) {
      return Response.json({ error: 'not_found' }, { status: 404 });
    }

    return Response.json({ task });

  } catch (error) {
    console.error('[Task API] GET error:', error);
    return Response.json(
      { error: 'fetch_failed' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params;

    // Check authentication
    let session = null;
    try {
      session = await auth0.getSession();
    } catch (e) {
      console.error('[Task API] getSession error:', e);
      session = null;
    }

    if (!session?.user?.sub) {
      return Response.json({ error: 'unauthorized' }, { status: 401 });
    }

    // Parse body
    let body: { status?: string; metadata?: Record<string, unknown> };
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: 'invalid_json' }, { status: 400 });
    }

    // Build updates
    const updates: Record<string, unknown> = {};

    if (body.status) {
      const validStatuses = ['pending', 'approved', 'rejected', 'completed', 'failed'];
      if (!validStatuses.includes(body.status)) {
        return Response.json(
          { error: 'invalid_status', message: `Status must be one of: ${validStatuses.join(', ')}` },
          { status: 400 }
        );
      }
      updates.status = body.status;
    }

    if (body.metadata) {
      // Merge with existing metadata
      const existingTask = await getTaskById(id);
      if (existingTask) {
        updates.metadata = { ...existingTask.metadata, ...body.metadata };
      }
    }

    if (Object.keys(updates).length === 0) {
      return Response.json(
        { error: 'no_updates', message: 'No valid updates provided' },
        { status: 400 }
      );
    }

    const task = await updateTask(id, updates);

    if (!task) {
      return Response.json({ error: 'update_failed' }, { status: 500 });
    }

    return Response.json({ task });

  } catch (error) {
    console.error('[Task API] PATCH error:', error);
    return Response.json(
      { error: 'update_failed' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    const { id } = await params;

    // Check authentication
    let session = null;
    try {
      session = await auth0.getSession();
    } catch (e) {
      console.error('[Task API] getSession error:', e);
      session = null;
    }

    if (!session?.user?.sub) {
      return Response.json({ error: 'unauthorized' }, { status: 401 });
    }

    const success = await deleteTask(id);

    if (!success) {
      return Response.json({ error: 'delete_failed' }, { status: 500 });
    }

    return Response.json({ success: true });

  } catch (error) {
    console.error('[Task API] DELETE error:', error);
    return Response.json(
      { error: 'delete_failed' },
      { status: 500 }
    );
  }
}
