/**
 * POST /api/classes — create a section code (offered on the instructor page).
 *
 * Cloudflare Pages Function. The file's path is its address; all logic is in
 * src/server/classApi.ts, where it is unit-tested.
 */
import { handleCreateClass, methodNotAllowed, type Env } from '../../src/server/classApi';

interface Context {
  request: Request;
  env: Env;
}

export const onRequestPost = (context: Context): Promise<Response> => handleCreateClass(context.request, context.env);

/** Any other method. (When both are exported, POST requests go to onRequestPost.) */
export const onRequest = (): Response => methodNotAllowed('POST');
