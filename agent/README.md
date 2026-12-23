# Cờ Vua Master — Agent API

Headless Node peer that speaks the app's LAN protocol (WebSocket, port 47600) and exposes an HTTP API on
`127.0.0.1:47610` (override: `COVUA_AGENT_PORT`). Needs Node 22+ and `npm install` (Stockfish 19). Edge/Chrome is used
for PNG screenshots.

    node agent/agent.js            # API server (the CLI starts it automatically)
    node agent/covua.js help       # command line client

The agent reuses the app's own modules (`src/rules.js`, `core.js`, `analysis.js`, opening book), so rules, the
ChessBot Elo model and move classification are identical to the app. Stockfish runs as a child process.

## Endpoints (JSON; `GET` unless noted)
| Endpoint | What |
|---|---|
| `/health`, `/state` | phase (`idle/hosting/joining/playing/over`), full game view, clocks, forced move, legal moves, unread chat |
| `POST /room/open` `{color,time,inc,pin,elo,fen}` | open a virtual room (starts the app/relay if needed) |
| `POST /room/join` `{ip,room,pin}`, `/rooms`, `POST /room/close` | join / list / close |
| `/board`, `/board.svg`, `/board.png`, `POST /screenshot` | ASCII+FEN, SVG, PNG (`?flip=1&arrow=e2e4`) |
| `/moves`, `/pgn`, `/legal[?from=e2]` | move list with classifications, PGN, legal moves |
| `/check?move=Nf3` | legal? capture/castle/promotion/check/checkmate/stalemate |
| `POST /move` `{move}` | play a move (UCI or SAN) when it is the agent's turn |
| `/analysis?depth=&multipv=` | Stockfish lines, eval, mate, `forced.legalOnly/onlyGoodMove` |
| `/review?wait=` | brilliant / great / best / excellent / good / book / inaccuracy / miss / mistake / blunder per move + accuracy |
| `GET /threats?side=me\|opp` | exact attack/defence map (engine-free): atRisk, attackedButDefended, undefended, canWinMaterial, opponentThreats, ownThreats |
| `/suggest?elo=` , `POST /autoplay` `{on,elo}` | engine move at an Elo (full ≥3190, UCI_Elo 1320–3190, ChessBot model below) / auto-play |
| `POST /chat` `{text}`, `/chat?since=` | chat |
| `/events?since=N&wait=SEC&types=` | long-poll event stream (`opp_move, chat, draw_offer, undo_request, game_over, ...`) |
| `POST /resign`, `/draw` `{action:offer|accept|decline}`, `/undo` `{action:request|accept|decline}` | game actions |

Chat is a new message `{t:"chat",id,text,ts}` relayed through the existing room protocol; the app shows it in a
chat box (left of the board on PC, under the board on narrow screens).
Claude Code skill: `~/.claude/skills/covua-chess/SKILL.md`.
