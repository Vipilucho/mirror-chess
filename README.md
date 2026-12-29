# Mirror Chess

A free, browser-based chess site with a personal-style chess AI.

## Publish
GitHub Pages is configured from the `main` branch root:
https://vipilucho.github.io/mirror-chess/

## Run locally
Run `python -m http.server 8000` in the repository folder, then open http://localhost:8000.

## How to play
1. Open the website and choose a time control.
2. Choose White, Black, or Random.
3. Click a piece, then a highlighted destination square. The AI replies automatically.
4. Use New game to restart. Takeback undoes the last move pair.
5. Change the board theme or flip the board.
6. Import additional PGN files in the profile panel. Imported files are stored in this browser only.

## Personal style profile
The public `training-profile.json` contains an aggregated opening and move-context profile derived from 352 of Vipilucho's Live Chess games (10,673 moves). It contains move-choice counts for recurring positions, not the original PGN files or opponents' full game records.

The browser AI combines:
- A legal-move search with alpha-beta minimax and capture/check extensions.
- Material, pawn advancement, piece activity, bishop-pair, and king-safety evaluation.
- A preference for the player's historically common moves when the current position matches the training profile.
- A safety window that prevents style imitation from overriding a clearly stronger move by a large margin.

This is a lightweight personal-style engine, not a neural-network clone or Stockfish. It prioritizes resembling recorded choices while avoiding obvious material blunders. Additional PGNs can be imported locally; they are not uploaded to the repository.

## Dependencies
The site loads chess.js and Lichess piece SVGs from their public CDNs, so an internet connection is needed.
