import { redirect } from "next/navigation";

/**
 * Redirect old /agent route to new /agents/email-concierge
 */
export default function AgentPage() {
  redirect("/agents/email-concierge");
}
