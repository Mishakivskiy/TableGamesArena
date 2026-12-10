import { handleRequest } from './infrastructure/cloudflare/router.js';
import type { Env } from './infrastructure/cloudflare/env.js';

export { RoomDurableObject } from './infrastructure/cloudflare/room-durable-object.js';
export { EliasPartyDurableObject } from './infrastructure/cloudflare/elias-party-durable-object.js';

export default {
  fetch: (request: Request, env: Env): Promise<Response> => handleRequest(request, env),
} satisfies ExportedHandler<Env>;
