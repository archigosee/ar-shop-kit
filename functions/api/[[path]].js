/**
 * Cloudflare Pages Function: every request to /api/* lands here.
 * All the logic is in api/core.mjs; this file only plugs in Cloudflare's database.
 * Settings (see docs/deploy.md): a D1 database bound as DB, and a secret named ADMIN_TOKEN.
 */
import { handleApi } from '../../api/core.mjs';
import { d1 } from '../../api/d1.mjs';

export function onRequest(context) {
  return handleApi(context.request, { db: d1(context.env.DB), adminToken: context.env.ADMIN_TOKEN });
}
