'use strict';
/* Loads the game's own browser modules (rules, Elo model, move classifier, opening book) into a
   Node vm context, so the agent uses exactly the same chess logic as the app. */
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = path.join(__dirname, '..', 'src');
const ctx = vm.createContext({ console, Math, Date, JSON });
ctx.self = ctx;
for (const f of ['rules.js', 'core.js', 'analysis.js', 'insight.js', 'book.js', 'build_book.js']) {
  vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), ctx, { filename: f });
}
const { Chess, Core, Analysis, BookData, BookBuild, Insight } = ctx;
const book = BookBuild.buildBook(Chess, BookData.BOOK_LINES);
module.exports = { Chess, Core, Analysis, Insight, book, Pos: Chess.Pos };
