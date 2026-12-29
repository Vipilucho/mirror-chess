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
4. Use New game to restart. Takeback restores the clocks from before the undone move or move pair.
5. Change the board theme or flip the board.
6. Import additional PGN files in the profile panel. Imported files are stored in this browser only.

## Personal style profile
The public `training-profile.json` contains:
- Core style statistics from 352 Live Chess games (10,680 moves).
- Opening and position-context choices aggregated from all 435 games in the supplied archive.
- 3,964 recurring move contexts, including London System, Queen's Gambit and King's Indian-style move orders.

The profile contains aggregated move-choice counts, not original PGN files or opponents' full game records.

## AI engine
- Search runs in a dedicated Web Worker so engine calculation does not freeze the board or clock.
- Iterative-deepening alpha-beta search with a transposition table and capture/check quiescence.
- Material, pawn structure, passed pawns, piece activity, bishop pair and king-safety evaluation.
- Personal move preferences are used as a style prior, with a tactical safety window.
- Variable response delay makes the AI's moves feel less mechanical.

This is a lightweight personal-style engine, not a neural-network clone or Stockfish. It tries to balance recorded choices with sensible chess moves.

## Clocks
Clocks use elapsed real time rather than counting timer intervals. They are synchronised before every move and when the page becomes visible again. Time increments are added after a legal move, and takebacks restore the previous clock snapshots.

## Dependencies
The site loads chess.js and Lichess piece SVGs from their public CDNs, so an internet connection is needed.
