/* Шахи: рушій правил (UMD: браузер + Node) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ChessEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var FILES = 'abcdefgh';
  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  function isWhite(p) { return !!p && p === p.toUpperCase(); }
  function colorOf(p) { return !p ? null : (p === p.toUpperCase() ? 'w' : 'b'); }
  function sqName(i) { return FILES[i & 7] + (8 - (i >> 3)); }
  function nameToSq(s) { return (8 - +s[1]) * 8 + FILES.indexOf(s[0]); }
  function other(c) { return c === 'w' ? 'b' : 'w'; }

  var KN = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  var KI = [[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
  var DIAG = [[-1,-1],[-1,1],[1,-1],[1,1]];
  var ORTH = [[-1,0],[1,0],[0,-1],[0,1]];

  function Game(fen) {
    this.loadFen(fen || START_FEN);
  }

  Game.prototype.loadFen = function (fen) {
    var parts = String(fen).trim().split(/\s+/);
    var board = new Array(64).fill(null);
    var r = 0, f = 0, i, ch;
    for (i = 0; i < parts[0].length; i++) {
      ch = parts[0][i];
      if (ch === '/') { r++; f = 0; }
      else if (ch >= '1' && ch <= '8') f += +ch;
      else { board[r * 8 + f] = ch; f++; }
    }
    this.board = board;
    this.turn = parts[1] || 'w';
    this.castling = (!parts[2] || parts[2] === '-') ? '' : parts[2];
    this.ep = (!parts[3] || parts[3] === '-') ? -1 : nameToSq(parts[3]);
    this.halfmove = +(parts[4] || 0);
    this.fullmove = +(parts[5] || 1);
    this.history = [];
    this.positionCounts = {};
    this._countPos();
    return this;
  };

  Game.prototype.clone = function () {
    var g = Object.create(Game.prototype);
    g.board = this.board.slice();
    g.turn = this.turn;
    g.castling = this.castling;
    g.ep = this.ep;
    g.halfmove = this.halfmove;
    g.fullmove = this.fullmove;
    g.history = this.history.slice();
    g.positionCounts = Object.assign({}, this.positionCounts);
    return g;
  };

  Game.prototype.posKey = function () {
    return this.board.map(function (p) { return p || '.'; }).join('') + ' ' + this.turn + ' ' + (this.castling || '-') + ' ' + (this.ep >= 0 ? sqName(this.ep) : '-');
  };

  Game.prototype._countPos = function () {
    var k = this.posKey();
    this.positionCounts[k] = (this.positionCounts[k] || 0) + 1;
  };

  Game.prototype.fen = function () {
    var rows = [], empty, p, i, r, f;
    for (r = 0; r < 8; r++) {
      empty = 0; var row = '';
      for (f = 0; f < 8; f++) {
        p = this.board[r * 8 + f];
        if (!p) empty++;
        else { if (empty) { row += empty; empty = 0; } row += p; }
      }
      if (empty) row += empty;
      rows.push(row);
    }
    return rows.join('/') + ' ' + this.turn + ' ' + (this.castling || '-') + ' ' +
      (this.ep >= 0 ? sqName(this.ep) : '-') + ' ' + this.halfmove + ' ' + this.fullmove;
  };

  Game.prototype.kingSquare = function (color) {
    var k = color === 'w' ? 'K' : 'k';
    for (var i = 0; i < 64; i++) if (this.board[i] === k) return i;
    return -1;
  };

  Game.prototype.isAttacked = function (sq, by) {
    var b = this.board, r = sq >> 3, f = sq & 7, i, j, nr, nf, p;
    // пешки
    var pr = by === 'w' ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8) {
      for (var df = -1; df <= 1; df += 2) {
        nf = f + df;
        if (nf < 0 || nf > 7) continue;
        p = b[pr * 8 + nf];
        if (p === (by === 'w' ? 'P' : 'p')) return true;
      }
    }
    // коні
    for (i = 0; i < 8; i++) {
      nr = r + KN[i][0]; nf = f + KN[i][1];
      if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
      p = b[nr * 8 + nf];
      if (p === (by === 'w' ? 'N' : 'n')) return true;
    }
    // король
    for (i = 0; i < 8; i++) {
      nr = r + KI[i][0]; nf = f + KI[i][1];
      if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
      p = b[nr * 8 + nf];
      if (p === (by === 'w' ? 'K' : 'k')) return true;
    }
    // тури/ферзі
    for (i = 0; i < 4; i++) {
      nr = r + ORTH[i][0]; nf = f + ORTH[i][1];
      while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        p = b[nr * 8 + nf];
        if (p) {
          if (colorOf(p) === by && (p === (by === 'w' ? 'R' : 'r') || p === (by === 'w' ? 'Q' : 'q'))) return true;
          break;
        }
        nr += ORTH[i][0]; nf += ORTH[i][1];
      }
    }
    // слони/ферзі
    for (i = 0; i < 4; i++) {
      nr = r + DIAG[i][0]; nf = f + DIAG[i][1];
      while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
        p = b[nr * 8 + nf];
        if (p) {
          if (colorOf(p) === by && (p === (by === 'w' ? 'B' : 'b') || p === (by === 'w' ? 'Q' : 'q'))) return true;
          break;
        }
        nr += DIAG[i][0]; nf += DIAG[i][1];
      }
    }
    return false;
  };

  Game.prototype.inCheck = function (color) {
    var c = color || this.turn, k = this.kingSquare(c);
    if (k < 0) return false;
    return this.isAttacked(k, other(c));
  };

  Game.prototype.genPseudo = function () {
    var b = this.board, us = this.turn, them = other(us), out = [], i, p, t, r, f, nr, nf, j, k;
    for (i = 0; i < 64; i++) {
      p = b[i]; if (!p || colorOf(p) !== us) continue;
      r = i >> 3; f = i & 7; t = p.toUpperCase();
      if (t === 'P') {
        var dir = us === 'w' ? -1 : 1;
        var startRow = us === 'w' ? 6 : 1;
        var promRow = us === 'w' ? 0 : 7;
        nr = r + dir; j = i + dir * 8;
        if (nr >= 0 && nr < 8 && !b[j]) {
          if (nr === promRow) {
            for (k = 0; k < 4; k++) out.push({from: i, to: j, piece: p, promo: 'QRBN'[k], flags: 'p'});
          } else {
            out.push({from: i, to: j, piece: p, flags: ''});
            if (r === startRow && !b[i + dir * 16]) out.push({from: i, to: i + dir * 16, piece: p, flags: 'd'});
          }
        }
        for (var df = -1; df <= 1; df += 2) {
          nf = f + df;
          if (nf < 0 || nf > 7 || nr < 0 || nr >= 8) continue;
          j = nr * 8 + nf;
          if (b[j] && colorOf(b[j]) === them) {
            if (nr === promRow) {
              for (k = 0; k < 4; k++) out.push({from: i, to: j, piece: p, captured: b[j], promo: 'QRBN'[k], flags: 'pc'});
            } else out.push({from: i, to: j, piece: p, captured: b[j], flags: 'c'});
          } else if (j === this.ep) {
            out.push({from: i, to: j, piece: p, captured: us === 'w' ? 'p' : 'P', flags: 'e'});
          }
        }
      } else if (t === 'N' || t === 'K') {
        var offs = t === 'N' ? KN : KI;
        for (k = 0; k < 8; k++) {
          nr = r + offs[k][0]; nf = f + offs[k][1];
          if (nr < 0 || nr > 7 || nf < 0 || nf > 7) continue;
          j = nr * 8 + nf;
          if (!b[j]) out.push({from: i, to: j, piece: p, flags: ''});
          else if (colorOf(b[j]) === them) out.push({from: i, to: j, piece: p, captured: b[j], flags: 'c'});
        }
      } else {
        var dirs = t === 'B' ? DIAG : (t === 'R' ? ORTH : DIAG.concat(ORTH));
        for (k = 0; k < dirs.length; k++) {
          nr = r + dirs[k][0]; nf = f + dirs[k][1];
          while (nr >= 0 && nr < 8 && nf >= 0 && nf < 8) {
            j = nr * 8 + nf;
            if (!b[j]) out.push({from: i, to: j, piece: p, flags: ''});
            else {
              if (colorOf(b[j]) === them) out.push({from: i, to: j, piece: p, captured: b[j], flags: 'c'});
              break;
            }
            nr += dirs[k][0]; nf += dirs[k][1];
          }
        }
      }
    }
    // рокіровка
    var kingSq = us === 'w' ? 60 : 4;
    if (b[kingSq] === (us === 'w' ? 'K' : 'k') && !this.isAttacked(kingSq, them)) {
      if (us === 'w') {
        if (this.castling.indexOf('K') >= 0 && !b[61] && !b[62] && b[63] === 'R' && !this.isAttacked(61, them) && !this.isAttacked(62, them))
          out.push({from: 60, to: 62, piece: 'K', flags: 'k'});
        if (this.castling.indexOf('Q') >= 0 && !b[59] && !b[58] && !b[57] && b[56] === 'R' && !this.isAttacked(59, them) && !this.isAttacked(58, them))
          out.push({from: 60, to: 58, piece: 'K', flags: 'q'});
      } else {
        if (this.castling.indexOf('k') >= 0 && !b[5] && !b[6] && b[7] === 'r' && !this.isAttacked(5, them) && !this.isAttacked(6, them))
          out.push({from: 4, to: 6, piece: 'k', flags: 'k'});
        if (this.castling.indexOf('q') >= 0 && !b[3] && !b[2] && !b[1] && b[0] === 'r' && !this.isAttacked(3, them) && !this.isAttacked(2, them))
          out.push({from: 4, to: 2, piece: 'k', flags: 'q'});
      }
    }
    return out;
  };

  Game.prototype._make = function (m) {
    var b = this.board, us = this.turn, them = other(us);
    var u = {m: m, castling: this.castling, ep: this.ep, half: this.halfmove, full: this.fullmove, capSq: -1, capPiece: null};
    if (m.flags === 'e') {
      u.capSq = m.to + (us === 'w' ? 8 : -8);
      u.capPiece = b[u.capSq];
      b[u.capSq] = null;
    } else if (b[m.to]) {
      u.capSq = m.to; u.capPiece = b[m.to];
    }
    b[m.to] = m.promo ? (us === 'w' ? m.promo : m.promo.toLowerCase()) : m.piece;
    b[m.from] = null;
    if (m.flags === 'k') {
      var rf = us === 'w' ? 63 : 7, rt = us === 'w' ? 61 : 5;
      b[rt] = b[rf]; b[rf] = null; u.rook = [rf, rt];
    } else if (m.flags === 'q') {
      var rf2 = us === 'w' ? 56 : 0, rt2 = us === 'w' ? 59 : 3;
      b[rt2] = b[rf2]; b[rf2] = null; u.rook = [rf2, rt2];
    }
    var c = this.castling;
    if (m.piece === 'K') c = c.replace(/[KQ]/g, '');
    if (m.piece === 'k') c = c.replace(/[kq]/g, '');
    if (m.from === 63 || m.to === 63) c = c.replace('K', '');
    if (m.from === 56 || m.to === 56) c = c.replace('Q', '');
    if (m.from === 7 || m.to === 7) c = c.replace('k', '');
    if (m.from === 0 || m.to === 0) c = c.replace('q', '');
    this.castling = c;
    this.ep = (m.flags === 'd') ? (m.from + m.to) / 2 : -1;
    if (m.piece.toUpperCase() === 'P' || u.capPiece) this.halfmove = 0; else this.halfmove++;
    if (us === 'b') this.fullmove++;
    this.turn = them;
    return u;
  };

  Game.prototype._unmake = function (u) {
    var b = this.board, m = u.m;
    var us = other(this.turn);
    this.turn = us;
    if (u.rook) { b[u.rook[0]] = b[u.rook[1]]; b[u.rook[1]] = null; }
    b[m.from] = m.piece;
    b[m.to] = null;
    if (u.capPiece) b[u.capSq] = u.capPiece;
    this.castling = u.castling; this.ep = u.ep; this.halfmove = u.half; this.fullmove = u.full;
  };

  Game.prototype.legalMoves = function () {
    var us = this.turn, out = [], ps = this.genPseudo(), i, m, u, k;
    for (i = 0; i < ps.length; i++) {
      m = ps[i]; u = this._make(m);
      k = this.kingSquare(us);
      if (k < 0 || !this.isAttacked(k, other(us))) out.push(m);
      this._unmake(u);
    }
    return out;
  };

  Game.prototype.san = function (m) {
    // викликається ДО ходу
    var b = this.board, s;
    if (m.flags === 'k') s = 'O-O';
    else if (m.flags === 'q') s = 'O-O-O';
    else {
      var t = m.piece.toUpperCase();
      if (t === 'P') {
        s = (m.flags === 'c' || m.flags === 'e') ? FILES[m.from & 7] + 'x' + sqName(m.to) : sqName(m.to);
        if (m.promo) s += '=' + m.promo;
      } else {
        var same = this.legalMoves().filter(function (x) {
          return x.piece === m.piece && x.to === m.to && x.from !== m.from;
        });
        var dis = '';
        if (same.length) {
          var sameFile = same.some(function (x) { return (x.from & 7) === (m.from & 7); });
          var sameRank = same.some(function (x) { return (x.from >> 3) === (m.from >> 3); });
          if (!sameFile) dis = FILES[m.from & 7];
          else if (!sameRank) dis = String(8 - (m.from >> 3));
          else dis = sqName(m.from);
        }
        s = t + dis + ((m.captured) ? 'x' : '') + sqName(m.to);
      }
    }
    var u = this._make(m);
    if (this.inCheck(other(this.turn))) {
      s += this.legalMoves().length === 0 ? '#' : '+';
    }
    this._unmake(u);
    return s;
  };

  Game.prototype.insufficientMaterial = function () {
    var w = [], bl = [], i, p;
    for (i = 0; i < 64; i++) {
      p = this.board[i]; if (!p) continue;
      var t = p.toUpperCase();
      if (t === 'K') continue;
      if (t === 'P' || t === 'R' || t === 'Q') return false;
      (colorOf(p) === 'w' ? w : bl).push({t: t, c: (i >> 3) + (i & 7)});
    }
    if (w.length === 0 && bl.length === 0) return true;               // K vs K
    if (w.length <= 1 && bl.length === 0) return true;                 // K+B/N vs K
    if (bl.length <= 1 && w.length === 0) return true;
    if (w.length === 1 && bl.length === 1 && w[0].t === 'B' && bl[0].t === 'B' && ((w[0].c + bl[0].c) % 2 === 0)) return true;
    return false;
  };

  Game.prototype.status = function () {
    var moves = this.legalMoves();
    if (moves.length === 0) {
      if (this.inCheck()) return {over: true, reason: 'checkmate', winner: other(this.turn), check: true};
      return {over: true, reason: 'stalemate', winner: null, check: false};
    }
    if (this.halfmove >= 100) return {over: true, reason: 'fifty', winner: null, check: this.inCheck()};
    var k = this.posKey();
    if ((this.positionCounts[k] || 0) >= 3) return {over: true, reason: 'threefold', winner: null, check: this.inCheck()};
    if (this.insufficientMaterial()) return {over: true, reason: 'material', winner: null, check: this.inCheck()};
    return {over: false, reason: null, winner: null, check: this.inCheck()};
  };

  Game.prototype.move = function (from, to, promo) {
    var ms = this.legalMoves(), m = null, i;
    for (i = 0; i < ms.length; i++) {
      if (ms[i].from === from && ms[i].to === to) {
        if (ms[i].promo) { if (mv(ms[i].promo) === (promo || '').toUpperCase()) { m = ms[i]; break; } }
        else { m = ms[i]; break; }
      }
    }
    if (!m) return null;
    var san = this.san(m);
    var fenBefore = this.fen();
    var u = this._make(m);
    this.positionCounts[this.posKey()] = (this.positionCounts[this.posKey()] || 0) + 1;
    var rec = {from: m.from, to: m.to, promo: m.promo || null, san: san, captured: m.captured || null, flags: m.flags, fenBefore: fenBefore};
    this.history.push(rec);
    return rec;
  };
  function mv(x) { return String(x || '').toUpperCase(); }

  Game.prototype.undo = function () { return null; };

  return {Game: Game, START_FEN: START_FEN, sqName: sqName, nameToSq: nameToSq, FILES: FILES};
});
