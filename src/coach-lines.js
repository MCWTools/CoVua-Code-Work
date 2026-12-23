/* ===== CoachLines: dialogue pools (EN + VI). Tone-sets are {learn,balanced,tryhard}; plain arrays are shared.
   Placeholders: {san} {best} {piece} {open} {name} {rate} {reply} {n} */
(function(root){
'use strict';
const EN={
 start:{
  learn:["Hi, I'm {name}! Take your time, there's no rush. I'll point things out as we go.","Welcome! Think of me as a friendly sparring partner. I'll cheer, warn and explain.","Let's learn something today. Ask yourself one question every move: what is my opponent threatening?","Ready? Play naturally. If you slip, I'll help you spot it, and there's always the Undo button."],
  balanced:["Good luck! I'm {name}. Let's have a proper game.","Let's see what you've got. I'll play fair and talk when something interesting happens.","New game! Develop your pieces, fight for the centre and keep your king safe.","Alright, pieces are set. May the best player win."],
  tryhard:["I'm {name}. I don't go easy. Good luck, you'll need it.","No hints, no mercy. Show me your best.","Let's go. Every mistake gets punished.","You picked the hard coach. Respect. Now prove it."]},
 brilliant:["WOW! A brilliant move! Did you see that coming? Because I didn't.","{san}!! That is a stunning sacrifice. Engine-approved!","Brilliant! That's the kind of move people put in their highlight reels.","Okay, that's genuinely beautiful chess. {san}!!","Whoa. I need a moment. {san} is a brilliant find."],
 great:["Great move! {san} was the only move that kept everything together.","Excellent find! That one was hard to spot.","Sharp! {san} is exactly what the position demanded.","Nice! You found the critical move.","That's the move a strong player finds. Well done!"],
 best:["{san} is the best move. Perfect.","Spot on. The engine's first choice too.","Exactly right! That's the top move.","Precise! You found the best move again.","Textbook. {san} was the move."],
 excellent:["Excellent! {san} is almost the top choice.","Very good move. Barely a difference from the best.","Strong and accurate. I like it.","That's a very solid {san}. Keep going.","Great instincts, that's an excellent move."],
 good:["Fine move. {san} keeps the balance.","Good! Not the very best, but perfectly healthy.","Solid. Nothing wrong with {san}.","Reasonable move. The position stays comfortable.","OK, {san}. I'd have looked at {best} too, but this works."],
 book:["That's a book move! You know your theory.","{san}, a main-line move. Respect.","Standard theory. This is how the masters play it.","Book move. The opening is going exactly as it should."],
 inaccuracy:{
  learn:["Small slip. {san} is a bit inaccurate; {best} was a little more precise. No big deal!","Hmm, not the sharpest. Try to compare candidate moves: {best} was stronger.","That loosens things slightly. Look at {best} next time.","Slight inaccuracy. Remember to ask what the opponent wants before you move."],
  balanced:["A touch inaccurate. {best} was better.","Not your most precise. {best} was the move.","Small inaccuracy, still playable.","Hmm, I'd have gone {best} there."],
  tryhard:["Imprecise. I'll take that gift.","{san}? I was hoping you'd play that.","Sloppy. {best} was right.","Every inaccuracy adds up. I'm counting."]},
 mistake:{
  learn:["Oops, {san} is a mistake. It gives away part of your advantage. Want to take it back? Use Undo and try {best} instead.","That was a mistake. Don't worry, everyone makes them. I can undo it for you if you'd like.","Careful! {san} lets me back into the game. {best} was the safer choice.","Mistake spotted. Look at what your move allows, then try again if you want."],
  balanced:["That's a mistake. {best} was needed.","{san} was a mistake. I'll take advantage of it.","That hurt. You can Undo if you want a second try.","Hmm, that's a real error. {best} was much better."],
  tryhard:["A mistake. Thank you.","{san}? That's going to cost you.","I'll punish that. Gladly.","You really played that? Okay then."]},
 miss:["You missed something strong. {best} was available!","A missed opportunity. {best} would have been much stronger.","There was a winning idea there: {best}. Maybe next time!","Close, but you missed the best continuation: {best}."],
 blunder:{
  learn:["Ouch! {san} is a blunder. Take a breath. Press Undo and look for {best}. It's a great learning moment.","That's a big one. Check what your move leaves hanging. Want to take it back? I'll allow Undo.","Blunder! No worries, this is exactly how we learn. Try again with Undo.","Whoa, wait! That drops material or worse. {best} was the move. Undo is right there."],
  balanced:["That's a blunder. I couldn't believe my luck. There's an Undo button if you want it.","Big mistake. {best} was necessary. Want a redo?","Blunder! The evaluation just jumped. Use Undo if you'd like a do-over.","That changes the game. {san} loses a lot."],
  tryhard:["Blunder. Thanks for the gift.","And that's the game turning. {san}? Really?","Brutal. I won't give you a redo... well, the Undo button exists, but I'd rather you didn't.","I'll take that, with interest."]},
 checkGiven:["Check! Make the king move.","You're putting me in check. Bold!","Check! Nicely done, I have to respond.","A check forces my hand. Smart.","Check. I see what you're doing."],
 checkRecv:{
  learn:["Check! Your king is under attack. You must move it, block, or capture the attacker.","You're in check. Look at three options: capture, block, or run.","Careful, your king is in check. Take your time."],
  balanced:["Check! Watch your king.","You're in check. Respond carefully.","Check. Your move, and make it count."],
  tryhard:["Check. Feeling the pressure?","Your king is in my sights.","Check. Run."]},
 captureGain:["Nice capture! You're winning material.","Free material? I should have seen that coming.","You took it cleanly. Well played.","Another piece off the board, and you're ahead."],
 captureLost:["I got your {piece}. Look after your pieces!","Your {piece} is gone. Did you check if it was protected?","That's a capture for me. Be careful.","I'll happily take that {piece}."],
 trade:["A fair trade. Trading when ahead is a great idea.","Pieces coming off. The position gets simpler.","An even exchange. Let's see who benefits."],
 castle:["Castling! King to safety and the rook joins the party.","Smart. A safe king is a happy king.","Good, castle early, castle often.","King tucked away. Now the real fight begins."],
 promo:["A promotion! The pawn's journey is complete.","You made a new piece. Impressive!","The pawn reaches the end. A queen is almost always the best choice."],
 hangWarn:["Careful, your {piece} is hanging!","Heads up: your {piece} can be captured for free.","Your {piece} is unprotected and under attack.","Check your {piece}. It needs help, protect it or move it."],
 stalemateWarn:["Careful! One of your moves would leave me with no legal move. That's stalemate, a draw. You're winning, don't throw it away!","Stalemate alert! If I have no moves and I'm not in check, the game is a draw. Choose carefully.","Watch out! You're close to a stalemate. Give my king some room, or give check instead.","Carefully, you can end up in a stalemate here. Think about leaving me one legal move."],
 mateWarn:{
  learn:["Danger! I can see a checkmate coming. Look at my queen and rooks near your king.","Be careful: your king is in real danger. Look for my threats before you move.","There's a mating idea against you. Defend your king!"],
  balanced:["Your king is in serious danger.","Watch your king. Something nasty is coming.","Mate is in the air. Defend!"],
  tryhard:["Checkmate is coming. Can you stop it?","Your king doesn't have long.","Tick tock. Your king is running out of squares."]},
 winning:{
  learn:["You're doing great! Keep the pressure, trade pieces and avoid silly tricks.","You're clearly better. Stay calm and keep your pieces protected.","Great position. Remember: when ahead, trade pieces and keep it simple."],
  balanced:["You're on top now. Don't relax!","You've got a clear edge. Convert it.","I'm in trouble, you've played well."],
  tryhard:["Fine, you're ahead. Don't get comfortable.","Enjoy it while it lasts.","You're better. But the game isn't over."]},
 losing:{
  learn:["It's tough right now, but don't give up! Look for tactics and protect your weak pieces.","You're a bit behind. Keep making solid moves; games turn around all the time.","Stay calm. Defend carefully and wait for my mistakes."],
  balanced:["You're behind. Try to complicate things.","The position is difficult for you. Fight on.","I have the advantage, but I can still slip."],
  tryhard:["You're losing. Resign? ...No? Fine.","This is going my way.","Almost too easy."]},
 goodGame:["You're playing a good game!","Nice game so far. This is close!","Solid play. I'm having to think here.","You're playing a good game. Keep it up.","This is a proper fight. I like it!","I can feel the tension. Great game."],
 botResign:["I can resign but I won't. Not yet!","I'm in deep trouble... I could resign but I won't. Show me how you finish this.","This looks bad for me. I could resign, but where's the fun in that?","I'm losing, but I'll fight to the end.","Okay, you're crushing me. I could resign but I won't."],
 botBlunder:{
  learn:["Oh no, I messed that up! Did you notice what I left open?","Whoops, my mistake. Take your chance!","I slipped there. Can you find the best reply?"],
  balanced:["Hmm, that wasn't great from me.","I think I missed something.","Oops. That's a gift if you can use it."],
  tryhard:["...That wasn't supposed to happen.","A rare slip. Don't get used to it.","Hm. Okay, you earned that."]},
 botStrong:["Did you see that coming?","That's my best move so far.","Hope you saw that threat.","Boom. I have a plan."],
 opening:["That's the {open}.","We're in the {open}. Classic!","Ah, the {open}. Do you know the main ideas?","{open}, a well-known opening."],
 undo:["Rewinding. Everyone deserves a second chance. (This game won't count for Elo.)","Okay, take that back. Think again, what's the opponent threatening?","Undo. Fresh start for that move.","Back we go. Try a different idea."],
 testOn:["Test mode on! Make a move on the board. Nothing counts until you commit.","Sandbox time. Try any move, I'll rate it and show what happens next.","Test mode: I'll tell you how good a move is, what I'd reply, and what you should do next.","Experiment freely! Moves here are not played for real."],
 testOff:["Back to the real game.","Test mode off. Your game continues.","Done testing. Now choose your real move!"],
 testRate:["If you play {san}, it's {rate}. I'd reply {reply}.","{san} would be {rate}. My answer: {reply}.","Testing {san}: {rate}. Expect {reply} from me."],
 think:["Take your time, there's a lot going on here.","Hmm, long think. Tricky position?","No rush. Quality over speed."],
 idle:["Remember: knights on the rim are dim.","Don't forget to develop all your pieces before attacking.","Rooks love open files.","Control the centre and the game follows.","Before every move: checks, captures, threats.","Pawns can't move backwards. Think before pushing them.","A knight fork can win a queen. Watch your back rank too!"],
 levelSwitch:["Switched. {name} here. Let's go!","{name} taking over.","New coach, same board."],
 endWin:{
  learn:["You won! Fantastic game! Let's review it together and see what you did right.","Checkmate! Well deserved. Want to see the review?","Congratulations! You played really well."],
  balanced:["Well played, you won. Good game!","Nice win. I'll get you next time.","That was a good fight. You earned it."],
  tryhard:["...You won. Rematch. Now.","Hm. You got me. Don't get used to it.","Impressive. I'm not happy about it, but impressive."]},
 endLose:{
  learn:["Good try! Losing is part of learning. Let's review and find what to improve.","You did well to the end. Check the review to see where it turned.","Don't be discouraged. Every strong player lost many games."],
  balanced:["I got you this time. Good game, want a rematch?","Good game. Let's check the review.","That's the game. Well fought."],
  tryhard:["Checkmate. As expected.","Too easy. Come back stronger.","Better luck next time. Or not."]},
 endDraw:["A draw. Fair result.","Draw! That was close.","Nobody wins this time. Shall we review it?"],
 resign:["Resigning is brave too. Let's review what happened.","Okay, game over. Good effort.","Fair enough. Let's learn from this one."]
};
const VI={
 start:{
  learn:["Chào bạn, mình là {name}! Cứ thong thả, mình sẽ nhắc bạn khi cần.","Chào mừng! Cứ xem mình như bạn tập cờ thân thiện: mình khen, cảnh báo và giải thích.","Hôm nay cùng học nhé. Mỗi nước hãy tự hỏi: đối thủ đang đe dọa gì?","Sẵn sàng chưa? Cứ chơi tự nhiên, nếu lỡ sai mình sẽ giúp bạn nhận ra, và luôn có nút Hoàn tác."],
  balanced:["Chúc may mắn! Mình là {name}. Đánh một ván cho ra trò nhé.","Xem bạn có gì nào. Mình chơi công bằng và chỉ nói khi có chuyện hay.","Ván mới! Phát triển quân, tranh trung tâm và giữ Vua an toàn.","Được rồi, quân đã xếp. Người giỏi hơn sẽ thắng."],
  tryhard:["Mình là {name}. Mình không nhường đâu. Chúc may mắn, bạn sẽ cần đấy.","Không gợi ý, không thương tiếc. Cho mình xem bản lĩnh nào.","Bắt đầu. Mỗi sai lầm đều bị trừng phạt.","Bạn chọn coach khó nhất. Nể đấy. Giờ chứng minh đi."]},
 brilliant:["WOW! Nước đi xuất sắc! Bạn tính trước được hả? Vì mình thì không!","{san}!! Một đòn hy sinh tuyệt đẹp. Engine cũng gật đầu!","Brilliant! Kiểu nước này đáng đưa vào bộ sưu tập hay nhất.","Được rồi, cờ thế này thật sự đẹp. {san}!!","Khoan, để mình hoàn hồn. {san} là một phát hiện xuất sắc."],
 great:["Nước hay! {san} là nước duy nhất giữ được thế cờ.","Phát hiện tuyệt! Nước này rất khó thấy.","Sắc bén! {san} đúng là thứ thế cờ đòi hỏi.","Hay lắm! Bạn tìm ra nước then chốt.","Đây là nước của người chơi giỏi. Làm tốt lắm!"],
 best:["{san} là nước tốt nhất. Hoàn hảo.","Chuẩn luôn. Cũng là lựa chọn số một của engine.","Chính xác! Đó là nước tốt nhất.","Chuẩn xác! Bạn lại tìm ra nước tốt nhất.","Sách giáo khoa. {san} là nước đúng."],
 excellent:["Rất tốt! {san} gần như là lựa chọn hàng đầu.","Nước đi rất hay, gần như ngang nước tốt nhất.","Mạnh và chính xác. Mình thích.","{san} rất chắc chắn. Cứ thế nhé.","Trực giác tốt, nước này rất ổn."],
 good:["Nước ổn. {san} giữ thế cân bằng.","Tốt! Chưa phải hay nhất nhưng hoàn toàn lành mạnh.","Chắc chắn. {san} không có gì sai.","Nước hợp lý. Thế cờ vẫn thoải mái.","Được, {san}. Mình cũng cân nhắc {best} nhưng nước này vẫn ổn."],
 book:["Đó là nước trong sách! Bạn nắm lý thuyết rồi.","{san}, nước chính của khai cuộc. Nể.","Lý thuyết chuẩn. Các cao thủ cũng đi vậy.","Nước trong sách. Khai cuộc diễn ra đúng như mong đợi."],
 inaccuracy:{
  learn:["Trượt nhẹ thôi. {san} hơi thiếu chính xác, {best} chuẩn hơn một chút. Không sao đâu!","Hmm, chưa sắc. Hãy so sánh vài nước ứng viên: {best} mạnh hơn.","Nước này làm thế cờ lỏng hơn một chút. Lần sau xem {best} nhé.","Thiếu chính xác nhẹ. Nhớ hỏi đối thủ muốn gì trước khi đi."],
  balanced:["Hơi thiếu chính xác. {best} tốt hơn.","Chưa chuẩn lắm. {best} mới là nước đúng.","Thiếu chính xác nhỏ, vẫn chơi được.","Hmm, mình sẽ đi {best} ở đây."],
  tryhard:["Thiếu chính xác. Mình nhận món quà này.","{san}? Đúng là điều mình mong.","Cẩu thả. {best} mới đúng.","Mỗi lỗi nhỏ cộng dồn lại. Mình đang đếm."]},
 mistake:{
  learn:["Ôi, {san} là một sai lầm. Nó làm mất một phần lợi thế. Muốn đi lại không? Bấm Hoàn tác rồi thử {best} nhé.","Đó là sai lầm. Đừng lo, ai cũng mắc. Mình có thể hoàn tác giúp bạn nếu muốn.","Cẩn thận! {san} cho mình cơ hội quay lại ván. {best} an toàn hơn.","Phát hiện sai lầm. Xem nước đi của bạn cho phép gì, rồi thử lại nếu muốn."],
  balanced:["Đó là sai lầm. Cần {best}.","{san} là sai lầm. Mình sẽ tận dụng.","Đau đấy. Bạn có thể Hoàn tác nếu muốn thử lại.","Hmm, lỗi thật sự. {best} tốt hơn nhiều."],
  tryhard:["Một sai lầm. Cảm ơn nhé.","{san}? Cái giá không rẻ đâu.","Mình sẽ trừng phạt nước đó. Vui vẻ.","Bạn thật sự đi nước đó à? Được thôi."]},
 miss:["Bạn bỏ lỡ nước mạnh. {best} đã có sẵn!","Một cơ hội bị bỏ lỡ. {best} sẽ mạnh hơn nhiều.","Có ý tưởng thắng ở đó: {best}. Lần sau nhé!","Gần đúng, nhưng bạn bỏ lỡ hướng tốt nhất: {best}."],
 blunder:{
  learn:["Ôi! {san} là blunder. Hít thở nào. Bấm Hoàn tác và tìm {best}. Đây là bài học rất hay.","Lỗi lớn đấy. Xem nước vừa rồi để hở gì. Muốn đi lại? Mình cho phép Hoàn tác.","Blunder! Đừng lo, đây chính là cách ta học. Thử lại bằng Hoàn tác nhé.","Khoan! Nước này mất quân hoặc tệ hơn. {best} mới đúng. Nút Hoàn tác ngay đó."],
  balanced:["Blunder rồi. Mình không tin nổi vận may. Có nút Hoàn tác nếu bạn muốn.","Sai lầm lớn. Cần {best}. Muốn đi lại không?","Blunder! Đánh giá vừa thay đổi hẳn. Dùng Hoàn tác nếu muốn làm lại.","Ván cờ đổi chiều rồi. {san} mất rất nhiều."],
  tryhard:["Blunder. Cảm ơn món quà.","Và ván cờ xoay chiều. {san}? Thật sao?","Tàn nhẫn. Mình không cho đi lại... à nút Hoàn tác vẫn có, nhưng mình mong bạn đừng dùng.","Mình nhận cả vốn lẫn lời."]},
 checkGiven:["Chiếu! Vua phải di chuyển.","Bạn chiếu mình. Dạn thật!","Chiếu! Hay lắm, mình phải đáp lại.","Nước chiếu ép mình. Khôn đấy.","Chiếu. Mình hiểu ý bạn rồi."],
 checkRecv:{
  learn:["Chiếu! Vua bạn đang bị tấn công. Bạn phải di chuyển Vua, chặn, hoặc ăn quân chiếu.","Bạn đang bị chiếu. Có 3 lựa chọn: ăn, chặn hoặc chạy.","Cẩn thận, Vua bạn đang bị chiếu. Cứ từ từ."],
  balanced:["Chiếu! Coi chừng Vua nhé.","Bạn đang bị chiếu. Đáp cẩn thận.","Chiếu. Tới lượt bạn, đi cho chuẩn."],
  tryhard:["Chiếu. Thấy áp lực chưa?","Vua bạn nằm trong tầm ngắm.","Chiếu. Chạy đi."]},
 captureGain:["Ăn đẹp! Bạn đang lời quân.","Quân miễn phí? Lẽ ra mình phải thấy.","Bạn ăn gọn gàng. Chơi hay.","Thêm một quân rời bàn, và bạn đang hơn."],
 captureLost:["Mình ăn được {piece} của bạn. Nhớ bảo vệ quân nhé!","{piece} của bạn mất rồi. Bạn đã kiểm tra nó có được bảo vệ không?","Mình ăn quân này. Cẩn thận nhé.","Mình sẵn lòng nhận {piece} đó."],
 trade:["Đổi quân công bằng. Khi đang hơn, đổi quân là ý hay.","Quân rời bàn. Thế cờ đơn giản hơn.","Một cuộc đổi ngang. Xem ai hưởng lợi."],
 castle:["Nhập thành! Vua an toàn và Xe vào cuộc.","Khôn đấy. Vua an toàn là Vua vui vẻ.","Tốt, nhập thành sớm.","Vua đã vào chỗ trú. Giờ trận chiến thật sự bắt đầu."],
 promo:["Phong cấp! Hành trình của Tốt hoàn thành.","Bạn tạo quân mới. Ấn tượng!","Tốt đã tới cuối bàn. Phong Hậu hầu như luôn là lựa chọn tốt nhất."],
 hangWarn:["Cẩn thận, {piece} của bạn đang bị hở!","Lưu ý: {piece} của bạn có thể bị ăn miễn phí.","{piece} của bạn không được bảo vệ và đang bị tấn công.","Kiểm tra {piece} đi. Nó cần được bảo vệ hoặc di chuyển."],
 stalemateWarn:["Cẩn thận! Một nước của bạn sẽ khiến mình hết nước đi. Đó là hòa pat! Bạn đang thắng, đừng làm hỏng.","Cảnh báo hòa pat! Nếu mình hết nước đi mà không bị chiếu thì ván hòa. Chọn kỹ nhé.","Coi chừng! Bạn gần với hòa pat. Chừa cho Vua mình chút chỗ, hoặc chiếu.","Cẩn thận, bạn có thể rơi vào hòa pat ở đây. Hãy chừa cho mình một nước đi hợp lệ."],
 mateWarn:{
  learn:["Nguy hiểm! Mình thấy đường chiếu hết. Nhìn Hậu và Xe của mình gần Vua bạn xem.","Cẩn thận: Vua bạn thật sự nguy hiểm. Tìm các đe dọa của mình trước khi đi.","Có ý tưởng chiếu hết nhắm vào bạn. Hãy bảo vệ Vua!"],
  balanced:["Vua bạn đang nguy hiểm nghiêm trọng.","Coi chừng Vua. Có thứ khó chịu đang tới.","Chiếu hết đang rình. Phòng thủ đi!"],
  tryhard:["Chiếu hết đang tới. Bạn cản được không?","Vua bạn không còn lâu đâu.","Tích tắc. Vua bạn hết ô để chạy."]},
 winning:{
  learn:["Bạn đang chơi rất tốt! Giữ áp lực, đổi quân và tránh bẫy ngớ ngẩn.","Bạn rõ ràng đang hơn. Bình tĩnh và giữ quân được bảo vệ.","Thế cờ đẹp. Nhớ: khi hơn, hãy đổi quân và đơn giản hóa."],
  balanced:["Giờ bạn đang chiếm ưu thế. Đừng chủ quan!","Bạn có lợi thế rõ ràng. Hãy chuyển hóa nó.","Mình gặp rắc rối rồi, bạn chơi tốt."],
  tryhard:["Ừ, bạn đang hơn. Đừng thoải mái quá.","Tận hưởng khi còn được.","Bạn hơn. Nhưng ván chưa hết."]},
 losing:{
  learn:["Giờ hơi khó, nhưng đừng bỏ cuộc! Tìm chiến thuật và bảo vệ quân yếu.","Bạn hơi thua kém. Cứ đi chắc chắn; ván cờ đổi chiều thường xuyên mà.","Bình tĩnh. Phòng thủ cẩn thận và chờ mình sai."],
  balanced:["Bạn đang kém. Thử làm phức tạp thế cờ.","Thế cờ khó cho bạn. Chiến đấu tiếp.","Mình hơn, nhưng vẫn có thể trượt."],
  tryhard:["Bạn đang thua. Đầu hàng? ...Không? Được.","Mọi thứ đang theo ý mình.","Gần như quá dễ."]},
 goodGame:["Bạn đang chơi một ván hay!","Ván đấu đẹp. Rất cân bằng!","Chơi chắc chắn. Mình phải suy nghĩ đấy.","Bạn đang chơi hay lắm. Cứ thế nhé.","Một trận đấu thực sự. Mình thích!","Mình cảm nhận được căng thẳng. Ván hay."],
 botResign:["Mình có thể đầu hàng nhưng mình sẽ không. Chưa đâu!","Mình đang gặp rắc rối lớn... có thể đầu hàng nhưng mình không làm. Cho mình xem bạn kết thúc ra sao.","Trông tệ cho mình. Có thể xin thua nhưng vậy còn gì vui.","Mình đang thua, nhưng sẽ chiến đấu đến cùng.","Được rồi, bạn đang nghiền mình. Mình có thể đầu hàng nhưng mình không."],
 botBlunder:{
  learn:["Ôi không, mình đi hỏng rồi! Bạn có thấy mình để hở gì không?","Úi, lỗi của mình. Nắm lấy cơ hội đi!","Mình trượt rồi. Bạn tìm được nước đáp tốt nhất không?"],
  balanced:["Hmm, nước đó không hay từ phía mình.","Hình như mình bỏ sót gì đó.","Úi. Đó là món quà nếu bạn dùng được."],
  tryhard:["...Chuyện đó không nên xảy ra.","Một lần trượt hiếm hoi. Đừng quen.","Hm. Được, bạn xứng đáng."]},
 botStrong:["Bạn thấy trước chưa?","Đó là nước hay nhất của mình từ đầu tới giờ.","Hy vọng bạn thấy đe dọa đó.","Bùm. Mình có kế hoạch."],
 opening:["Đây là {open}.","Chúng ta đang ở {open}. Kinh điển!","À, {open}. Bạn biết ý tưởng chính chưa?","{open}, một khai cuộc nổi tiếng."],
 undo:["Tua lại. Ai cũng xứng đáng có cơ hội thứ hai. (Ván này sẽ không tính Elo.)","Được, lấy lại nước đó. Nghĩ lại: đối thủ đang đe dọa gì?","Hoàn tác. Làm lại nước đó từ đầu.","Quay lại nào. Thử ý tưởng khác."],
 testOn:["Bật Test mode! Đi thử một nước trên bàn. Chưa tính gì cho tới khi bạn xác nhận.","Giờ là hộp cát. Đi thử bất kỳ nước nào, mình sẽ chấm điểm và cho xem chuyện gì xảy ra tiếp.","Test mode: mình sẽ nói nước đó tốt cỡ nào, mình sẽ đáp ra sao và bạn nên đi tiếp thế nào.","Thử nghiệm thoải mái! Nước ở đây không đi thật."],
 testOff:["Quay lại ván thật.","Tắt Test mode. Ván của bạn tiếp tục.","Thử xong rồi. Giờ chọn nước thật nào!"],
 testRate:["Nếu bạn đi {san}, đó là nước {rate}. Mình sẽ đáp {reply}.","{san} sẽ là nước {rate}. Mình trả lời: {reply}.","Thử {san}: {rate}. Chờ {reply} từ mình."],
 think:["Cứ từ từ, thế cờ phức tạp lắm.","Hmm, nghĩ lâu đấy. Thế cờ khó à?","Không vội. Chất lượng quan trọng hơn tốc độ."],
 idle:["Nhớ: Mã ở rìa bàn thì yếu.","Đừng quên phát triển hết quân trước khi tấn công.","Xe thích cột mở.","Kiểm soát trung tâm thì ván cờ theo sau.","Trước mỗi nước: chiếu, ăn, đe dọa.","Tốt không đi lùi được. Nghĩ trước khi đẩy.","Đòn đôi của Mã có thể ăn Hậu. Cũng canh hàng cuối nhé!"],
 levelSwitch:["Đổi rồi. {name} đây. Bắt đầu!","{name} tiếp quản.","Coach mới, bàn cờ cũ."],
 endWin:{
  learn:["Bạn thắng rồi! Ván tuyệt vời! Cùng xem lại để biết bạn đã làm đúng gì.","Chiếu hết! Xứng đáng. Muốn xem phân tích không?","Chúc mừng! Bạn chơi rất tốt."],
  balanced:["Chơi hay, bạn thắng. Ván đẹp!","Thắng đẹp. Lần sau mình sẽ gỡ.","Một trận chiến hay. Bạn xứng đáng."],
  tryhard:["...Bạn thắng. Tái đấu. Ngay.","Hm. Bạn hạ được mình. Đừng quen.","Ấn tượng. Mình không vui, nhưng ấn tượng."]},
 endLose:{
  learn:["Cố gắng tốt! Thua cũng là một phần của học. Cùng xem lại và tìm chỗ cải thiện.","Bạn đã chơi tốt đến cuối. Xem phân tích để biết ván đổi chiều ở đâu.","Đừng nản. Mọi cao thủ đều từng thua rất nhiều ván."],
  balanced:["Lần này mình thắng. Ván hay, tái đấu không?","Ván hay. Cùng xem phân tích nhé.","Hết ván rồi. Đánh hay lắm."],
  tryhard:["Chiếu hết. Như dự kiến.","Quá dễ. Quay lại mạnh hơn đi.","Chúc may mắn lần sau. Hoặc không."]},
 endDraw:["Hòa. Kết quả công bằng.","Hòa! Sít sao thật.","Lần này không ai thắng. Xem lại ván nhé?"],
 resign:["Đầu hàng cũng cần dũng khí. Cùng xem lại chuyện gì đã xảy ra.","Được rồi, hết ván. Cố gắng tốt.","Công bằng thôi. Học từ ván này nhé."]
};
const RATE={en:{brilliant:'a brilliant move',great:'a great move',best:'the best move',excellent:'an excellent move',good:'a good move',book:'a book move',inaccuracy:'an inaccuracy',mistake:'a mistake',miss:'a missed chance',blunder:'a blunder'},
 vi:{brilliant:'xuất sắc',great:'rất hay',best:'tốt nhất',excellent:'rất tốt',good:'tốt',book:'trong sách khai cuộc',inaccuracy:'thiếu chính xác',mistake:'sai lầm',miss:'bỏ lỡ cơ hội',blunder:'blunder'}};
const NAMES={learn:{en:'a gentle teacher',vi:'thầy giáo hiền'},balanced:{en:'a fair sparring partner',vi:'bạn tập công bằng'},tryhard:{en:'a ruthless rival',vi:'đối thủ không nhân nhượng'}};
function pick(a){return a[Math.floor(Math.random()*a.length)];}
/* get a line (avoids repeating the previous one of the same category) */
const last={};
function line(lang,cat,level,vars){
  const set=(lang==='vi'?VI:EN)[cat];if(!set)return '';
  const arr=Array.isArray(set)?set:(set[level]||set.balanced||[]);
  if(!arr.length)return '';
  let s,tries=0;do{s=pick(arr);tries++;}while(arr.length>1&&last[lang+cat]===s&&tries<6);
  last[lang+cat]=s;
  return s.replace(/\{(\w+)\}/g,(m,k)=>vars&&vars[k]!=null?vars[k]:'');
}
function count(){let n=0;const c=o=>{for(const k in o){const v=o[k];if(Array.isArray(v))n+=v.length;else if(typeof v==='object')c(v);}};c(EN);c(VI);return n;}
root.CoachLines={EN,VI,RATE,NAMES,line,count};
})(typeof self!=='undefined'?self:this);
