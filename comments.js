const COMMENT_KEY = "tabrizchess:comments:v1";
const COMMENT_COOLDOWN_KEY = "tabrizchess:comment-last-submit";
const articleId = document.body.dataset.commentArticle || "home";
const form = document.querySelector("#comment-form");
const list = document.querySelector("#comment-list");
const message = document.querySelector("#comment-message");
const captchaBox = document.querySelector("#comment-captcha");
const config = window.TABRIZCHESS_CONFIG || {};

function readComments() {
  try { const value = JSON.parse(localStorage.getItem(COMMENT_KEY) || "[]"); return Array.isArray(value) ? value : []; } catch { return []; }
}
function saveComments(value) { localStorage.setItem(COMMENT_KEY, JSON.stringify(value)); }
function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character])); }
function formatDate(value) { const date = new Date(value); return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium" }).format(date); }
function setMessage(text, type = "info") { if (message) { message.textContent = text; message.dataset.type = type; } }
function renderComments(items = readComments()) {
  const approved = items.filter((item) => item.articleId === articleId && item.status === "approved");
  if (!approved.length) { list.innerHTML = '<p class="comments-empty">هنوز نظری برای این بخش ثبت نشده است.</p>'; return; }
  list.innerHTML = approved.map((item) => `<article class="comment-item"><div class="comment-meta"><strong>${escapeHtml(item.name)}</strong><time datetime="${escapeHtml(item.createdAt)}">${formatDate(item.createdAt)}</time></div><p>${escapeHtml(item.body).replace(/\n/g, "<br>")}</p></article>`).join("");
}
async function loadApprovedComments() {
  if (!config.commentsEndpoint) { renderComments(); return; }
  try {
    const endpoint = new URL(config.commentsEndpoint, window.location.href);
    endpoint.searchParams.set("articleId", articleId);
    const response = await fetch(endpoint, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error("comments fetch failed");
    const items = await response.json();
    renderComments(Array.isArray(items) ? items : []);
  } catch (error) {
    console.warn("Unable to load approved comments", error);
    renderComments([]);
  }
}
function loadTurnstile() {
  if (!config.turnstileSiteKey || !captchaBox) { if (captchaBox) captchaBox.innerHTML = '<p class="captcha-note">کپچا پس از تنظیم Site Key فعال می‌شود.</p>'; return; }
  const script = document.createElement("script"); script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js"; script.async = true; script.defer = true; document.head.appendChild(script);
  captchaBox.innerHTML = `<div class="cf-turnstile" data-sitekey="${escapeHtml(config.turnstileSiteKey)}" data-action="comment"></div>`;
}
function resetCaptcha() {
  if (window.turnstile && captchaBox) {
    const widget = captchaBox.querySelector(".cf-turnstile");
    if (widget?.id) window.turnstile.reset(widget.id);
  }
}
async function submitComment(event) {
  event.preventDefault();
  const data = new FormData(form);
  const name = String(data.get("name") || "").trim().slice(0, 60);
  const body = String(data.get("body") || "").trim().slice(0, 1200);
  const honeypot = String(data.get("website") || "").trim();
  const now = Date.now();
  const previous = Number(localStorage.getItem(COMMENT_COOLDOWN_KEY) || 0);
  if (honeypot || now - previous < 30000) { setMessage("لطفاً کمی بعد دوباره تلاش کن.", "error"); return; }
  if (name.length < 2 || body.length < 8) { setMessage("نام و متن نظر را کامل‌تر بنویس.", "error"); return; }
  const turnstileToken = document.querySelector('[name="cf-turnstile-response"]')?.value || "";
  if (config.turnstileSiteKey && !turnstileToken) { setMessage("لطفاً کپچا را کامل کن.", "error"); return; }
  const payload = { id: `comment-${crypto.randomUUID()}`, articleId, name, body, turnstileToken, createdAt: new Date().toISOString() };
  try {
    if (config.commentsEndpoint) {
      const response = await fetch(config.commentsEndpoint, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload) });
      if (!response.ok) throw new Error(`comment endpoint failed: ${response.status}`);
    } else {
      const comments = readComments(); comments.unshift({ ...payload, status: "pending" }); saveComments(comments);
    }
    localStorage.setItem(COMMENT_COOLDOWN_KEY, String(now)); form.reset(); resetCaptcha(); setMessage("نظر ثبت شد و پس از تأیید مدیر نمایش داده می‌شود.", "success");
  } catch (error) {
    console.warn(error); setMessage("ثبت نظر انجام نشد؛ بعداً دوباره تلاش کن.", "error");
  }
}
form?.addEventListener("submit", submitComment);
loadTurnstile();
loadApprovedComments();
