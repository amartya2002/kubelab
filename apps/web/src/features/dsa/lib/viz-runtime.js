/* KubeLab algorithm visualizer runtime.
 * Runs inside a sandboxed iframe. Reads JSON from <script id="viz-data">, renders keyed, animated scenes
 * (arrays, matrices, node-link diagrams, stacks/queues, hash maps), a synced code panel, variables,
 * a caption and playback controls. Plain ES2018, no dependencies.
 */
(function () {
  "use strict";
  var DATA = null;
  var frames = [];
  var idx = 0;
  var playing = false;
  var speed = 1;
  var timer = null;
  var sceneBlocks = []; // persistent per-scene render state
  var lastVars = {};
  var NS = "http://www.w3.org/2000/svg";

  function el(tag, cls, parent, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function sv(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function str(v) { return v === null || v === undefined ? "" : String(v); }

  /* ------------------------------------------------------------------ chrome */
  var app = document.getElementById("app");
  app.innerHTML =
    '<div class="top"><div class="title" id="title"></div>' +
    '<form class="inp" id="inpForm" hidden><label id="inpLabel"></label><input id="inp" spellcheck="false" autocomplete="off"><button type="submit">Run</button></form></div>' +
    '<div class="main"><div class="stage" id="stage"></div>' +
    '<aside class="side"><div class="codehead"><span>Solution (Python)</span><span id="cx"></span></div><pre class="code" id="code"></pre><div class="vars" id="vars"></div></aside></div>' +
    '<div class="cap" id="cap" aria-live="polite"></div>' +
    '<div class="ctl"><button id="bReset" title="Restart (Home)">⏮</button><button id="bPrev" title="Back (←)">◀</button>' +
    '<button id="bPlay" class="play" title="Play / pause (Space)">▶ Play</button><button id="bNext" title="Next (→)">▶</button>' +
    '<input type="range" id="scrub" min="0" max="0" value="0" aria-label="Scrub steps"><span class="count" id="count"></span>' +
    '<select id="speed" aria-label="Speed"><option value="0.5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></div>';
  var stage = document.getElementById("stage");
  var codeEl = document.getElementById("code");
  var capEl = document.getElementById("cap");
  var varsEl = document.getElementById("vars");
  var scrub = document.getElementById("scrub");
  var bPlay = document.getElementById("bPlay");

  /* ------------------------------------------------------------------ code panel */
  var KW = /^(def|return|if|elif|else|for|while|in|not|and|or|is|None|True|False|class|import|from|as|break|continue|pass|lambda|yield|with|try|except|raise|del|global|nonlocal|range|len|print|self)$/;
  var codeLines = [];
  var anchors = {};
  function highlight(line) {
    var out = "";
    var re = /(#.*$)|("[^"]*"|'[^']*')|(\b\d+\b)|([A-Za-z_][A-Za-z_0-9]*)|(\s+)|(.)/g;
    var m;
    while ((m = re.exec(line))) {
      var t = m[0];
      var cls = m[1] ? "c" : m[2] ? "s" : m[3] ? "n" : m[4] && KW.test(m[4]) ? "k" : m[4] && line.charAt(re.lastIndex) === "(" ? "f" : "";
      out += cls ? '<span class="t' + cls + '">' + esc(t) + "</span>" : esc(t);
    }
    return out;
  }
  function esc(s) { return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function buildCode() {
    codeEl.innerHTML = "";
    codeLines = [];
    anchors = {};
    var raw = DATA.code || [];
    var n = 0;
    raw.forEach(function (l) {
      var m = /\s*#\s*@([\w-]+)\s*$/.exec(l);
      var text = m ? l.slice(0, m.index) : l;
      if (m) anchors[m[1]] = n;
      var row = el("div", "ln", codeEl);
      el("span", "no", row, String(n + 1));
      var code = el("span", "src", row);
      code.innerHTML = highlight(text) || " ";
      codeLines.push(row);
      n++;
    });
    document.getElementById("cx").textContent = DATA.complexity || "";
  }
  function setLine(f) {
    codeLines.forEach(function (r) { r.classList.remove("on"); });
    var names = f.line === undefined || f.line === null ? [] : Array.isArray(f.line) ? f.line : [f.line];
    var first = null;
    names.forEach(function (nm) {
      var i = typeof nm === "number" ? nm : anchors[nm];
      if (i !== undefined && codeLines[i]) { codeLines[i].classList.add("on"); if (first === null) first = i; }
    });
    if (first !== null && codeLines[first].scrollIntoView) {
      var r = codeLines[first], p = codeEl;
      if (r.offsetTop < p.scrollTop || r.offsetTop + r.offsetHeight > p.scrollTop + p.clientHeight) p.scrollTop = Math.max(0, r.offsetTop - p.clientHeight / 3);
    }
  }

  /* ------------------------------------------------------------------ scene: array */
  var S = 46, GAP = 8;
  function renderArray(blk, sc) {
    var st = blk.state;
    if (!st.init) {
      st.init = true; st.cells = {}; st.ptrs = {}; st.rngs = {};
      st.inner = el("div", "arr", blk.canvas);
    }
    var cells = sc.cells || [];
    var bars = !!sc.bars;
    var chars = sc.style === "chars";
    var cs = chars ? 34 : S, gap = chars ? 6 : GAP;
    var step = cs + gap;
    var maxV = 1;
    if (bars) cells.forEach(function (c) { var v = Number(c.v); if (isFinite(v) && v > maxV) maxV = v; });
    var barH = 150;
    var baseY = bars ? barH + 26 : 30; // y of cell top
    var seen = {};
    cells.forEach(function (c, i) {
      var key = c.k !== undefined ? "k" + c.k : "i" + i;
      seen[key] = 1;
      var e = st.cells[key];
      if (!e) {
        e = st.cells[key] = { root: el("div", "cell", st.inner), idx: el("div", "cidx", st.inner), tag: el("div", "ctag", st.inner) };
        e.root.style.opacity = "0";
        requestAnimationFrame(function () { e.root.style.opacity = ""; });
      }
      var x = i * step;
      var h = bars ? Math.max(18, 18 + (Math.max(0, Number(c.v) || 0) / maxV) * (barH - 18)) : cs;
      var w = bars ? Math.max(26, cs - 8) : cs;
      e.root.className = "cell" + (bars ? " bar" : "") + (chars ? " chr" : "") + (c.tone ? " t-" + c.tone : "") + (c.v === "" || c.v === null || c.v === undefined ? " empty" : "");
      e.root.style.width = w + "px";
      e.root.style.height = h + "px";
      e.root.style.transform = "translate(" + (x + (bars ? (cs - w) / 2 : 0)) + "px," + (bars ? baseY + (barH - h) : baseY) + "px)";
      e.root.textContent = str(c.v);
      e.idx.textContent = c.noIdx ? "" : String(c.i !== undefined ? c.i : i);
      e.idx.style.transform = "translate(" + x + "px," + (baseY + (bars ? barH : cs) + 3) + "px)";
      e.idx.style.width = cs + "px";
      e.tag.textContent = str(c.tag);
      e.tag.style.transform = "translate(" + x + "px," + (baseY - 18) + "px)";
      e.tag.style.width = cs + "px";
    });
    Object.keys(st.cells).forEach(function (k) {
      if (!seen[k]) { var e = st.cells[k]; e.root.remove(); e.idx.remove(); e.tag.remove(); delete st.cells[k]; }
    });
    // pointers
    var seenP = {};
    var perIdx = {};
    (sc.ptrs || []).forEach(function (p) {
      seenP[p.n] = 1;
      var e = st.ptrs[p.n];
      if (!e) { e = st.ptrs[p.n] = el("div", "ptr", st.inner); }
      var slot = perIdx[p.i] || 0; perIdx[p.i] = slot + 1;
      e.className = "ptr" + (p.tone ? " t-" + p.tone : "");
      e.innerHTML = "<i>▲</i>" + esc(p.n);
      e.style.transform = "translate(" + (p.i * step) + "px," + (baseY + (bars ? barH : cs) + 20 + slot * 17) + "px)";
      e.style.width = cs + "px";
      e.style.opacity = p.i < 0 || p.i >= cells.length ? "0" : "1";
    });
    Object.keys(st.ptrs).forEach(function (k) { if (!seenP[k]) { st.ptrs[k].remove(); delete st.ptrs[k]; } });
    // ranges (windows)
    var seenR = {};
    (sc.ranges || []).forEach(function (r) {
      var key = r.label || "r";
      seenR[key] = 1;
      var e = st.rngs[key];
      if (!e) { e = st.rngs[key] = el("div", "rng", st.inner); }
      e.className = "rng" + (r.tone ? " t-" + r.tone : "");
      e.style.transform = "translate(" + (r.a * step - 5) + "px," + (baseY - 7) + "px)";
      e.style.width = (r.b - r.a) * step + cs + 10 + "px";
      e.style.height = (bars ? barH : cs) + 14 + "px";
      e.setAttribute("data-label", r.label || "");
    });
    Object.keys(st.rngs).forEach(function (k) { if (!seenR[k]) { st.rngs[k].remove(); delete st.rngs[k]; } });
    var maxSlot = 0; Object.keys(perIdx).forEach(function (k) { if (perIdx[k] > maxSlot) maxSlot = perIdx[k]; });
    var wpx = Math.max(1, cells.length) * step, hpx = baseY + (bars ? barH : cs) + 22 + Math.max(1, maxSlot) * 17 + 6;
    st.inner.style.width = wpx + "px";
    st.inner.style.height = hpx + "px";
    fit(blk, wpx, hpx);
  }

  function fit(blk, w, h) {
    var avail = blk.canvas.clientWidth || 600;
    var s = Math.min(1, (avail - 4) / Math.max(w, 1));
    var inner = blk.canvas.firstChild;
    if (!inner) return;
    inner.style.transformOrigin = "0 0";
    inner.style.scale = s < 1 ? String(s) : "1";
    blk.canvas.style.height = Math.ceil(h * (s < 1 ? s : 1)) + 4 + "px";
  }

  /* ------------------------------------------------------------------ scene: matrix */
  function renderMatrix(blk, sc) {
    var st = blk.state;
    if (!st.init) { st.init = true; st.cells = {}; st.labels = {}; st.inner = el("div", "mat", blk.canvas); }
    var rows = sc.rows || [];
    var R = rows.length, C = R ? rows[0].length : 0;
    var cs = sc.size || 40, gap = 4, step = cs + gap;
    var ox = sc.rl ? 46 : 0, oy = sc.cl ? 22 : 0;
    var seen = {};
    rows.forEach(function (row, r) {
      row.forEach(function (c, cc) {
        var key = r + "," + cc;
        seen[key] = 1;
        var e = st.cells[key];
        if (!e) { e = st.cells[key] = el("div", "cell mcell", st.inner); }
        var obj = c && typeof c === "object" ? c : { v: c };
        e.className = "cell mcell" + (obj.tone ? " t-" + obj.tone : "") + (obj.v === "" || obj.v === null || obj.v === undefined ? " empty" : "");
        e.style.width = cs + "px"; e.style.height = cs + "px";
        e.style.transform = "translate(" + (ox + cc * step) + "px," + (oy + r * step) + "px)";
        e.textContent = str(obj.v);
      });
    });
    Object.keys(st.cells).forEach(function (k) { if (!seen[k]) { st.cells[k].remove(); delete st.cells[k]; } });
    var seenL = {};
    function lab(key, text, x, y, w, cls) {
      seenL[key] = 1;
      var e = st.labels[key];
      if (!e) e = st.labels[key] = el("div", "mlab", st.inner);
      e.className = "mlab " + (cls || "");
      e.textContent = text;
      e.style.transform = "translate(" + x + "px," + y + "px)";
      e.style.width = w + "px";
    }
    (sc.cl || []).forEach(function (t, c) { lab("c" + c, str(t), ox + c * step, 0, cs, "col"); });
    (sc.rl || []).forEach(function (t, r) { lab("r" + r, str(t), 0, oy + r * step + cs / 2 - 8, 42, "row"); });
    Object.keys(st.labels).forEach(function (k) { if (!seenL[k]) { st.labels[k].remove(); delete st.labels[k]; } });
    var wpx = ox + C * step, hpx = oy + R * step;
    st.inner.style.width = wpx + "px"; st.inner.style.height = hpx + "px";
    fit(blk, wpx, hpx);
  }

  /* ------------------------------------------------------------------ scene: diagram (list / tree / graph) */
  function layoutTree(sc) {
    var nodes = sc.nodes || [], by = {};
    nodes.forEach(function (n) { by[n.k] = n; });
    var pos = {};
    var xNext = 0;
    function wid(k) {
      if (k === null || k === undefined || !by[k]) return 0;
      var ch = (by[k].ch || []).filter(function (c) { return c !== null && c !== undefined && by[c]; });
      if (!ch.length) return 1;
      var w = 0; (by[k].ch || []).forEach(function (c) { w += c === null || c === undefined || !by[c] ? (ch.length === 1 ? 0.5 : 0) : wid(c); });
      return Math.max(1, w);
    }
    function place(k, left, depth) {
      if (k === null || k === undefined || !by[k]) return;
      var w = wid(k);
      var cur = left;
      var ch = by[k].ch || [];
      var real = ch.filter(function (c) { return c !== null && c !== undefined && by[c]; });
      ch.forEach(function (c) {
        if (c === null || c === undefined || !by[c]) { if (real.length === 1) cur += 0.5; return; }
        var cw = wid(c); place(c, cur, depth + 1); cur += cw;
      });
      var xs = real.map(function (c) { return pos[c].x; });
      pos[k] = { x: xs.length ? (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2 : left + w / 2, y: depth };
    }
    var roots = sc.roots || (sc.root !== undefined && sc.root !== null ? [sc.root] : []);
    var cur = 0;
    roots.forEach(function (r) { var w = wid(r); place(r, cur, 0); cur += w + 0.5; });
    var out = {};
    var maxX = 0, maxY = 0;
    Object.keys(pos).forEach(function (k) { if (pos[k].x > maxX) maxX = pos[k].x; if (pos[k].y > maxY) maxY = pos[k].y; });
    var dx = 56, dy = 62;
    Object.keys(pos).forEach(function (k) { out[k] = { x: 30 + pos[k].x * dx, y: 28 + pos[k].y * dy }; });
    return { pos: out, w: 60 + Math.max(maxX, 0) * dx + 20, h: 56 + maxY * dy + 20 };
  }
  function layoutList(sc) {
    var out = {}, maxC = 0, maxR = 0;
    (sc.nodes || []).forEach(function (n, i) {
      var c = n.col !== undefined ? n.col : i, r = n.row !== undefined ? n.row : 0;
      out[n.k] = { x: 34 + c * 74, y: 28 + r * 64 };
      if (c > maxC) maxC = c; if (r > maxR) maxR = r;
    });
    return { pos: out, w: 80 + maxC * 74 + 40, h: 56 + maxR * 64 + 14 };
  }
  function layoutGraph(sc) {
    var out = {}, w = sc.w || 560, h = sc.h || 260;
    (sc.nodes || []).forEach(function (n) { out[n.k] = { x: n.x, y: n.y }; });
    return { pos: out, w: w, h: h };
  }

  function renderDiagram(blk, sc) {
    var st = blk.state;
    if (!st.init) {
      st.init = true; st.cur = {}; st.nodes = {}; st.edges = {}; st.ptrs = {};
      st.svg = sv("svg", { class: "dg" }, blk.canvas);
      var defs = sv("defs", {}, st.svg);
      ["a", "ah", "ab"].forEach(function (id) {
        var m = sv("marker", { id: "m-" + id, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "6", markerHeight: "6", orient: "auto-start-reverse" }, defs);
        sv("path", { d: "M0,0 L10,5 L0,10 z", class: "arrowhead mk-" + id }, m);
      });
      st.eg = sv("g", {}, st.svg); st.ng = sv("g", {}, st.svg); st.pg = sv("g", {}, st.svg);
    }
    var L = sc.type === "tree" ? layoutTree(sc) : sc.type === "list" ? layoutList(sc) : layoutGraph(sc);
    var isList = sc.type === "list";
    var R = isList ? 0 : 19;
    st.target = {};
    var seen = {};
    (sc.nodes || []).forEach(function (n) {
      seen[n.k] = 1;
      var p = L.pos[n.k] || { x: 0, y: 0 };
      st.target[n.k] = p;
      var e = st.nodes[n.k];
      if (!e) {
        var g = sv("g", { class: "nd" }, st.ng);
        var shape = isList ? sv("rect", { x: -26, y: -17, width: 52, height: 34, rx: 8 }, g) : sv("circle", { r: R }, g);
        var tx = sv("text", { "text-anchor": "middle", dy: "0.35em" }, g);
        var sub = sv("text", { "text-anchor": "middle", class: "sub", y: isList ? 31 : 33 }, g);
        e = st.nodes[n.k] = { g: g, shape: shape, tx: tx, sub: sub };
        st.cur[n.k] = { x: p.x, y: p.y - (isList ? 0 : 14) };
        g.style.opacity = "0";
        requestAnimationFrame(function () { g.style.opacity = ""; });
      }
      e.g.setAttribute("class", "nd" + (n.tone ? " t-" + n.tone : ""));
      e.tx.textContent = str(n.v !== undefined ? n.v : n.k);
      e.sub.textContent = str(n.sub);
    });
    Object.keys(st.nodes).forEach(function (k) { if (!seen[k]) { st.nodes[k].g.remove(); delete st.nodes[k]; delete st.cur[k]; } });
    st.edgeData = sc.edges || [];
    st.edgeDefs = sc;
    st.ptrData = sc.ptrs || [];
    st.isList = isList;
    st.R = R;
    st.dim = L;
    var vw = Math.max(L.w, 120), vh = Math.max(L.h, 70);
    st.svg.setAttribute("viewBox", "0 0 " + vw + " " + vh);
    var avail = blk.canvas.clientWidth || 600;
    var scale = Math.min(1.15, avail / vw);
    st.svg.style.width = Math.round(vw * scale) + "px";
    st.svg.style.height = Math.round(vh * scale) + "px";
    blk.canvas.style.height = Math.round(vh * scale) + 6 + "px";
    tween(st);
  }

  function drawDiagram(st) {
    // nodes
    Object.keys(st.nodes).forEach(function (k) {
      var c = st.cur[k];
      st.nodes[k].g.setAttribute("transform", "translate(" + c.x + "," + c.y + ")");
    });
    // edges
    var seen = {};
    var half = st.isList ? 26 : st.R;
    st.edgeData.forEach(function (ed, i) {
      var key = (ed.a) + ">" + (ed.b === null || ed.b === undefined ? "null" : ed.b) + (ed.id ? ":" + ed.id : "");
      seen[key] = 1;
      var e = st.edges[key];
      if (!e) {
        var g = sv("g", { class: "eg" }, st.eg);
        var path = sv("path", { fill: "none" }, g);
        var lab = sv("text", { class: "elab", "text-anchor": "middle" }, g);
        e = st.edges[key] = { g: g, path: path, lab: lab };
      }
      var a = st.cur[ed.a];
      if (!a) { e.g.style.display = "none"; return; }
      var toNull = ed.b === null || ed.b === undefined;
      var crowded = false;
      if (toNull) Object.keys(st.cur).forEach(function (k) { var o = st.cur[k]; if (o !== a && o.x > a.x && o.x - a.x < 110 && Math.abs(o.y - a.y) < 30) crowded = true; });
      var b = toNull ? (crowded ? { x: a.x, y: a.y + 46 } : { x: a.x + 62, y: a.y }) : st.cur[ed.b];
      if (!b) { e.g.style.display = "none"; return; }
      e.g.style.display = "";
      var dir = ed.dir !== false && (st.isList || ed.dir === true || st.edgeDefs.directed);
      e.path.setAttribute("class", "edge" + (ed.tone ? " t-" + ed.tone : "") + (ed.dash ? " dash" : ""));
      var d, mx, my;
      if (st.isList && !toNull && (b.x <= a.x || Math.abs(b.y - a.y) > 4)) {
        // curved link (backwards or between rows)
        var sx = a.x, sy = a.y + 17, ex = b.x, ey = b.y + (b.y > a.y ? -17 : 17);
        if (b.y === a.y) { ey = b.y + 17; var dip = 30 + Math.abs(a.x - b.x) * 0.08; d = "M" + sx + "," + sy + " C" + sx + "," + (sy + dip) + " " + ex + "," + (ey + dip) + " " + ex + "," + ey; mx = (sx + ex) / 2; my = sy + dip * 0.75 + 4; }
        else { d = "M" + a.x + "," + (a.y + (b.y > a.y ? 17 : -17)) + " L" + b.x + "," + (b.y + (b.y > a.y ? -17 : 17)); mx = (a.x + b.x) / 2; my = (a.y + b.y) / 2; }
      } else {
        var dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
        var ux = dx / len, uy = dy / len;
        var x1, y1, x2, y2;
        if (st.isList && toNull && crowded) { x1 = a.x; y1 = a.y + 17; x2 = a.x; y2 = a.y + 34; }
        else if (st.isList) { x1 = a.x + 26; y1 = a.y; x2 = toNull ? b.x : b.x - 28; y2 = b.y; }
        else { x1 = a.x + ux * half; y1 = a.y + uy * half; x2 = b.x - ux * (half + (dir ? 3 : 0)); y2 = b.y - uy * (half + (dir ? 3 : 0)); }
        d = "M" + x1 + "," + y1 + " L" + x2 + "," + y2;
        mx = (x1 + x2) / 2; my = (y1 + y2) / 2 - 6;
      }
      e.path.setAttribute("d", d);
      var mk = ed.tone === "path" || ed.tone === "ok" ? "ah" : ed.tone === "bad" ? "ab" : "a";
      if (dir) e.path.setAttribute("marker-end", "url(#m-" + mk + ")"); else e.path.removeAttribute("marker-end");
      e.lab.textContent = ed.label !== undefined ? str(ed.label) : "";
      e.lab.setAttribute("x", mx); e.lab.setAttribute("y", my);
      if (toNull) {
        if (!e.nul) e.nul = sv("text", { class: "nulltxt", "text-anchor": "start", dy: "0.35em" }, e.g);
        e.nul.textContent = "∅"; e.nul.setAttribute("text-anchor", crowded ? "middle" : "start"); e.nul.setAttribute("x", crowded ? b.x : b.x + 4); e.nul.setAttribute("y", crowded ? b.y - 4 : b.y);
      } else if (e.nul) { e.nul.remove(); e.nul = null; }
    });
    Object.keys(st.edges).forEach(function (k) { if (!seen[k]) { st.edges[k].g.remove(); delete st.edges[k]; } });
    // pointers (labels above nodes)
    var seenP = {}, slots = {};
    st.ptrData.forEach(function (p) {
      var c = st.cur[p.k]; if (!c) return;
      var key = p.n;
      seenP[key] = 1;
      var e = st.ptrs[key];
      if (!e) {
        var g = sv("g", { class: "pt" }, st.pg);
        sv("rect", { rx: 4, height: 14 }, g);
        var t = sv("text", { "text-anchor": "middle", dy: "0.35em" }, g);
        e = st.ptrs[key] = { g: g, t: t, r: g.firstChild };
      }
      var s = slots[p.k] || 0; slots[p.k] = s + 1;
      e.t.textContent = p.n;
      var wv = Math.max(18, p.n.length * 7 + 8);
      e.r.setAttribute("width", wv); e.r.setAttribute("x", -wv / 2); e.r.setAttribute("y", -7);
      e.g.setAttribute("class", "pt" + (p.tone ? " t-" + p.tone : ""));
      var up = (st.isList ? 24 : 27) + s * 16;
      e.g.setAttribute("transform", "translate(" + c.x + "," + (c.y - up) + ")");
    });
    Object.keys(st.ptrs).forEach(function (k) { if (!seenP[k]) { st.ptrs[k].g.remove(); delete st.ptrs[k]; } });
  }

  function tween(st) {
    if (st.raf) cancelAnimationFrame(st.raf);
    var start = {}, t0 = null;
    Object.keys(st.cur).forEach(function (k) { start[k] = { x: st.cur[k].x, y: st.cur[k].y }; });
    var dur = Math.max(120, 340 / speed);
    function step(ts) {
      if (t0 === null) t0 = ts;
      var t = Math.min(1, (ts - t0) / dur);
      var e = 1 - Math.pow(1 - t, 3);
      Object.keys(st.cur).forEach(function (k) {
        var tg = st.target[k], s = start[k];
        if (!tg || !s) return;
        st.cur[k].x = s.x + (tg.x - s.x) * e;
        st.cur[k].y = s.y + (tg.y - s.y) * e;
      });
      drawDiagram(st);
      if (t < 1) st.raf = requestAnimationFrame(step); else st.raf = 0;
    }
    st.raf = requestAnimationFrame(step);
  }

  /* ------------------------------------------------------------------ scene: stack / queue */
  function renderStack(blk, sc) {
    var st = blk.state;
    if (!st.init) { st.init = true; st.items = {}; st.inner = el("div", "stk", blk.canvas); st.frame = el("div", "stkframe", st.inner); st.lab = el("div", "stklab", st.inner); }
    var horiz = sc.dir === "h";
    var items = sc.items || [];
    var bw = sc.w || (horiz ? 54 : 130), bh = 34, gap = 6;
    var seen = {};
    items.forEach(function (c, i) {
      var key = c.k !== undefined ? "k" + c.k : "i" + i;
      seen[key] = 1;
      var e = st.items[key];
      if (!e) { e = st.items[key] = el("div", "cell sitem", st.inner); e.style.opacity = "0"; requestAnimationFrame(function () { e.style.opacity = ""; }); }
      e.className = "cell sitem" + (c.tone ? " t-" + c.tone : "");
      e.style.width = bw + "px"; e.style.height = bh + "px";
      var x = horiz ? 6 + i * (bw + gap) : 6, y = horiz ? 6 : (Math.max(items.length, sc.min || 4) - 1 - i) * (bh + gap) + 6;
      e.style.transform = "translate(" + x + "px," + y + "px)";
      e.textContent = str(c.v);
    });
    Object.keys(st.items).forEach(function (k) { if (!seen[k]) { st.items[k].remove(); delete st.items[k]; } });
    var n = Math.max(items.length, sc.min || (horiz ? 0 : 4));
    var w = horiz ? Math.max(n, 3) * (bw + gap) + 8 : bw + 12;
    var h = horiz ? bh + 14 : n * (bh + gap) + 8;
    st.frame.style.width = w + "px"; st.frame.style.height = h + "px";
    st.frame.className = "stkframe" + (horiz ? " h" : "");
    st.lab.textContent = sc.label || (horiz ? "front → back" : "top ↑");
    st.lab.style.transform = horiz ? "translate(" + (w + 8) + "px," + (h / 2 - 8) + "px)" : "translate(" + (w + 8) + "px,2px)";
    st.inner.style.width = w + 110 + "px"; st.inner.style.height = h + "px";
    fit(blk, w + 110, h);
  }

  /* ------------------------------------------------------------------ scene: map */
  function renderMap(blk, sc) {
    var st = blk.state;
    if (!st.init) { st.init = true; st.rows = {}; st.inner = el("div", "map", blk.canvas); }
    var seen = {};
    var entries = sc.entries || [];
    entries.forEach(function (c, i) {
      var key = String(c.k);
      seen[key] = 1;
      var e = st.rows[key];
      if (!e) { e = st.rows[key] = el("div", "mrow", st.inner); e.style.opacity = "0"; requestAnimationFrame(function () { e.style.opacity = ""; }); el("span", "mk", e); el("span", "ma", e, "→"); el("span", "mv", e); }
      e.className = "mrow" + (c.tone ? " t-" + c.tone : "");
      e.children[0].textContent = str(c.label !== undefined ? c.label : c.k);
      e.children[2].textContent = str(c.v);
      e.style.order = String(i);
    });
    Object.keys(st.rows).forEach(function (k) { if (!seen[k]) { st.rows[k].remove(); delete st.rows[k]; } });
    if (!entries.length) { if (!st.empty) st.empty = el("div", "mempty", st.inner, "(empty)"); } else if (st.empty) { st.empty.remove(); st.empty = null; }
    blk.canvas.style.height = "auto";
  }

  function renderNote(blk, sc) {
    var st = blk.state;
    if (!st.init) { st.init = true; st.n = el("div", "note", blk.canvas); }
    st.n.textContent = str(sc.text);
    st.n.className = "note" + (sc.tone ? " t-" + sc.tone : "");
    blk.canvas.style.height = "auto";
  }

  var RENDER = { array: renderArray, matrix: renderMatrix, diagram: renderDiagram, stack: renderStack, map: renderMap, note: renderNote };

  /* ------------------------------------------------------------------ frame rendering */
  function sig(scenes) { return scenes.map(function (s) { return s.t + ":" + (s.name || ""); }).join("|"); }
  var lastSig = "";
  function renderFrame(f) {
    var scenes = f.scenes || [];
    var s = sig(scenes);
    if (s !== lastSig) {
      sceneBlocks.forEach(function (b) { if (b.state.raf) cancelAnimationFrame(b.state.raf); });
      stage.innerHTML = "";
      sceneBlocks = scenes.map(function (sc) {
        var wrap = el("div", "scene", stage);
        if (sc.name) el("div", "sname", wrap, sc.name);
        var canvas = el("div", "canvas", wrap);
        return { wrap: wrap, canvas: canvas, state: {} };
      });
      lastSig = s;
    }
    scenes.forEach(function (sc, i) {
      var fn = RENDER[sc.t];
      if (fn) fn(sceneBlocks[i], sc);
    });
    capEl.innerHTML = renderCaption(f.cap || "");
    setLine(f);
    renderVars(f.vars || {});
  }
  function renderCaption(t) {
    return esc(t).replace(/`([^`]+)`/g, "<code>$1</code>");
  }
  function renderVars(v) {
    var keys = Object.keys(v);
    var html = "";
    keys.forEach(function (k) {
      var val = typeof v[k] === "object" ? JSON.stringify(v[k]) : String(v[k]);
      var changed = lastVars[k] !== val;
      html += '<span class="chip' + (changed ? " chg" : "") + '"><b>' + esc(k) + "</b> " + esc(val) + "</span>";
      lastVars[k] = val;
    });
    Object.keys(lastVars).forEach(function (k) { if (!(k in v)) delete lastVars[k]; });
    varsEl.innerHTML = html;
  }

  /* ------------------------------------------------------------------ controls */
  var lastH = 0;
  function reportHeight() {
    if (window.parent === window) return;
    var h = Math.ceil(app.getBoundingClientRect().height) + 20;
    if (Math.abs(h - lastH) > 3) { lastH = h; window.parent.postMessage({ viz: "height", h: h }, "*"); }
  }
  function go(i, fromUser) {
    if (!frames.length) return;
    idx = Math.max(0, Math.min(frames.length - 1, i));
    renderFrame(frames[idx]);
    setTimeout(reportHeight, 60);
    scrub.value = String(idx);
    document.getElementById("count").textContent = idx + 1 + " / " + frames.length;
    if (fromUser) pause();
    if (idx >= frames.length - 1 && playing) pause();
  }
  function play() {
    if (idx >= frames.length - 1) go(0);
    playing = true; bPlay.textContent = "⏸ Pause"; bPlay.classList.add("on");
    schedule();
  }
  function pause() { playing = false; bPlay.textContent = "▶ Play"; bPlay.classList.remove("on"); clearTimeout(timer); }
  function schedule() {
    clearTimeout(timer);
    if (!playing) return;
    var f = frames[idx];
    var base = 1100;
    timer = setTimeout(function () { if (idx < frames.length - 1) { go(idx + 1); schedule(); } else pause(); }, base / speed);
  }
  document.getElementById("bReset").onclick = function () { go(0, true); };
  document.getElementById("bPrev").onclick = function () { go(idx - 1, true); };
  document.getElementById("bNext").onclick = function () { go(idx + 1, true); };
  bPlay.onclick = function () { playing ? pause() : play(); };
  scrub.oninput = function () { go(Number(scrub.value), true); };
  document.getElementById("speed").onchange = function (e) { speed = Number(e.target.value) || 1; if (playing) schedule(); };
  document.addEventListener("keydown", function (e) {
    if (e.target && e.target.tagName === "INPUT" && e.target.type !== "range") return;
    if (e.key === "ArrowRight") { go(idx + 1, true); e.preventDefault(); }
    else if (e.key === "ArrowLeft") { go(idx - 1, true); e.preventDefault(); }
    else if (e.key === " ") { playing ? pause() : play(); e.preventDefault(); }
    else if (e.key === "Home") go(0, true);
    else if (e.key === "End") go(frames.length - 1, true);
  });

  /* ------------------------------------------------------------------ data / theme / input */
  function load(d, keepPos) {
    DATA = d;
    frames = d.frames || [];
    document.getElementById("title").textContent = d.title || "";
    document.body.className = d.dark ? "dark" : "";
    scrub.max = String(Math.max(0, frames.length - 1));
    buildCode();
    lastSig = ""; lastVars = {};
    var form = document.getElementById("inpForm");
    if (d.input && window.parent !== window) {
      form.hidden = false;
      document.getElementById("inpLabel").textContent = d.input.label || "Input";
      var inp = document.getElementById("inp");
      if (document.activeElement !== inp) inp.value = d.input.value || "";
    } else form.hidden = true;
    pause();
    go(keepPos ? Math.min(idx, frames.length - 1) : 0);
  }
  document.getElementById("inpForm").onsubmit = function (e) {
    e.preventDefault();
    window.parent.postMessage({ viz: "run", input: document.getElementById("inp").value }, "*");
  };
  window.addEventListener("message", function (e) {
    if (e.source !== window.parent || !e.data) return;
    if (e.data.viz === "data") load(e.data.data, false);
    if (e.data.viz === "theme") document.body.className = e.data.dark ? "dark" : "";
  });
  window.addEventListener("resize", function () { if (frames.length) { lastSig = ""; renderFrame(frames[idx]); } });

  var node = document.getElementById("viz-data");
  if (node) { try { load(JSON.parse(node.textContent), false); } catch (err) { capEl.textContent = "Could not read visualization data: " + err.message; } }
  if (window.parent !== window) window.parent.postMessage({ viz: "ready" }, "*");
})();
