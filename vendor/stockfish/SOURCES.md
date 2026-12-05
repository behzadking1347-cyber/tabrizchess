# Stockfish source and license

The browser engine files in this folder come from the official `nmrugg/stockfish.js` browser build, which is an Emscripten/WebAssembly port of Stockfish.

- Repository: https://github.com/nmrugg/stockfish.js
- Release: https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.1
- JavaScript: https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1/stockfish-19-lite-single.js
- WebAssembly: https://github.com/nmrugg/stockfish.js/releases/download/v19.0.1/stockfish-19-lite-single.wasm
- License text: https://raw.githubusercontent.com/nmrugg/stockfish.js/master/Copying.txt
- Lichess browser build reference: https://github.com/lichess-org/stockfish-web

The lite single-threaded build was selected because it works on a static GitHub Pages site without SharedArrayBuffer or cross-origin isolation headers.
