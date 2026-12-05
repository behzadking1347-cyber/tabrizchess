const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };
const MAX_NAME = 60;
const MAX_BODY = 1200;
const MAX_ARTICLE_ID = 80;
const TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
const COMMENT_ACTION = "comment";
const memoryRate = new Map();

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...extra }
  });
}

function configuredOrigins(env) {
  return String(env.ALLOWED_ORIGINS || env.ALLOWED_ORIGIN || "")
    .split(",").map((value) => value.trim()).filter(Boolean);
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = configuredOrigins(env);
  if (!origin || !allowed.includes(origin)) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function response(request, env, data, status = 200) {
  return json(data, status, {
    ...corsHeaders(request, env),
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store"
  });
}

function originAllowed(request, env) {
  const origin = request.headers.get("Origin");
  return !origin || configuredOrigins(env).includes(origin);
}

function cleanText(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || "unknown";
}

async function hashIp(request, env) {
  if (!env.IP_HASH_SALT) return null;
  const value = `${clientIp(request)}:${env.IP_HASH_SALT}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function rateLimited(request, env) {
  const key = `comment:${clientIp(request)}`;
  const now = Date.now();
  const windowMs = 60_000;
  const limit = 5;
  if (env.RATE_LIMIT) {
    const current = Number(await env.RATE_LIMIT.get(key) || 0);
    if (current >= limit) return true;
    await env.RATE_LIMIT.put(key, String(current + 1), { expirationTtl: 60 });
    return false;
  }
  const current = memoryRate.get(key);
  if (!current || current.expires <= now) {
    memoryRate.set(key, { count: 1, expires: now + windowMs });
    return false;
  }
  current.count += 1;
  return current.count > limit;
}

function validUuid(value) {
  return typeof value === "string" && /^[0-9a-f-]{20,80}$/i.test(value);
}

async function verifyTurnstile(token, request, env) {
  if (!token || token.length > 2048 || !env.TURNSTILE_SECRET) return { ok: false, reason: "missing-token" };
  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET);
  body.append("response", token);
  const ip = clientIp(request);
  if (ip !== "unknown") body.append("remoteip", ip);
  const result = await fetch(TURNSTILE_VERIFY_URL, { method: "POST", body }).then((res) => res.json());
  if (!result.success) return { ok: false, reason: "turnstile-failed" };
  if (result.action !== COMMENT_ACTION) return { ok: false, reason: "action-mismatch" };
  const hostnames = String(env.TURNSTILE_HOSTNAMES || "").split(",").map((item) => item.trim()).filter(Boolean);
  if (hostnames.length && !hostnames.includes(result.hostname)) return { ok: false, reason: "hostname-mismatch" };
  if (result.challenge_ts) {
    const age = Date.now() - Date.parse(result.challenge_ts);
    if (!Number.isFinite(age) || age < -60_000 || age > 300_000) return { ok: false, reason: "token-expired" };
  }
  return { ok: true };
}

async function createComment(request, env) {
  if (await rateLimited(request, env)) return response(request, env, { error: "rate_limited" }, 429);
  let payload;
  try { payload = await request.json(); } catch { return response(request, env, { error: "invalid_json" }, 400); }
  const id = cleanText(payload.id, 80);
  const articleId = cleanText(payload.articleId, MAX_ARTICLE_ID);
  const name = cleanText(payload.name, MAX_NAME);
  const body = cleanText(payload.body, MAX_BODY);
  if (!validUuid(id) || !/^[a-zA-Z0-9:_-]{1,80}$/.test(articleId) || name.length < 2 || body.length < 8) {
    return response(request, env, { error: "invalid_input" }, 400);
  }
  if (payload.website) return response(request, env, { error: "rejected" }, 400);
  const verification = await verifyTurnstile(cleanText(payload.turnstileToken, 2048), request, env);
  if (!verification.ok) return response(request, env, { error: "captcha_failed" }, 403);
  const createdAt = new Date().toISOString();
  await env.DB.prepare("INSERT INTO comments (id, article_id, name, body, status, created_at, ip_hash) VALUES (?, ?, ?, ?, 'pending', ?, ?)")
    .bind(id, articleId, name, body, createdAt, await hashIp(request, env)).run();
  return response(request, env, { ok: true, status: "pending" }, 201);
}

async function listApproved(request, env, url) {
  const articleId = cleanText(url.searchParams.get("articleId") || "home", MAX_ARTICLE_ID);
  if (!/^[a-zA-Z0-9:_-]{1,80}$/.test(articleId)) return response(request, env, { error: "invalid_article" }, 400);
  const { results } = await env.DB.prepare("SELECT id, article_id AS articleId, name, body, created_at AS createdAt FROM comments WHERE article_id = ? AND status = 'approved' ORDER BY created_at DESC LIMIT 100").bind(articleId).all();
  return response(request, env, results || []);
}

async function adminAuthorized(request, env) {
  const expected = env.ADMIN_API_TOKEN;
  const header = request.headers.get("Authorization") || "";
  if (!expected || expected.length < 32 || !header.startsWith("Bearer ")) return false;
  const supplied = header.slice(7).trim();
  if (!supplied || supplied.length !== expected.length) return false;
  const [left, right] = await Promise.all([
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(supplied)),
    crypto.subtle.digest("SHA-256", new TextEncoder().encode(expected))
  ]);
  return new Uint8Array(left).every((byte, index) => byte === new Uint8Array(right)[index]);
}

async function listAdminComments(request, env, url) {
  if (!await adminAuthorized(request, env)) return response(request, env, { error: "unauthorized" }, 401);
  const status = cleanText(url.searchParams.get("status") || "all", 20);
  const allowed = ["all", "pending", "approved", "rejected"];
  if (!allowed.includes(status)) return response(request, env, { error: "invalid_status" }, 400);
  const query = status === "all"
    ? "SELECT id, article_id AS articleId, name, body, status, created_at AS createdAt, moderated_at AS moderatedAt FROM comments ORDER BY created_at DESC LIMIT 200"
    : "SELECT id, article_id AS articleId, name, body, status, created_at AS createdAt, moderated_at AS moderatedAt FROM comments WHERE status = ? ORDER BY created_at DESC LIMIT 200";
  const statement = env.DB.prepare(query);
  const result = status === "all" ? await statement.all() : await statement.bind(status).all();
  return response(request, env, result.results || []);
}

async function adminAction(request, env) {
  if (!await adminAuthorized(request, env)) return response(request, env, { error: "unauthorized" }, 401);
  let payload;
  try { payload = await request.json(); } catch { return response(request, env, { error: "invalid_json" }, 400); }
  const id = cleanText(payload.id, 80);
  const action = cleanText(payload.action, 20);
  if (!validUuid(id) || !["approve", "reject", "delete"].includes(action)) return response(request, env, { error: "invalid_action" }, 400);
  if (action === "delete") await env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
  else await env.DB.prepare("UPDATE comments SET status = ?, moderated_at = ? WHERE id = ?").bind(action === "approve" ? "approved" : "rejected", new Date().toISOString(), id).run();
  return response(request, env, { ok: true });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: originAllowed(request, env) ? 204 : 403, headers });
    if (!originAllowed(request, env)) return response(request, env, { error: "origin_not_allowed" }, 403);
    try {
      if (url.pathname === "/api/comments" && request.method === "GET") return await listApproved(request, env, url);
      if (url.pathname === "/api/comments" && request.method === "POST") return await createComment(request, env);
      if (url.pathname === "/api/admin/comments" && request.method === "GET") return await listAdminComments(request, env, url);
      if (url.pathname === "/api/admin/comments" && request.method === "POST") return await adminAction(request, env);
      return response(request, env, { error: "not_found" }, 404);
    } catch (error) {
      console.error("comments-worker error", error);
      return response(request, env, { error: "internal_error" }, 500);
    }
  }
};
