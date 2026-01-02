import { NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import {
  deleteMcpOAuthClientForAuth0Sub,
  deleteMcpTokensForAuth0Sub,
} from "@/lib/supabase-admin";

export async function DELETE() {
  try {
    const session = await auth0.getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const auth0Sub = session.user.sub;
    await deleteMcpTokensForAuth0Sub(auth0Sub);
    await deleteMcpOAuthClientForAuth0Sub(auth0Sub);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[MCP Disconnect] Error:", error);
    return NextResponse.json(
      { error: "Failed to disconnect MCP" },
      { status: 500 }
    );
  }
}
