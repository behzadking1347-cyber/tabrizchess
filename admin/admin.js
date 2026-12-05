const AUTH_KEY = "tabrizchess:admin-auth:v1";
const ARTICLES_KEY = "tabrizchess:articles:v1";
const SESSION_KEY = "tabrizchess:admin-session:v1";
const PBKDF2_ITERATIONS = 210000;

const $ = (selector) => document.querySelector(selector);
const authCard = $("#auth-card");
const dashboard = $("#dashboard");
const authForm = $("#auth-form");
const authPassword = $("#auth-password");
const authConfirm = $("#auth-password-confirm");
const authMessage = $("#auth-message");
const articleForm = $("#article-form");
const managedList = $("#managed-list");
const articleCount = $("#article-count");
const dateInput = $("#article-date");

const seedArticles = [
  { id: "seed-1", title: "چطور قبل از هر حرکت صفحه را درست ببینیم؟", category: "آموزش", date: "2024-12-11", excerpt: "پیش از آن‌که دست به مهره ببریم، باید تهدیدها، خانه‌های ضعیف و فرصت‌های پنهان را پیدا کنیم.", body: "پیش از هر حرکت، سه پرسش از خودت بپرس: حریف چه تهدیدی دارد؟ کدام مهره کم‌تحرک است؟ بهترین خانه برای مهره فعال کجاست؟ همین مکث کوتاه، کیفیت تصمیم‌گیری را تغییر می‌دهد." },
  { id: "seed-2", title: "سه ایده ساده برای شروع بازی با مهره‌های سفید", category: "گشایش", date: "2024-11-20", excerpt: "بدون حفظ کردن ده‌ها خط، برای شروع بازی یک برنامه روشن داشته باش.", body: "مرکز را کنترل کن، مهره‌های سبک را توسعه بده و شاه را زود امن کن. این سه اصل در بسیاری از گشایش‌ها نقطه شروع خوبی هستند." }
];

function toBase64(bytes) {
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

function getAuthRecord() {
  try { return JSON.parse(localStorage.getItem(AUTH_KEY) || "null"); } catch { return null; }
}

function getArticles() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ARTICLES_KEY) || "null");
    return Array.isArray(parsed) ? parsed : seedArticles;
  } catch { return seedArticles; }
}

function saveArticles(articles) {
  localStorage.setItem(ARTICLES_KEY, JSON.stringify(articles));
}

async function deriveHash(password, saltBytes, iterations = PBKDF2_ITERATIONS) {
  const keyMaterial = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: saltBytes, iterations, hash: "SHA-256" }, keyMaterial, 256);
  return new Uint8Array(bits);
}

function equalBytes(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  left.forEach((value, index) => { difference |= value ^ right[index]; });
  return difference === 0;
}

async function createAuthRecord(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await deriveHash(password, salt);
  return { version: 1, algorithm: "PBKDF2-SHA-256", iterations: PBKDF2_ITERATIONS, salt: toBase64(salt), hash: toBase64(hash), createdAt: new Date().toISOString() };
}

async function verifyPassword(password, record) {
  if (!record?.salt || !record?.hash) return false;
  const candidate = await deriveHash(password, fromBase64(record.salt), record.iterations || PBKDF2_ITERATIONS);
  return equalBytes(candidate, fromBase64(record.hash));
}

function setAuthMode() {
  const hasPassword = Boolean(getAuthRecord());
  $("#auth-title").textContent = hasPassword ? "ورود به پنل مدیریت" : "راه‌اندازی پنل مدیریت";
  $("#auth-description").textContent = hasPassword ? "رمز عبور مدیر را وارد کن. رمز خام در هیچ‌جا ذخیره نمی‌شود." : "برای شروع، یک رمز عبور حداقل ۱۰ کاراکتری انتخاب کن. رمز فقط به‌صورت هش‌شده در همین مرورگر ذخیره می‌شود.";
  $("#auth-submit").innerHTML = hasPassword ? "ورود امن <span>←</span>" : "ساخت رمز و ورود <span>←</span>";
  document.querySelectorAll(".confirm-password").forEach((element) => { element.hidden = hasPassword; });
  authPassword.setAttribute("autocomplete", hasPassword ? "current-password" : "new-password");
}

function showDashboard() {
  authCard.hidden = true;
  dashboard.hidden = false;
  renderArticles();
  resetEditor();
}

function showAuth() {
  authCard.hidden = false;
  dashboard.hidden = true;
  setAuthMode();
  authPassword.value = "";
  authConfirm.value = "";
}

function formatDate(value) {
  if (!value) return "بدون تاریخ";
  return new Intl.DateTimeFormat("fa-IR", { year: "numeric", month: "long", day: "numeric" }).format(new Date(`${value}T12:00:00`));
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[character]));
}

function renderArticles() {
  const articles = getArticles();
  articleCount.textContent = new Intl.NumberFormat("fa-IR").format(articles.length);
  if (!articles.length) { managedList.innerHTML = '<div class="managed-empty">هنوز مقاله‌ای ثبت نشده است. از فرم بالا اولین مقاله را بساز.</div>'; return; }
  managedList.innerHTML = articles.map((article) => `<article class="managed-item"><div><div class="managed-meta"><b>${escapeHtml(article.category)}</b><span>${formatDate(article.date)}</span></div><h3>${escapeHtml(article.title)}</h3><p>${escapeHtml(article.excerpt)}</p></div><div class="item-actions"><button type="button" data-edit="${escapeHtml(article.id)}">ویرایش</button><button type="button" class="delete-action" data-delete="${escapeHtml(article.id)}">حذف</button></div></article>`).join("");
}

function resetEditor() {
  articleForm.reset();
  $("#article-id").value = "";
  $("#editor-title").textContent = "مقاله جدید";
  dateInput.value = new Date().toISOString().slice(0, 10);
  $("#save-message").textContent = "";
}

function editArticle(id) {
  const article = getArticles().find((item) => item.id === id);
  if (!article) return;
  $("#article-id").value = article.id;
  $("#article-title").value = article.title;
  $("#article-category").value = article.category;
  dateInput.value = article.date;
  $("#article-excerpt").value = article.excerpt;
  $("#article-body").value = article.body;
  $("#editor-title").textContent = "ویرایش مقاله";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function createId() { return `article-${Date.now()}-${crypto.getRandomValues(new Uint32Array(1))[0].toString(16)}`; }

async function handleAuth(event) {
  event.preventDefault();
  authMessage.textContent = "";
  const password = authPassword.value;
  const record = getAuthRecord();
  if (password.length < 10) { authMessage.textContent = "رمز باید حداقل ۱۰ کاراکتر داشته باشد."; return; }
  try {
    if (!record) {
      if (password !== authConfirm.value) { authMessage.textContent = "تکرار رمز با رمز اصلی یکسان نیست."; return; }
      localStorage.setItem(AUTH_KEY, JSON.stringify(await createAuthRecord(password)));
    } else if (!await verifyPassword(password, record)) {
      authMessage.textContent = "رمز عبور نادرست است.";
      return;
    }
    sessionStorage.setItem(SESSION_KEY, "active");
    showDashboard();
  } catch (error) {
    console.error(error);
    authMessage.textContent = "مرورگر شما از Web Crypto پشتیبانی نمی‌کند یا صفحه امن نیست.";
  }
}

function handleArticleSave(event) {
  event.preventDefault();
  const id = $("#article-id").value || createId();
  const article = { id, title: $("#article-title").value.trim(), category: $("#article-category").value, date: dateInput.value, excerpt: $("#article-excerpt").value.trim(), body: $("#article-body").value.trim() };
  if (!article.title || !article.excerpt || !article.body || !article.date) return;
  const articles = getArticles();
  const index = articles.findIndex((item) => item.id === id);
  if (index >= 0) articles[index] = article; else articles.unshift(article);
  saveArticles(articles);
  renderArticles();
  resetEditor();
  $("#save-message").textContent = "مقاله با موفقیت در همین مرورگر ذخیره شد.";
}

function exportArticles() {
  const data = JSON.stringify({ exportedAt: new Date().toISOString(), articles: getArticles() }, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `tabrizchess-articles-${new Date().toISOString().slice(0, 10)}.json`;
  link.click();
  URL.revokeObjectURL(link.href);
}

async function importArticles(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.articles)) throw new Error("invalid");
    const clean = data.articles.filter((item) => item && item.title && item.body).map((item) => ({ id: item.id || createId(), title: String(item.title).slice(0, 120), category: String(item.category || "آموزش"), date: item.date || new Date().toISOString().slice(0, 10), excerpt: String(item.excerpt || "").slice(0, 280), body: String(item.body) }));
    saveArticles(clean);
    renderArticles();
    alert(`${clean.length} مقاله وارد شد.`);
  } catch { alert("فایل JSON معتبر نیست."); }
  event.target.value = "";
}

authForm.addEventListener("submit", handleAuth);
articleForm.addEventListener("submit", handleArticleSave);
$("#clear-form").addEventListener("click", resetEditor);
$("#logout-button").addEventListener("click", () => { sessionStorage.removeItem(SESSION_KEY); showAuth(); });
$("#export-articles").addEventListener("click", exportArticles);
$("#import-file").addEventListener("change", importArticles);
managedList.addEventListener("click", (event) => { const editId = event.target.dataset.edit; const deleteId = event.target.dataset.delete; if (editId) editArticle(editId); if (deleteId && confirm("این مقاله از ذخیره‌سازی محلی حذف شود؟")) { saveArticles(getArticles().filter((item) => item.id !== deleteId)); renderArticles(); } });
$("#toggle-password").addEventListener("click", () => { authPassword.type = authPassword.type === "password" ? "text" : "password"; });
$("#toggle-confirm").addEventListener("click", () => { authConfirm.type = authConfirm.type === "password" ? "text" : "password"; });

setAuthMode();
if (sessionStorage.getItem(SESSION_KEY) === "active" && getAuthRecord()) showDashboard();
