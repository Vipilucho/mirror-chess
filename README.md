# Mirror Chess

Free, browser-based chess with a personal style-clone opponent.

## Features
- Lichess-inspired board, move highlights and responsive layout.
- Bullet, Blitz, Rapid and custom clocks with increment.
- Play as White or Black, board flip, themes, takeback, resign, move history and PGN export.
- Import PGN files from Lichess or Chess.com. Games are analysed locally in your browser.

## Publish with GitHub Pages
1. Open **Settings → Pages** in this repository.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Select branch **main** and folder **/(root)**, then Save.
4. The site should appear at https://vipilucho.github.io/mirror-chess/ after GitHub finishes building.

## Privacy and AI limitations
The repository intentionally contains no personal PGN archive. Import your PGN file using the button on the site. Imported files are stored in that browser's local storage and are not uploaded. Import separately on each device/browser.

The bot prefers a move you played before when it encounters the same position in your imported games. Otherwise it chooses a random legal move. This is an early style-clone prototype, not an exact replica or a strong chess engine.