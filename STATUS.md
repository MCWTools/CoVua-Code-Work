# Cờ Vua Master 1.4.0 — status (2026-12-04)

Source: `covua-master/covua` (extracted from `Downloads/CoVuaMaster-npm.zip`; original zip untouched).

Done and verified
- Chat box in multiplayer (`src/app-k.js`, template, style.css, hooks in app-m.js/app-b.js/app-c.js): left of board on PC,
  under the board on narrow screens, own messages right / opponent left, placeholder + Enter button + Enter key.
  Verified in headless Edge against a live relay (desktop + 420px layout, no JS errors).
- Loopback (127.0.0.1) is probed so a virtual room on the same PC appears in the Multiplayer list.
- Agent API (`agent/`): rooms, board, PNG, moves, legality check, play, analysis, forced move, review/classification,
  Elo play, chat, resign/draw/undo, long-poll events. Verified agent<->agent, agent<->real app UI, Python and Go relays.
- Setup fix: shortcuts were never created because WScript.Shell cannot save a `.lnk` with a non-ANSI name ("Cờ Vua
  Master.lnk"). Now created under an ASCII name and renamed by Go; Desktop path asked from Windows (OneDrive-safe);
  errors are reported instead of ignored.

Not verified
- The installer GUI itself was not run end to end (only its shortcut routine). The new exe window was not launched.
- Connection resume (`resume` token) after a dropped socket against the Go relay.
- APK not built.

Build: `tools/go` (portable Go 1.27.4) — `PATH=tools/go/bin GOPATH=tools/gopath`, then
`node build.js && cp dist/chess.html exe/app.html && (cd exe && go build -ldflags="-s -w -H windowsgui" -o CoVuaMaster.exe .)
&& cp exe/CoVuaMaster.exe setup/ && (cd setup && go build -ldflags="-s -w -H windowsgui" -o CoVuaMaster-Setup.exe .)`.

## 1.5.0 (2026-12-04)
Learning mode (src/app-l.js, src/insight.js): setup checkbox "Learning mode" -> in game buttons "Test move" and "Đe dọa".
- Test move: hypothetical moves on the board (nothing is played), rating of the tested move via the same Analysis.classifyMove
  (brilliant/great/best/…/blunder + win% before/after + better move arrow), piece-by-piece attack/defence insight
  (red = can be lost, green = wins material, orange = attacked but defended), Step (engine best move), Back, "Đi nước này" commits it.
- Learning games never change Elo (usedHelp = true).
- Agent: `GET /threats`, CLI `threats` (same insight module).
- Logo (assets/make_logo.js -> logo.svg/ico/png), embedded in exe + setup (rsrc .syso, IconId 1), wizard header, favicon,
  Android mipmaps + adaptive icon.
Verified: headless Edge CDP run (enter Test move, hypothetical Qh5, rating+insight shown, Step plays engine reply, Back x2,
Close leaves real game untouched, threat map toggle, 0 JS errors); `/threats` against a live agent+relay; exe icon resolves (LoadImage id 1).
Not verified: installer GUI end to end, in-game on a phone, APK (Android SDK licence not accepted yet -> not built).

## 1.6.0 (2026-12-06) - Play Coach
- Coach Anton (src/coach-face.js: own vector portrait, smooth silhouette + faint facets, expressions, blink/breathe/nod/hop/shake animation).
- Dialogue: src/coach-lines.js (EN default + VI, ~290 lines, tone sets Learn/Balanced/Tryhard). Panel + logic in src/app-o.js.
- Coach events: opening name, move rating (+ why: develop/defend/attack/check via src/moveinfo.js), Undo + best-move buttons on mistakes,
  check warnings, hanging-piece warning (Learn), stalemate warning, mate warning, winning/losing/good-game, "I can resign but I won't", end of game.
- Adaptive bot (CoachH.eff): Learn eases when you are behind, Balanced tracks your Elo, Tryhard = max(label, your Elo + 150) + 80.
  Rated Elo uses the average effective strength (g.coachAvg). Only ChessBot and Stockfish levels 1-3 are adapted.
- Bot calibration (core.js CAL) made much stronger: label 900 ~ old 1500-1600.
- Test mode: always-on button (not in multiplayer), amber banner + dashed board, rating, opponent predicted reply (red arrows + line),
  your best next moves (blue arrows), and next moves after the predicted reply. Marks game as helped (no Elo gain).
- Review: new "Coach" tab lists every move with opening trail, tags (check/capture/develop/defend/fork/...), better-move hints; EN/VI toggle.
Verified (headless Chromium): game start, coach panel, book-move comment, Test mode flow, resign -> Coach review tab, 0 JS errors.
Not verified: Undo-on-blunder button, Tryhard/Learn warnings in a real long game, installer GUI, APK (Android SDK licence not accepted -> not built).

## 1.8.0 (2026-12-09)
- Chế độ "2 Players" (1 điện thoại): quân bên Đen (phía trên) lật 180°, thanh tên/đồng hồ phía trên cũng lật; không Elo, không bot/coach.
- Giảm đơ Android: phân tích nền chờ bot nghĩ xong, depth/time thấp hơn trên mobile, Hash 8MB, multipv thấp hơn, bỏ drop-shadow SVG.
- Bot mạnh hơn nhiều ở nhãn thấp (core.js CAL: nhãn 500 ≈ ~2000 thật); Elo của bạn tính theo Elo THẬT của bot (Core.realElo).
- Nhận diện system khai cuộc theo thế quân (src/systems.js): London, Jobava London, Colle, Torre, Stonewall, KIA, Catalan, KID/Pirc, Hedgehog...
- Learn from mistake: chỉ lưu lỗi mất >=22% xác suất thắng, tối đa 3 thế/ván; bài "đúng thực ra ổn" (<20%) tự bỏ; nút "Lọc bỏ các lỗi nhẹ" cho danh sách cũ.
Chưa kiểm tra trên điện thoại thật (chỉ headless Chrome + CPU throttle).

- 1.8.1: tắt animation/lật miệng khuôn mặt coach trên mobile (nguyên nhân chính gây đơ).
- 1.8.2: CAL hạ xuống: nhãn 500 ≈ 1500 thật, 900 ≈ 1900.
- 1.8.2: build thêm exe + setup (Go, cross-compile windows/amd64): npm run build:exe / build:setup.
- 1.8.3: vẽ mũi tên chạm-chạm (chạm ô đầu rồi ô đích) + kéo trên cảm ứng có offset 0.6 ô.
- 1.8.4: giữ 0.4s trên bàn cờ (cảm ứng) = bật chế độ vẽ mũi tên, ô đó là điểm đầu; nút ✏ to + có chữ trên mobile.
- 1.9.0: **Hard Learning Mode** (🧠 trong màn chọn chế độ). Sau mỗi nước của bot, ván dừng và hỏi 4 câu sinh từ chính thế cờ: (1) đe dọa (null-move + Stockfish), (2) ăn quân an toàn (qMat + Stockfish), (3) chiếu/chiến thuật (nhận diện fork/ghim/xiên/lộ/loại bỏ quân bảo vệ/hy sinh + Stockfish MultiPV), (4) nước bạn sẽ đi (MultiPV 4 nước, WDL). Training (gợi ý, giải thích từng câu) / Challenge (ẩn đánh giá, chấm điểm sau 4 câu). Bot tự chỉnh ±50 Elo, độ khó đáp án theo từng kỹ năng. Thống kê riêng, thoát & lưu/tiếp tục ván. Code: src/hl-logic.js (logic thuần), src/app-hl.js (UI). Đã gỡ thử nghiệm "If you were".
