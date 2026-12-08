// منبع عمومی و مجوز: https://github.com/jhlywa/chess.js (BSD-2-Clause)
import { Chess } from "https://cdn.jsdelivr.net/npm/chess.js@1.4.0/+esm";

const LEVELS = {
  beginner: { label: "آسان", min: 0, max: 1299 },
  intermediate: { label: "متوسط", min: 1300, max: 1799 },
  advanced: { label: "سخت", min: 1800, max: 2199 },
  master: { label: "استاد", min: 2200, max: 4000 }
};

const FALLBACK_PUZZLES = [
  { id: "local-easy", rating: 1120, themes: ["گشایش", "کنترل مرکز"], fen: "rnbqkbnr/pppppppp/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", solution: ["e2e4", "g8f6", "d2d4"], opponentFirst: false },
  { id: "local-medium", rating: 1510, themes: ["گشایش", "توسعه مهره"], fen: "r1bqk2r/pppp1ppp/2n2n2/4p3/4P3/2N2N2/PPPP1PPP/R1BQKB1R w KQkq - 2 4", solution: ["d2d4", "e5d4", "f3d4"], opponentFirst: false },
  { id: "local-hard", rating: 1970, themes: ["ترکیب", "فداکاری"], fen: "r1b1r1k1/ppp2ppp/2n5/3q4/3P4/2N1B3/PPP2PPP/R2Q1RK1 w - - 0 1", solution: ["c3d5", "c6e5", "d4e5"], opponentFirst: false },
  { id: "local-master", rating: 2310, themes: ["ترکیب عمیق", "مات"], fen: "r3r1k1/ppp2ppp/2n5/3q4/3P4/2N1B3/PPP2PPP/R2Q1RK1 w - - 0 1", solution: ["c3d5", "c6e5", "d4e5"], opponentFirst: false }
];

const state = { puzzle: null, game: null, initialFen: null, solutionIndex: 0, selectedSquare: null, selectedMoves: [], lastMove: null, orientation: "w", busy: false, hintUsed: false, requestId: 0, opponentTimer: null };
const boardElement = document.querySelector("#chess-board");
const statusElement = document.querySelector("#puzzle-status");
const statusText = statusElement.querySelector("span:last-child");
const difficultyElement = document.querySelector("#difficulty");
const turnLabel = document.querySelector("#turn-label");
const ratingLabel = document.querySelector("#puzzle-rating");
const hintBox = document.querySelector("#hint-box");
const newPuzzleButton = document.querySelector("#new-puzzle");
const resetButton = document.querySelector("#reset-puzzle");
const flipButton = document.querySelector("#flip-puzzle");
const hintButton = document.querySelector("#hint-button");

function setStatus(message, icon = "✦") { statusElement.querySelector(".status-icon").textContent = icon; statusText.textContent = message; }
function levelForRating(rating) { const found = Object.entries(LEVELS).find(([, level]) => rating >= level.min && rating <= level.max); return found ? found[0] : "intermediate"; }
function makeMove(game, uci) { return game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || "q" }); }

function normalizePuzzle(data) {
  if (!data?.game?.pgn || !data?.puzzle?.solution?.length) return null;
  try {
    const setup = new Chess();
    setup.loadPgn(data.game.pgn);
    const history = setup.history({ verbose: true });
    const initialPly = Number.isInteger(Number(data.puzzle.initialPly)) ? Number(data.puzzle.initialPly) : 0;
    if (initialPly < 0 || initialPly > history.length) return null;
    const position = new Chess();
    history.slice(0, initialPly).forEach((move) => position.move(move));
    const verifier = new Chess(position.fen());
    for (const uci of data.puzzle.solution) if (!makeMove(verifier, uci)) return null;
    return { id: data.puzzle.id, rating: Number(data.puzzle.rating || 0), themes: data.puzzle.themes || [], fen: position.fen(), solution: data.puzzle.solution.slice(), opponentFirst: true };
  } catch { return null; }
}

async function fetchRandomPuzzle(levelKey) {
  const level = LEVELS[levelKey];
  let firstPuzzle = null;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const response = await fetch(`https://lichess.org/api/puzzle/next?v=${Date.now()}-${attempt}`, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(9000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const puzzle = normalizePuzzle(await response.json());
      if (!puzzle) continue;
      if (!firstPuzzle) firstPuzzle = puzzle;
      if (puzzle.rating >= level.min && puzzle.rating <= level.max) return puzzle;
    } catch (error) { if (attempt === 4) console.warn("Puzzle API unavailable", error); }
  }
  return firstPuzzle || FALLBACK_PUZZLES.find((puzzle) => puzzle.rating >= level.min && puzzle.rating <= level.max) || FALLBACK_PUZZLES[1];
}

function pieceSymbol(piece) { const symbols = { w: { p: "♙", n: "♘", b: "♗", r: "♖", q: "♕", k: "♔" }, b: { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" } }; return symbols[piece.color][piece.type]; }
function squareName(file, rankIndex) { return `${String.fromCharCode(97 + file)}${8 - rankIndex}`; }
function updateBoardCoordinates() { const files = state.orientation === "w" ? ["a", "b", "c", "d", "e", "f", "g", "h"] : ["h", "g", "f", "e", "d", "c", "b", "a"]; const ranks = state.orientation === "w" ? ["۸", "۷", "۶", "۵", "۴", "۳", "۲", "۱"] : ["۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸"]; document.querySelector(".top-coordinates").innerHTML = files.map((file) => `<span>${file}</span>`).join(""); document.querySelector(".board-row-labels").innerHTML = ranks.map((rank) => `<span>${rank}</span>`).join(""); }

function renderBoard() {
  if (!state.game) return;
  boardElement.innerHTML = "";
  const board = state.game.board();
  const flipped = state.orientation === "b";
  const rowIndices = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const fileIndices = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  rowIndices.forEach((rowIndex) => fileIndices.forEach((fileIndex) => {
    const piece = board[rowIndex][fileIndex];
    const square = squareName(fileIndex, rowIndex);
    const button = document.createElement("button");
    button.className = `square ${(fileIndex + rowIndex) % 2 === 0 ? "light" : "dark"}`;
    button.dataset.square = square;
    button.setAttribute("aria-label", `خانه ${square}`);
    if (state.selectedSquare === square) button.classList.add("selected");
    if (state.lastMove && (state.lastMove.from === square || state.lastMove.to === square)) button.classList.add("last-move");
    if (state.selectedMoves.some((move) => move.to === square)) button.classList.add(state.game.get(square) ? "capture" : "legal");
    if (piece) { const span = document.createElement("span"); span.textContent = pieceSymbol(piece); span.className = piece.color === "w" ? "piece-white" : "piece-black"; button.appendChild(span); }
    button.addEventListener("click", () => handleSquareClick(square));
    boardElement.appendChild(button);
  }));
  updateBoardCoordinates();
}
function showPuzzleMeta() { const selectedLevel = LEVELS[difficultyElement.value]; const actualLevel = levelForRating(state.puzzle.rating); ratingLabel.textContent = `${state.puzzle.rating} · ${LEVELS[actualLevel]?.label || selectedLevel.label}`; turnLabel.textContent = state.game.turn() === "w" ? "نوبت سفید؛ حرکت شماست" : "نوبت سیاه؛ حرکت شماست"; }
function legalMovesFrom(square) { return state.game.moves({ square, verbose: true }); }
function clearSelection() { state.selectedSquare = null; state.selectedMoves = []; renderBoard(); }
function handleSquareClick(square) {
  if (state.busy || !state.game || state.solutionIndex >= state.puzzle.solution.length) return;
  const piece = state.game.get(square);
  if (state.selectedSquare) {
    const candidates = state.selectedMoves.filter((move) => move.to === square);
    if (candidates.length) { attemptMove(state.selectedSquare, square, candidates); return; }
    if (piece?.color === state.game.turn()) { state.selectedSquare = square; state.selectedMoves = legalMovesFrom(square); renderBoard(); return; }
    clearSelection(); return;
  }
  if (piece?.color === state.game.turn()) { state.selectedSquare = square; state.selectedMoves = legalMovesFrom(square); renderBoard(); }
}
function uciMatches(move, uci) { return `${move.from}${move.to}${move.promotion || ""}` === uci; }
function choosePromotion(candidates) {
  if (candidates.length === 1) return candidates[0].promotion;
  const answer = window.prompt("ارتقای سرباز: q=وزیر، r=رخ، b=فیل، n=اسب", "q")?.trim().toLowerCase() || "q";
  return candidates.find((move) => move.promotion === answer)?.promotion || "q";
}
function attemptMove(from, to, candidates) {
  const expected = state.puzzle.solution[state.solutionIndex];
  const promotion = choosePromotion(candidates);
  let move;
  try { move = state.game.move({ from, to, promotion }); } catch { move = null; }
  clearSelection();
  if (!move) return;
  if (!uciMatches(move, expected)) { state.game.undo(); state.lastMove = null; setStatus("این حرکت جواب معما نیست؛ دوباره نگاه کن.", "×"); turnLabel.textContent = "یک حرکت دیگر را امتحان کن"; renderBoard(); return; }
  state.lastMove = move; state.solutionIndex += 1; state.hintUsed = false; hintBox.hidden = true; setStatus("عالی! حرکت درست بود.", "✓"); renderBoard();
  if (state.solutionIndex >= state.puzzle.solution.length) { setStatus("معما را حل کردی؛ آفرین به دقتت!", "★"); turnLabel.textContent = "حل شد؛ آماده‌ی معمای بعدی؟"; return; }
  state.busy = true; const requestId = state.requestId; turnLabel.textContent = "پاسخ حریف..."; if (state.opponentTimer) clearTimeout(state.opponentTimer); state.opponentTimer = setTimeout(() => playOpponentMove(requestId), 650);
}
function playOpponentMove(requestId = state.requestId) {
  if (requestId !== state.requestId || !state.puzzle || !state.game) return;
  const uci = state.puzzle.solution[state.solutionIndex];
  let move = null;
  try { move = makeMove(state.game, uci); } catch (error) { console.error("Invalid opponent puzzle move", error); }
  if (!move) { state.busy = false; setStatus("ادامه این معما معتبر نبود؛ معمای دیگری را امتحان کن.", "!"); turnLabel.textContent = "معما متوقف شد"; renderBoard(); return; }
  state.lastMove = move; state.solutionIndex += 1; state.busy = false; setStatus("پاسخ حریف را دیدی؛ حالا بهترین ادامه را پیدا کن.", "✦"); showPuzzleMeta(); renderBoard();
}
function resetPuzzle() {
  if (!state.initialFen) return;
  state.requestId += 1; if (state.opponentTimer) { clearTimeout(state.opponentTimer); state.opponentTimer = null; }
  state.game = new Chess(state.initialFen); state.solutionIndex = state.puzzle.opponentFirst ? 1 : 0; state.selectedSquare = null; state.selectedMoves = []; state.lastMove = null; state.busy = false; state.hintUsed = false; hintBox.hidden = true;
  setStatus("معما آماده است؛ بهترین حرکت را پیدا کن.", "✦"); showPuzzleMeta(); renderBoard();
  if (state.puzzle.opponentFirst) playOpponentMove(state.requestId);
}
function moveToPersianHint(uci) { return `راهنما: مهره‌ای از خانه ${uci.slice(0, 2).toUpperCase()} به سمت ${uci.slice(2, 4).toUpperCase()} حرکت می‌کند.`; }
function showHint() { if (!state.puzzle || state.solutionIndex >= state.puzzle.solution.length) return; const nextMove = state.puzzle.solution[state.solutionIndex]; hintBox.textContent = state.hintUsed ? `حرکت پیشنهادی: ${nextMove.slice(0, 2)} → ${nextMove.slice(2, 4)}` : moveToPersianHint(nextMove); hintBox.hidden = false; state.hintUsed = true; }

async function loadPuzzle() {
  const requestId = ++state.requestId;
  const levelKey = difficultyElement.value;
  if (state.opponentTimer) { clearTimeout(state.opponentTimer); state.opponentTimer = null; }
  state.busy = true; setStatus("در حال دریافت یک موقعیت تازه...", "↻"); turnLabel.textContent = "لطفاً کمی صبر کن"; newPuzzleButton.disabled = true; difficultyElement.disabled = true;
  try {
    const puzzle = await fetchRandomPuzzle(levelKey);
    if (requestId !== state.requestId) return;
    state.puzzle = puzzle; state.initialFen = puzzle.fen; state.game = new Chess(puzzle.fen); state.solutionIndex = puzzle.opponentFirst ? 0 : 0; state.orientation = state.game.turn(); state.selectedSquare = null; state.selectedMoves = []; state.lastMove = null; state.hintUsed = false; hintBox.hidden = true; setStatus("معما آماده است؛ بهترین حرکت را پیدا کن.", "✦"); showPuzzleMeta(); renderBoard();
    if (puzzle.opponentFirst) playOpponentMove(requestId);
  } catch (error) {
    console.error(error); if (requestId !== state.requestId) return;
    const fallback = FALLBACK_PUZZLES.find((puzzle) => puzzle.rating >= LEVELS[levelKey].min && puzzle.rating <= LEVELS[levelKey].max) || FALLBACK_PUZZLES[1];
    state.puzzle = fallback; state.initialFen = fallback.fen; state.game = new Chess(fallback.fen); state.solutionIndex = 0; state.orientation = state.game.turn(); setStatus("از معماهای ذخیره‌شده استفاده شد.", "!"); showPuzzleMeta(); renderBoard();
  } finally { if (requestId === state.requestId) { state.busy = false; newPuzzleButton.disabled = false; difficultyElement.disabled = false; } }
}
newPuzzleButton.addEventListener("click", loadPuzzle); resetButton.addEventListener("click", resetPuzzle); flipButton?.addEventListener("click", () => { state.orientation = state.orientation === "w" ? "b" : "w"; renderBoard(); }); hintButton.addEventListener("click", showHint); difficultyElement.addEventListener("change", loadPuzzle); loadPuzzle();
