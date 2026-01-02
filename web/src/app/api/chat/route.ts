// Alias route so AI SDK UI defaults (/api/chat) work out of the box.
// This simply forwards POST /api/chat -> POST /api/agent

export { POST } from "../agent/route";


