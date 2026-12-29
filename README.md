# Mirror Chess

A free, browser-based chess site with a local personal-style model.

## Publish / update
GitHub Pages is configured from the `main` branch root. Commits to main are published automatically:
https://vipilucho.github.io/mirror-chess/

## Run locally
Open the repository folder in a terminal and run:
`python -m http.server 8000`
Then open http://localhost:8000.

## How to play
1. Open the website and wait for the board to load.
2. Select a time control and choose whether to play White, Black, or Random.
3. Click a piece, then click a highlighted destination square. The AI replies automatically.
4. Use New game to restart with the selected clock. Takeback undoes the last move pair.
5. Choose Green, Wood, or Slate board colours. Use the rotate button to flip the board.
6. Import PGN files in the Import more games panel. They are stored in this browser's local storage and are not uploaded.

## AI notes
The AI generates legal moves with chess.js, scores candidate moves with a shallow minimax search and material/centralisation evaluation, and gives a small preference to moves seen in your imported games at matching positions. This is a lightweight browser AI, not Stockfish and not a perfect clone. It runs locally and requires an internet connection to load chess.js and Lichess piece SVGs.
