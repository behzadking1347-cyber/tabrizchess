import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const PIECES = { w: { p: "♙", n: "♘", b: "♗", r: "♖", q: "♕", k: "♔" }, b: { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" } };
const state = { game: new Chess(), history: [], historyIndex: -1, selected: null, selectedMoves: [], orientation: "w", lastMove: null, analyzing: false, latestFen: START_FEN };
const board = document.querySelector("#analysis-board");
const engineState = document.querySelector("#engine-state");
const engine = new Worker("vendor/stockfish/stockfish-19-lite-single.js");
let engineReady = false;
let waitingForReady = false;
let pendingAnalysis = null;
let generation = 0;
let activeGeneration = 0;

function $(selector) { return document.querySelector(selector); }
function setEngineState(text, ready = false) { engineState.innerHTML = `<i></i> ${text}`; engineState.classList.toggle("ready", ready); }
function squareName(file, row) { return `${String.fromCharCode(97 + file)}${8 - row}`; }
function updateCoordinates() { const files = state.orientation === "w" ? ["a", "b", "c", "d", "e", "f", "g", "h"] : ["h", "g", "f", "e", "d", "c", "b", "a"]; const ranks = state.orientation === "w" ? ["۸", "۷", "۶", "۵", "۴", "۳", "۲", "۱"] : ["۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸"]; document.querySelector(".analysis-coordinates").innerHTML = files.map((file) => `<span>${file}</span>`).join(""); document.querySelector(".analysis-row-labels").innerHTML = ranks.map((rank) => `<span>${rank}</span>`).join(""); }
function renderBoard() {
  const position = state.game.board();
  const rows = state.orientation === "w" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const files = state.orientation === "w" ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  board.innerHTML = "";
  rows.forEach((row) => files.forEach((file) => {
    const square = squareName(file, row); const piece = position[row][file]; const button = document.createElement("button");
    button.className = `analysis-square ${(file + row) % 2 === 0 ? "light" : "dark"}`; button.dataset.square = square; button.setAttribute("aria-label", `خانه ${square}`);
    if (state.selected === square) button.classList.add("selected");
    if (state.lastMove && [state.lastMove.from, state.lastMove.to].includes(square)) button.classList.add("last");
    if (state.selectedMoves.some((move) => move.to === square)) button.classList.add(state.game.get(square) ? "capture" : "legal");
    if (piece) { const span = document.createElement("span"); span.className = `analysis-piece ${piece.color === "w" ? "white" : "black"}`; span.textContent = PIECES[piece.color][piece.type]; button.appendChild(span); }
    button.addEventListener("click", () => selectSquare(square)); board.appendChild(button);
  }));
  updateCoordinates(); $("#side-label").textContent = state.game.turn() === "w" ? "سفید" : "سیاه"; $("#move-counter").textContent = `حرکت ${Math.floor(state.game.history().length / 2) + 1}`;
}
function selectSquare(square) {
  if (state.analyzing) return;
  const piece = state.game.get(square);
  if (state.selected) {
    const candidates = state.selectedMoves.filter((move) => move.to === square);
    if (candidates.length) { makeMove(state.selected, square, candidates); return; }
    if (piece?.color === state.game.turn()) { state.selected = square; state.selectedMoves = state.game.moves({ square, verbose: true }); renderBoard(); return; }
    state.selected = null; state.selectedMoves = []; renderBoard(); return;
  }
  if (piece?.color === state.game.turn()) { state.selected = square; state.selectedMoves = state.game.moves({ square, verbose: true }); renderBoard(); }
}
function choosePromotion(candidates) { if (candidates.length === 1) return candidates[0].promotion; const answer = window.prompt("ارتقای سرباز: q=وزیر، r=رخ، b=فیل، n=اسب", "q")?.trim().toLowerCase() || "q"; return candidates.find((move) => move.promotion === answer)?.promotion || "q"; }
function makeMove(from, to, candidates) {
  let move; try { move = state.game.move({ from, to, promotion: choosePromotion(candidates) }); } catch { move = null; }
  if (!move) return;
  state.lastMove = move; state.selected = null; state.selectedMoves = []; state.history = state.history.slice(0, state.historyIndex + 1); state.history.push(state.game.fen()); state.historyIndex = state.history.length - 1; $("#position-status").textContent = "پوزیسیون تغییر کرد؛ تحلیل را دوباره اجرا کن"; invalidateAnalysis(); renderBoard();
}
function invalidateAnalysis() { generation += 1; activeGeneration = 0; pendingAnalysis = null; if (state.analyzing) { engine.postMessage("stop"); state.analyzing = false; } $("#analyze-button").disabled = false; $("#stop-button").disabled = true; clearAnalysis(); setEngineState(engineReady ? "آماده" : "در حال آماده‌سازی", engineReady); }
function setPosition(fen) {
  try { const next = fen === "startpos" ? START_FEN : fen.trim(); state.game = new Chess(next); } catch { $("#position-status").textContent = "FEN معتبر نیست"; return false; }
  invalidateAnalysis(); state.lastMove = null; state.selected = null; state.selectedMoves = []; state.history = [state.game.fen()]; state.historyIndex = 0; state.latestFen = state.game.fen(); $("#fen-input").value = state.game.fen(); $("#position-status").textContent = "آماده تحلیل"; renderBoard(); return true;
}
function restoreHistory(index) { if (index < 0 || index >= state.history.length) return false; try { state.game = new Chess(state.history[index]); } catch { return false; } invalidateAnalysis(); state.historyIndex = index; state.lastMove = null; state.selected = null; state.selectedMoves = []; state.latestFen = state.game.fen(); $("#fen-input").value = state.game.fen(); $("#position-status").textContent = "پوزیسیون بازیابی شد؛ تحلیل را دوباره اجرا کن"; renderBoard(); return true; }
function clearAnalysis() { $("#eval-label").textContent = "—"; $("#score-label").textContent = "—"; $("#depth-label").textContent = "—"; $("#nodes-label").textContent = "—"; $("#pv-line").textContent = "برای شروع تحلیل، دکمه تحلیل را بزن."; $("#eval-fill").style.width = "50%"; }
function cpText(type, value) { if (type === "mate") return `#${value > 0 ? "+" : ""}${value}`; const score = value / 100; return `${score > 0 ? "+" : ""}${score.toFixed(2)}`; }
function displayScore(type, value, fen) { let turn = "w"; try { turn = new Chess(fen).turn(); } catch {} const whiteValue = turn === "w" ? value : -value; return { label: cpText(type, whiteValue), whiteValue }; }
function pvToSan(pv, fen) { let preview; try { preview = new Chess(fen); } catch { return pv; } return pv.split(" ").slice(0, 8).map((uci) => { try { const move = preview.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" }); return move?.san || uci; } catch { return uci; } }).join("  "); }
function parseEngineLine(line, jobGeneration, fen) {
  if (!state.analyzing || jobGeneration !== generation || activeGeneration !== jobGeneration) return;
  const score = line.match(/score (cp|mate) (-?\d+)/); const depth = line.match(/depth (\d+)/); const nodes = line.match(/nodes (\d+)/); const pv = line.match(/ pv (.+)$/); if (!score) return;
  const shown = displayScore(score[1], Number(score[2]), fen); $("#eval-label").textContent = shown.label; $("#score-label").textContent = shown.label; if (depth) $("#depth-label").textContent = depth[1]; if (nodes) $("#nodes-label").textContent = `${Number(nodes[1]).toLocaleString("fa-IR")} گره`;
  const fill = Math.max(7, Math.min(93, 50 + (score[1] === "mate" ? (shown.whiteValue > 0 ? 44 : -44) : shown.whiteValue / 10))); $("#eval-fill").style.width = `${fill}%`; if (pv) $("#pv-line").textContent = pvToSan(pv[1], fen);
}
function sendPendingAnalysis() {
  if (!pendingAnalysis || !engineReady) return;
  const job = pendingAnalysis; pendingAnalysis = null; activeGeneration = job.generation; state.latestFen = job.fen; engine.postMessage(`position fen ${job.fen}`); engine.postMessage(`go depth ${job.depth}`);
}
engine.onmessage = (event) => {
  const line = typeof event.data === "string" ? event.data : "";
  if (line === "uciok") { engine.postMessage("setoption name Threads value 1"); engine.postMessage("setoption name Hash value 32"); engine.postMessage("isready"); return; }
  if (line === "readyok") { engineReady = true; waitingForReady = false; setEngineState(state.analyzing ? "در حال تحلیل..." : "آماده", !state.analyzing); sendPendingAnalysis(); return; }
  if (line.startsWith("info")) { if (activeGeneration) parseEngineLine(line, activeGeneration, state.latestFen); return; }
  if (line.startsWith("bestmove")) { if (!state.analyzing || activeGeneration !== generation) return; state.analyzing = false; activeGeneration = 0; $("#stop-button").disabled = true; $("#analyze-button").disabled = false; setEngineState("آماده", true); $("#position-status").textContent = "تحلیل کامل شد"; }
};
engine.onerror = () => { engineReady = false; waitingForReady = false; pendingAnalysis = null; state.analyzing = false; $("#stop-button").disabled = true; $("#analyze-button").disabled = true; setEngineState("خطای بارگذاری انجین"); $("#position-status").textContent = "فایل Stockfish بارگذاری نشد"; };
function startAnalysis() {
  if (state.analyzing) return;
  const jobGeneration = ++generation; const fen = state.game.fen(); const depth = $("#depth-select").value; state.analyzing = true; activeGeneration = 0; pendingAnalysis = { generation: jobGeneration, fen, depth }; clearAnalysis(); setEngineState("در حال آماده‌سازی..."); $("#analyze-button").disabled = true; $("#stop-button").disabled = false; $("#position-status").textContent = "انجین در حال محاسبه است"; engine.postMessage("stop"); if (!waitingForReady) { waitingForReady = true; engine.postMessage("isready"); }
}
function stopAnalysis() { generation += 1; activeGeneration = 0; pendingAnalysis = null; state.analyzing = false; engine.postMessage("stop"); $("#stop-button").disabled = true; $("#analyze-button").disabled = false; setEngineState(engineReady ? "آماده" : "در حال آماده‌سازی", engineReady); $("#position-status").textContent = "تحلیل متوقف شد"; }
$("#analyze-button").addEventListener("click", startAnalysis); $("#stop-button").addEventListener("click", stopAnalysis); $("#flip-board").addEventListener("click", () => { state.orientation = state.orientation === "w" ? "b" : "w"; renderBoard(); }); $("#new-position").addEventListener("click", () => setPosition("startpos")); $("#load-fen").addEventListener("click", () => setPosition($("#fen-input").value)); $("#undo-move").addEventListener("click", () => { if (state.historyIndex > 0) restoreHistory(state.historyIndex - 1); }); $("#redo-move").addEventListener("click", () => { if (state.historyIndex < state.history.length - 1) restoreHistory(state.historyIndex + 1); });
setEngineState("در حال آماده‌سازی..."); engine.postMessage("uci"); setPosition("startpos");
