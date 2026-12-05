import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const PIECES = { w: { p: "♙", n: "♘", b: "♗", r: "♖", q: "♕", k: "♔" }, b: { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" } };
const state = { game: new Chess(), history: [], historyIndex: -1, selected: null, selectedMoves: [], orientation: "w", lastMove: null, analyzing: false, latestFen: START_FEN };
const board = document.querySelector("#analysis-board");
const engineState = document.querySelector("#engine-state");
const engine = new Worker("vendor/stockfish/stockfish-19-lite-single.js");

function setEngineState(text, ready = false) { engineState.innerHTML = `<i></i> ${text}`; engineState.classList.toggle("ready", ready); }
function squareName(file, row) { return `${String.fromCharCode(97 + file)}${8 - row}`; }
function updateCoordinates() {
  const files = state.orientation === "w" ? ["a", "b", "c", "d", "e", "f", "g", "h"] : ["h", "g", "f", "e", "d", "c", "b", "a"];
  const ranks = state.orientation === "w" ? ["۸", "۷", "۶", "۵", "۴", "۳", "۲", "۱"] : ["۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸"];
  document.querySelector(".analysis-coordinates").innerHTML = files.map((file) => `<span>${file}</span>`).join("");
  document.querySelector(".analysis-row-labels").innerHTML = ranks.map((rank) => `<span>${rank}</span>`).join("");
}
function renderBoard() {
  const position = state.game.board();
  const rows = state.orientation === "w" ? [0,1,2,3,4,5,6,7] : [7,6,5,4,3,2,1,0];
  const files = state.orientation === "w" ? [0,1,2,3,4,5,6,7] : [7,6,5,4,3,2,1,0];
  board.innerHTML = "";
  rows.forEach((row) => files.forEach((file) => {
    const squareNameValue = squareName(file, row);
    const piece = position[row][file];
    const button = document.createElement("button");
    button.className = `analysis-square ${(file + row) % 2 === 0 ? "light" : "dark"}`;
    button.dataset.square = squareNameValue;
    if (state.selected === squareNameValue) button.classList.add("selected");
    if (state.lastMove && [state.lastMove.from, state.lastMove.to].includes(squareNameValue)) button.classList.add("last");
    if (state.selectedMoves.some((move) => move.to === squareNameValue)) button.classList.add(state.game.get(squareNameValue) ? "capture" : "legal");
    if (piece) { const span = document.createElement("span"); span.className = `analysis-piece ${piece.color === "w" ? "white" : "black"}`; span.textContent = PIECES[piece.color][piece.type]; button.appendChild(span); }
    button.addEventListener("click", () => selectSquare(squareNameValue));
    board.appendChild(button);
  }));
  updateCoordinates();
  document.querySelector("#side-label").textContent = state.game.turn() === "w" ? "سفید" : "سیاه";
  document.querySelector("#move-counter").textContent = `حرکت ${Math.ceil(state.game.history().length / 2) + 1}`;
}
function selectSquare(square) {
  if (state.analyzing) return;
  const piece = state.game.get(square);
  if (state.selected) {
    const selectedMove = state.selectedMoves.find((move) => move.to === square);
    if (selectedMove) { makeMove(state.selected, square, selectedMove.promotion); return; }
    if (piece?.color === state.game.turn()) { state.selected = square; state.selectedMoves = state.game.moves({ square, verbose: true }); renderBoard(); return; }
    state.selected = null; state.selectedMoves = []; renderBoard(); return;
  }
  if (piece?.color === state.game.turn()) { state.selected = square; state.selectedMoves = state.game.moves({ square, verbose: true }); renderBoard(); }
}
function makeMove(from, to, promotion = "q") {
  const move = state.game.move({ from, to, promotion });
  if (!move) return;
  state.lastMove = move; state.selected = null; state.selectedMoves = [];
  state.history = state.history.slice(0, state.historyIndex + 1); state.history.push(state.game.fen()); state.historyIndex = state.history.length - 1;
  document.querySelector("#position-status").textContent = "پوزیسیون تغییر کرد؛ تحلیل را دوباره اجرا کن";
  clearAnalysis(); renderBoard();
}
function setPosition(fen) {
  try { state.game = new Chess(fen === "startpos" ? START_FEN : fen.trim()); } catch { document.querySelector("#position-status").textContent = "FEN معتبر نیست"; return false; }
  state.orientation = state.game.turn(); state.lastMove = null; state.selected = null; state.selectedMoves = []; state.history = [state.game.fen()]; state.historyIndex = 0; state.latestFen = state.game.fen(); document.querySelector("#fen-input").value = state.game.fen(); clearAnalysis(); renderBoard(); return true;
}
function restoreHistory(index) {
  try { state.game = new Chess(state.history[index]); } catch { return false; }
  state.historyIndex = index; state.orientation = state.game.turn(); state.lastMove = null; state.selected = null; state.selectedMoves = []; state.latestFen = state.game.fen(); document.querySelector("#fen-input").value = state.game.fen(); document.querySelector("#position-status").textContent = "پوزیسیون بازیابی شد؛ تحلیل را دوباره اجرا کن"; clearAnalysis(); renderBoard(); return true;
}
function clearAnalysis() { document.querySelector("#eval-label").textContent = "—"; document.querySelector("#score-label").textContent = "—"; document.querySelector("#depth-label").textContent = "—"; document.querySelector("#nodes-label").textContent = "—"; document.querySelector("#pv-line").textContent = "برای شروع تحلیل، دکمه تحلیل را بزن."; document.querySelector("#eval-fill").style.width = "50%"; }
function cpText(type, value) { if (type === "mate") return `#${value > 0 ? "+" : ""}${value}`; const score = value / 100; return `${score > 0 ? "+" : ""}${score.toFixed(2)}`; }
function displayScore(type, value) { const whiteValue = state.game.turn() === "w" ? value : -value; return { label: cpText(type, whiteValue), whiteValue }; }
function pvToSan(pv) { const preview = new Chess(state.latestFen); return pv.split(" ").slice(0, 8).map((uci) => { try { const move = preview.move({ from: uci.slice(0,2), to: uci.slice(2,4), promotion: uci[4] || "q" }); return move?.san || uci; } catch { return uci; } }).join("  "); }
function parseEngineLine(line) {
  const score = line.match(/score (cp|mate) (-?\d+)/); const depth = line.match(/depth (\d+)/); const nodes = line.match(/nodes (\d+)/); const pv = line.match(/ pv (.+)$/);
  if (!score) return;
  const type = score[1]; const value = Number(score[2]); const shown = displayScore(type, value);
  document.querySelector("#eval-label").textContent = shown.label; document.querySelector("#score-label").textContent = shown.label; if (depth) document.querySelector("#depth-label").textContent = depth[1]; if (nodes) document.querySelector("#nodes-label").textContent = `${Number(nodes[1]).toLocaleString("fa-IR")} گره`;
  const fill = Math.max(7, Math.min(93, 50 + (type === "mate" ? (shown.whiteValue > 0 ? 44 : -44) : shown.whiteValue / 10))); document.querySelector("#eval-fill").style.width = `${fill}%`; if (pv) document.querySelector("#pv-line").textContent = pvToSan(pv[1]);
}
engine.onmessage = (event) => { const line = typeof event.data === "string" ? event.data : ""; if (line === "uciok") { engine.postMessage("setoption name Threads value 1"); engine.postMessage("setoption name Hash value 32"); engine.postMessage("isready"); } else if (line === "readyok") { setEngineState("آماده", true); } else if (line.startsWith("info")) parseEngineLine(line); else if (line.startsWith("bestmove")) { state.analyzing = false; $("#stop-button").disabled = true; $("#analyze-button").disabled = false; setEngineState("آماده", true); document.querySelector("#position-status").textContent = "تحلیل کامل شد"; } };
function $(selector) { return document.querySelector(selector); }
function startAnalysis() { if (state.analyzing) return; state.analyzing = true; state.latestFen = state.game.fen(); clearAnalysis(); setEngineState("در حال تحلیل..."); $("#analyze-button").disabled = true; $("#stop-button").disabled = false; $("#position-status").textContent = "انجین در حال محاسبه است"; engine.postMessage("stop"); engine.postMessage(`position fen ${state.latestFen}`); engine.postMessage(`go depth ${$("#depth-select").value}`); }
function stopAnalysis() { engine.postMessage("stop"); state.analyzing = false; $("#stop-button").disabled = true; $("#analyze-button").disabled = false; setEngineState("آماده", true); $("#position-status").textContent = "تحلیل متوقف شد"; }
$("#analyze-button").addEventListener("click", startAnalysis); $("#stop-button").addEventListener("click", stopAnalysis); $("#flip-board").addEventListener("click", () => { state.orientation = state.orientation === "w" ? "b" : "w"; renderBoard(); }); $("#new-position").addEventListener("click", () => setPosition("startpos")); $("#load-fen").addEventListener("click", () => setPosition($("#fen-input").value)); $("#undo-move").addEventListener("click", () => { if (state.historyIndex > 0) restoreHistory(state.historyIndex - 1); }); $("#redo-move").addEventListener("click", () => { if (state.historyIndex < state.history.length - 1) restoreHistory(state.historyIndex + 1); });
engine.postMessage("uci"); setPosition("startpos");
