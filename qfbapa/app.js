// Widgets for the presentation. The QFBAPA translation itself is in qfbapa.js.
(function () {
  'use strict';
  const Q = window.QFBAPA;
  const $ = (id) => document.getElementById(id);
  const el = (tag, attrs = {}, html = '') => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    e.innerHTML = html;
    return e;
  };

  // ---------------------------------------------------------------- theme toggle
  const rootEl = document.documentElement;
  try { const t = localStorage.getItem('theme'); if (t) rootEl.dataset.theme = t; } catch (e) { /* no storage */ }
  $('theme').addEventListener('click', () => {
    const dark = rootEl.dataset.theme ? rootEl.dataset.theme === 'dark'
      : matchMedia('(prefers-color-scheme: dark)').matches;
    rootEl.dataset.theme = dark ? 'light' : 'dark';
    try { localStorage.setItem('theme', rootEl.dataset.theme); } catch (e) { /* no storage */ }
  });

  // ---------------------------------------------------------------- Lean highlighting
  const KW = /\b(def|theorem|abbrev|fun|let|match|with|by|inductive|structure|where|in|open|omit|notation)\b/g;
  for (const pre of document.querySelectorAll('pre.lean')) {
    const raw = pre.textContent;
    const out = [];
    let i = 0;
    // doc comments /-- … -/ and line comments, then keywords and numbers in the rest
    const re = /\/--[\s\S]*?-\/|--[^\n]*/g;
    let m;
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const code = (s) => esc(s).replace(KW, '<span class="kw">$1</span>').replace(/\b(\d+)\b/g, '<span class="num">$1</span>');
    while ((m = re.exec(raw))) {
      out.push(code(raw.slice(i, m.index)), `<span class="cm">${esc(m[0])}</span>`);
      i = m.index + m[0].length;
    }
    out.push(code(raw.slice(i)));
    pre.innerHTML = out.join('');
  }

  // ---------------------------------------------------------------- Venn diagrams
  const W = 420, H = 330;
  const LAYOUT = {
    1: { circles: [[210, 175, 110]], anchors: { '0': [210, 175], '': [42, 36] } },
    2: { circles: [[170, 175, 100], [250, 175, 100]],
         anchors: { '0': [118, 175], '1': [302, 175], '01': [210, 175], '': [42, 36] } },
    // as in the paper's Fig. 2: first set on top, second lower left, third lower right
    3: { circles: [[210, 128, 92], [165, 206, 92], [255, 206, 92]],
         labels: [[124, 50], [62, 302], [360, 302]],
         anchors: { '0': [210, 78], '1': [116, 236], '2': [304, 236], '01': [162, 158],
                    '02': [258, 158], '12': [210, 252], '012': [210, 190], '': [42, 36] } },
  };
  const regionCode = (vs, P) => vs.map((v, i) => (P.includes(v) ? String(i) : '')).join('');
  const PAPER_K = { '': 0, '0': 1, '1': 2, '2': 3, '01': 4, '02': 5, '12': 6, '012': 7 };
  const SUB = '₀₁₂₃₄₅₆₇₈₉';
  const leanName = (P) => '[' + P.join(', ') + ']';
  const plainName = (P, sup = '') => 'k' + sup + (P.length ? '_' + P.join('') : '_∅');
  const paperName = (vs) => (P) => 'k' + SUB[PAPER_K[regionCode(vs, P)]];
  let uid = 0;

  // Draw the Venn diagram of the variables `vs` (at most 3) into `box`.
  function drawVenn(box, vs, regs, env, name, opts = {}) {
    const L = LAYOUT[vs.length];
    if (!L) { box.innerHTML = '<p class="small">(no diagram for more than three sets)</p>'; return; }
    const id = 'v' + (uid++);
    let defs = '', body = '';
    L.circles.forEach(([x, y, r], i) => {
      defs += `<clipPath id="${id}c${i}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>`;
      defs += `<mask id="${id}m${i}"><rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/><circle cx="${x}" cy="${y}" r="${r}" fill="#000"/></mask>`;
    });
    for (const P of regs) {
      const inIdx = vs.map((v, i) => (P.includes(v) ? i : -1)).filter((i) => i >= 0);
      const outIdx = vs.map((v, i) => (!P.includes(v) ? i : -1)).filter((i) => i >= 0);
      let shape = `<rect x="8" y="8" width="${W - 16}" height="${H - 16}" rx="10" class="reg" data-k="${Q.key(P)}"/>`;
      for (const i of outIdx) shape = `<g mask="url(#${id}m${i})">${shape}</g>`;
      for (const i of inIdx) shape = `<g clip-path="url(#${id}c${i})">${shape}</g>`;
      body += shape;
    }
    L.circles.forEach(([x, y, r], i) => {
      body += `<circle class="circ" cx="${x}" cy="${y}" r="${r}"/>`;
      const [lx, ly] = L.labels ? L.labels[i] : [vs.length === 2 ? [x - 80, x + 80][i] : x, y - r - 10];
      body += `<text class="clabel" x="${lx}" y="${ly}" text-anchor="middle">${vs[i]}</text>`;
    });
    body += `<text class="ulabel" x="${W - 24}" y="32" text-anchor="end">${opts.title || 'U'}</text>`;
    for (const P of regs) {
      const [ax, ay] = L.anchors[regionCode(vs, P)];
      body += `<text class="klabel" x="${ax}" y="${ay - 6}" text-anchor="middle">${name(P)}<title>Lean: region ${leanName(P)}</title></text>`;
      if (env) {
        const n = env[Q.key(P)] || 0;
        body += `<text class="kval" x="${ax}" y="${ay + 10}" text-anchor="middle">${n}</text>`;
        const labels = opts.elems ? opts.elems[Q.key(P)] || [] : [];
        for (let j = 0; j < Math.min(n, 9); j++) {
          const dx = ((j % 3) - 1) * 13, dy = 22 + Math.floor(j / 3) * 13;
          body += `<circle class="dot" cx="${ax + dx}" cy="${ay + dy}" r="4"><title>${labels[j] || 'element'}</title></circle>`;
        }
      }
    }
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Venn diagram of ${vs.join(', ')}"><defs>${defs}</defs>${body}</svg>`;
  }
  function highlight(box, regs) {
    const keys = new Set(regs.map(Q.key));
    for (const e of box.querySelectorAll('.reg')) e.classList.toggle('hi', keys.has(e.dataset.k));
  }

  // ---------------------------------------------------------------- formatting
  const fmtSet = (t, top = true) => {
    const p = (s) => (top ? s : '(' + s + ')');
    if (t.var) return t.var; if (t.empty) return '∅'; if (t.univ) return 'U';
    if (t.compl) return fmtSet(t.compl, false) + 'ᶜ';
    if (t.union) return p(fmtSet(t.a, false) + ' ∪ ' + fmtSet(t.b, false));
    if (t.inter) return p(fmtSet(t.a, false) + ' ∩ ' + fmtSet(t.b, false));
    if (t.diff) return p(fmtSet(t.a, false) + ' \\ ' + fmtSet(t.b, false));
  };
  const fmtInt = (e) => {
    if ('const' in e) return String(e.const);
    if (e.card) return '|' + fmtSet(e.card) + '|';
    if (e.plus) return fmtInt(e.a) + (e.b.times && e.b.k === -1 ? ' − ' + fmtInt(e.b.a) : ' + ' + fmtInt(e.b));
    if (e.times) return (e.k === -1 ? '−' : e.k + '·') + fmtInt(e.a);
  };
  const fmtAtom = (a) => {
    if (a.subset) return fmtSet(a.a) + ' ⊆ ' + fmtSet(a.b);
    if (a.setEq) return fmtSet(a.a) + ' = ' + fmtSet(a.b);
    if (a.not) return fmtSet(a.not.a) + ' ≠ ' + fmtSet(a.not.b);
    return fmtInt(a.a) + ' ' + a.cmp + ' ' + fmtInt(a.b);
  };
  const parseKey = (k) => JSON.parse(k.replace(/([A-Za-z])/g, '"$1"'));
  const fmtSum = (regs, name) => (regs.length ? regs.map(name).join(' + ') : '0');
  const fmtLin = (X, name) => {
    const parts = [];
    for (const [k, x] of X.coef) {
      if (!x) continue;
      parts.push((x < 0 ? '− ' : (parts.length ? '+ ' : '')) + (Math.abs(x) === 1 ? '' : Math.abs(x) + '·') + name(parseKey(k)));
    }
    if (X.c || !parts.length) parts.push((X.c < 0 ? '− ' : (parts.length ? '+ ' : '')) + Math.abs(X.c));
    return parts.join(' ');
  };
  const regsOfLin = (X) => [...X.coef].filter(([, x]) => x).map(([k]) => parseKey(k));
  function consRows(ul, tr, name, onHover) {
    ul.innerHTML = '';
    const rows = [];
    for (const c of tr.cons) {
      let lia, regs;
      if (c.neqSets) { lia = `${fmtSum(c.neqSets[0], name)} + ${fmtSum(c.neqSets[1], name)} > 0`; regs = [...c.neqSets[0], ...c.neqSets[1]]; }
      else if (c.lhs.regs) { lia = `${fmtSum(c.lhs.regs, name)} = 0`; regs = c.lhs.regs; }
      else { lia = `${fmtLin(c.lhs, name)} ${c.op} ${fmtLin(c.rhs, name)}`; regs = [...regsOfLin(c.lhs), ...regsOfLin(c.rhs)]; }
      const li = el('li', { tabindex: 0 }, `<div class="src">${fmtAtom(c.src)}</div><div class="lia">${lia}</div>`);
      li.addEventListener('mouseenter', () => onHover(regs));
      li.addEventListener('mouseleave', () => onHover([]));
      li.addEventListener('focus', () => onHover(regs));
      ul.appendChild(li);
      rows.push([li, c]);
    }
    return rows;
  }
  const show = (xs) => '{' + xs.join(', ') + '}';

  // ---------------------------------------------------------------- symbol keys
  function keys(box, input, onChange) {
    for (const k of ['∪', '∩', '\\', 'ᶜ', '⊆', '=', '≤', '≥', '≠', '|', '∧', '∅', 'U']) {
      const b = el('button', { type: 'button', title: { 'U': 'the universe', 'ᶜ': 'complement (postfix)', '|': 'cardinality |S|' }[k] || '' }, k);
      b.addEventListener('click', () => {
        const target = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.formula ? document.activeElement : input;
        const s = target.selectionStart ?? target.value.length, e = target.selectionEnd ?? s;
        const ins = k === '∧' ? ' ∧ ' : k;
        target.value = target.value.slice(0, s) + ins + target.value.slice(e);
        target.focus(); target.setSelectionRange(s + ins.length, s + ins.length);
        onChange();
      });
      b.addEventListener('mousedown', (ev) => ev.preventDefault());   // keep the focused input
      box.appendChild(b);
    }
  }

  // ================================================================ Fig. 2, live (§3.1)
  (function fig2() {
    if (!$('formula')) return;
    const input = $('formula');
    const venn = $('venn');
    let current = null;
    const PRESETS = [
      ['The paper’s example', '|A| > 1 ∧ A ⊆ B ∧ |B ∩ C| ≤ 2'],
      ['Disjoint union', 'A ∩ B = ∅ ∧ |A ∪ B| ≠ |A| + |B|'],
      ['Overlap', '|A| = 3 ∧ |B| = 3 ∧ |A ∪ B| ≤ 4'],
      ['A chain', 'A ⊆ B ∧ B ⊆ C ∧ |A| > |C|'],
      ['Complement', '|U| = 3 ∧ |Aᶜ| = 1 ∧ A ∩ B ≠ ∅'],
    ];
    keys($('keys'), input, update);
    for (const [label, f] of PRESETS) {
      const b = el('button', { type: 'button' }, label);
      b.addEventListener('click', () => { input.value = f; update(); });
      $('presets').appendChild(b);
    }
    function update() {
      $('result').hidden = true;
      let atoms;
      try { atoms = Q.parse(input.value); } catch (e) { $('err').textContent = e.message; current = null; return; }
      const tr = Q.translate(atoms);
      if (tr.vs.length > 3) { $('err').textContent = 'The figure shows at most three sets (Lean handles any number).'; return; }
      if (!tr.vs.length) { $('err').textContent = 'Use at least one set variable (a capital letter other than U).'; return; }
      $('err').textContent = '';
      const name = tr.vs.length === 3 ? paperName(tr.vs) : (P) => plainName(P);
      current = { tr, name };
      drawVenn(venn, tr.vs, tr.regs, null, name);
      current.rows = consRows($('cons'), tr, name, (r) => highlight(venn, r));
      $('cons').appendChild(el('li', {}, `<div class="src">for every region</div><div class="lia">${tr.regs.map(name).join(', ')} ≥ 0</div>`));
    }
    $('solve').addEventListener('click', () => {
      if (!current) return;
      const { tr, name } = current;
      const env = Q.solve(tr, 3);
      const r = $('result'); r.hidden = false;
      if (!env) {
        drawVenn(venn, tr.vs, tr.regs, null, name);
        r.innerHTML = 'No model with at most three elements per region. <span class="small">(The search is bounded, so this proves nothing; unsatisfiable formulas are refuted in Lean with <code>omega</code>.)</span>';
        return;
      }
      const M = Q.buildModel(tr, env);
      drawVenn(venn, tr.vs, tr.regs, env, name, { elems: M.elems });
      for (const [li, c] of current.rows) {
        const ok = c.test(env);
        li.querySelector('.lia').innerHTML += ` <span class="${ok ? 'ok' : 'no'}">${ok ? '✓' : '✗'}</span>`;
      }
      r.innerHTML = `<div><b>A model</b>, built as in the soundness proof: fresh elements for each region.</div>
        <div class="mono">U = ${show(M.U)}${tr.vs.map((s) => `, ${s} = ${show(M.sets[s])}`).join('')}</div>`;
    });
    input.addEventListener('input', update);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('solve').click(); });
    input.value = PRESETS[0][1];
    update();
  })();

  // ================================================================ Decomposition, live (§3.2)
  (function decomposition() {
    if (!$('dec-f1')) return;
    const in1 = $('dec-f1'), in2 = $('dec-f2');
    in1.dataset.formula = in2.dataset.formula = '1';
    const PRESETS = [
      ['The paper’s example', '|A \\ B| > |A ∩ B|', 'B ∩ C ∩ D = ∅ ∧ |B \\ D| > |B \\ C|'],
      ['Shared size forces overlap', '|A| = 2 ∧ A ⊆ B', '|B| = 2 ∧ |B ∩ C| = 0 ∧ |C| = 1'],
      ['Contradiction through B', '|A| = 3 ∧ A ⊆ B', '|B| ≤ 2'],
    ];
    keys($('dec-keys'), in1, update);
    for (const [label, f1, f2] of PRESETS) {
      const b = el('button', { type: 'button' }, label);
      b.addEventListener('click', () => { in1.value = f1; in2.value = f2; update(); });
      $('dec-presets').appendChild(b);
    }
    let cur = null;
    function update() {
      $('dec-result').hidden = true;
      try {
        const t1 = Q.translate(Q.parse(in1.value)), t2 = Q.translate(Q.parse(in2.value));
        if (t1.vs.length > 3 || t2.vs.length > 3) throw new Error('At most three sets per conjunct in the figure.');
        const VS = t1.vs.filter((s) => t2.vs.includes(s));
        const W1 = t1.vs.filter((s) => VS.includes(s)), W2 = t2.vs.filter((s) => VS.includes(s));
        const regsS = Q.sublists(VS);
        $('dec-err').textContent = '';
        cur = { t1, t2, VS, W1, W2, regsS };
        const n1 = (P) => plainName(P, '¹'), n2 = (P) => plainName(P, '²'), nS = (P) => plainName(P, 'ˢ');
        cur.names = [n1, n2, nS];
        drawVenn($('dec-v1'), t1.vs, t1.regs, null, n1, { title: 'φ₁' });
        drawVenn($('dec-v2'), t2.vs, t2.regs, null, n2, { title: 'φ₂' });
        if (VS.length) drawVenn($('dec-vs'), VS, regsS, null, nS, { title: 'V_S' });
        else $('dec-vs').innerHTML = '<p class="small">No shared set variables: the conjuncts only have to agree on |U|.</p>';
        cur.rows1 = consRows($('dec-c1'), t1, n1, (r) => highlight($('dec-v1'), r));
        cur.rows2 = consRows($('dec-c2'), t2, n2, (r) => highlight($('dec-v2'), r));
        // link constraints: one per region w of V_S (in each conjunct's own variable order)
        const ul = $('dec-link'); ul.innerHTML = '';
        cur.links = regsS.map((w) => {
          const inW = (Wi) => (P) => Wi.every((s) => P.includes(s) === w.includes(s));
          const r1 = t1.regs.filter(inW(W1)), r2 = t2.regs.filter(inW(W2));
          const li = el('li', { tabindex: 0 }, `<div class="src">region ${VS.length ? VS.map((s) => (w.includes(s) ? s : s + 'ᶜ')).join(' ∩ ') : 'U'}</div><div class="lia">${nS(w)} = ${fmtSum(r1, n1)} = ${fmtSum(r2, n2)}</div>`);
          const hl = (on) => { highlight($('dec-v1'), on ? r1 : []); highlight($('dec-v2'), on ? r2 : []); highlight($('dec-vs'), on ? [w] : []); };
          li.addEventListener('mouseenter', () => hl(true)); li.addEventListener('mouseleave', () => hl(false));
          ul.appendChild(li);
          return { w, r1, r2 };
        });
        $('dec-count').textContent = `${t1.regs.length} + ${t2.regs.length} + ${regsS.length} = ${t1.regs.length + t2.regs.length + regsS.length} variables, instead of 2^${new Set([...t1.vs, ...t2.vs]).size} = ${2 ** new Set([...t1.vs, ...t2.vs]).size} for the whole formula.`;
      } catch (e) { $('dec-err').textContent = e.message; cur = null; }
    }
    // Solve: choose the shared region sizes, then each conjunct separately with those sums.
    function solve() {
      const { t1, t2, regsS, links } = cur;
      const B = 3;
      const ks = regsS.map(Q.key);
      const s = {};
      for (let total = 0; total <= ks.length * B; total++) {
        const r = place(0, total);
        if (r) return r;
      }
      return null;
      function place(j, left) {
        if (j === ks.length) {
          if (left) return null;
          const extra = (side) => links.map((l) => (env) => l[side].reduce((a, P) => a + (env[Q.key(P)] || 0), 0) === s[Q.key(l.w)]);
          const e1 = Q.solve({ ...t1, cons: [...t1.cons, ...extra('r1').map((test) => ({ test }))] }, B);
          if (!e1) return null;
          const e2 = Q.solve({ ...t2, cons: [...t2.cons, ...extra('r2').map((test) => ({ test }))] }, B);
          if (!e2) return null;
          return { s: { ...s }, e1, e2 };
        }
        for (let x = Math.min(B, left); x >= 0; x--) {
          s[ks[j]] = x;
          const r = place(j + 1, left - x);
          if (r) return r;
        }
        return null;
      }
    }
    $('dec-solve').addEventListener('click', () => {
      if (!cur) return;
      const res = $('dec-result'); res.hidden = false;
      const sol = solve();
      const [n1, n2, nS] = cur.names;
      if (!sol) {
        res.innerHTML = 'No solution with at most three elements per region (bounded search).';
        return;
      }
      const { t1, t2, VS, links } = cur;
      // models of each conjunct, with their own element names
      const M1 = Q.buildModel(t1, sol.e1);
      let k = 1;
      const M2elems = {};
      for (const P of t2.regs) M2elems[Q.key(P)] = Array.from({ length: sol.e2[Q.key(P)] || 0 }, () => 'f' + k++);
      drawVenn($('dec-v1'), t1.vs, t1.regs, sol.e1, n1, { title: 'φ₁', elems: M1.elems });
      drawVenn($('dec-v2'), t2.vs, t2.regs, sol.e2, n2, { title: 'φ₂', elems: M2elems });
      if (VS.length) drawVenn($('dec-vs'), VS, cur.regsS, sol.s, nS, { title: 'V_S' });
      // the gluing permutation: inside each shared region, M₂'s elements onto M₁'s
      const f = {};
      for (const l of links) {
        const a = l.r1.flatMap((P) => M1.elems[Q.key(P)]), b = l.r2.flatMap((P) => M2elems[Q.key(P)]);
        b.forEach((x, i) => { f[x] = a[i]; });
      }
      const set2 = (s) => t2.regs.filter((P) => P.includes(s)).flatMap((P) => M2elems[Q.key(P)]).map((x) => f[x]);
      const all = [...new Set([...t1.vs, ...t2.vs])];
      const sets = all.map((s) => `${s} = ${show(t1.vs.includes(s) ? M1.sets[s] : set2(s))}`);
      res.innerHTML = `<div><b>Theorem 2 at work.</b> The shared regions have the same sizes in both models, so a bijection <i>f</i> maps each shared region of <i>M</i>₂ onto the same region of <i>M</i>₁:</div>
        <div class="mono">f = ${Object.entries(f).map(([x, y]) => `${x} ↦ ${y}`).join(', ') || '(nothing to map)'}</div>
        <div style="margin-top:6px"><b>The glued model</b> <i>M</i>₁ ∪ <i>f</i>[<i>M</i>₂]:</div>
        <div class="mono">U = ${show(M1.U)}, ${sets.join(', ')}</div>`;
    });
    in1.addEventListener('input', update); in2.addEventListener('input', update);
    in1.value = PRESETS[0][1]; in2.value = PRESETS[0][2];
    update();
  })();

  // ================================================================ Hypertree peeling (§3.3)
  (function hypertree() {
    if (!$('ht-svg')) return;
    // Formula (1) and the decomposition of Fig. 3
    const nodes = [
      { id: 'V1', vars: ['A', 'B'], f: '|A ∪ B| ≤ 3', x: 50, y: 150 },
      { id: 'V2', vars: ['B', 'C'], f: 'C ⊆ B', x: 190, y: 150 },
      { id: 'V3', vars: ['C', 'D', 'F'], f: '|(C ∩ D) \\ F| = 2', x: 330, y: 230 },
      { id: 'V4', vars: ['C', 'D', 'G'], f: '|(C ∩ G) \\ D| = 2', x: 330, y: 70 },
      { id: 'V5', vars: ['G', 'H'], f: 'H ⊆ G', x: 470, y: 70 },
    ];
    const edges = [
      { id: 'E1', label: ['B'], nodes: ['V1', 'V2'], x: 120, y: 150 },
      { id: 'E2', label: ['C', 'D'], nodes: ['V2', 'V3', 'V4'], x: 260, y: 150 },
      { id: 'E3', label: ['G'], nodes: ['V4', 'V5'], x: 400, y: 70 },
    ];
    const verts = [...nodes, ...edges];
    const byId = Object.fromEntries(verts.map((v) => [v.id, v]));
    const adj = Object.fromEntries(verts.map((v) => [v.id, []]));
    for (const e of edges) for (const n of e.nodes) { adj[e.id].push(n); adj[n].push(e.id); }
    const X = (v) => (v.vars ? v.vars : v.label);
    let alive, steps;
    function reset() { alive = new Set(verts.map((v) => v.id)); steps = []; draw(); $('ht-log').innerHTML = ''; }
    function draw(hi) {
      let s = '';
      for (const e of edges) for (const n of e.nodes) {
        if (!alive.has(e.id) || !alive.has(n)) continue;
        const a = byId[e.id], b = byId[n];
        s += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="tedge"/>`;
      }
      for (const v of verts) {
        const dead = !alive.has(v.id);
        const cls = (v.vars ? 'tnode' : 'thyper') + (dead ? ' dead' : '') + (hi && hi.includes(v.id) ? ' hi' : '');
        if (v.vars) s += `<circle cx="${v.x}" cy="${v.y}" r="30" class="${cls}"/>`;
        else s += `<rect x="${v.x - 24}" y="${v.y - 18}" width="48" height="36" rx="6" class="${cls}"/>`;
        s += `<text x="${v.x}" y="${v.y - 2}" text-anchor="middle" class="tlabel${dead ? ' dead' : ''}">${v.id}</text>`;
        s += `<text x="${v.x}" y="${v.y + 13}" text-anchor="middle" class="tvars${dead ? ' dead' : ''}">{${X(v).join(',')}}</text>`;
      }
      $('ht-svg').innerHTML = `<svg viewBox="0 0 520 300" role="img" aria-label="Incidence forest of the hypertree decomposition">${s}</svg>`;
    }
    $('ht-step').addEventListener('click', () => {
      if (!alive.size) return;
      // a vertex with at most one live neighbour
      const leaf = verts.find((v) => alive.has(v.id) && adj[v.id].filter((u) => alive.has(u)).length <= 1);
      const nb = adj[leaf.id].filter((u) => alive.has(u));
      alive.delete(leaf.id);
      const shared = nb.length ? X(leaf).filter((s) => X(byId[nb[0]]).includes(s)) : [];
      steps.push({ leaf: leaf.id, nb: nb[0], shared });
      draw([leaf.id, ...(nb.length ? [nb[0]] : [])]);
      const li = el('li', {}, nb.length
        ? `Peel <b>${leaf.id}</b> {${X(leaf).join(', ')}}: its only remaining neighbour is ${nb[0]}, and they share {${shared.join(', ')}}.`
        : `Peel <b>${leaf.id}</b>: no neighbour left.`);
      $('ht-log').appendChild(li);
      if (!alive.size) {
        $('ht-log').appendChild(el('li', {}, `<b>Glue back in reverse order.</b> Each vertex is attached to the model built so far through the one neighbour it was peeled from, agreeing on their shared variables (the gluing lemma). Acyclicity is what guarantees that a vertex shares variables with the rest <em>only</em> through that neighbour.`));
      }
    });
    $('ht-reset').addEventListener('click', reset);
    reset();
  })();

  // ================================================================ Kuncak–Rinard bound
  (function bound() {
    if (!$('kr-d')) return;
    const g = (d) => { let n = 0; while (2 ** (n + 1) <= (n + 2) ** d) n++; return n; };
    function upd() {
      const d = Number($('kr-d').value), n = Number($('kr-n').value);
      $('kr-dv').textContent = d; $('kr-nv').textContent = n;
      $('kr-naive').textContent = (2 ** n).toLocaleString();
      $('kr-g').textContent = g(d);
      $('kr-4d2').textContent = (4 * d * d).toLocaleString();
    }
    $('kr-d').addEventListener('input', upd); $('kr-n').addEventListener('input', upd);
    upd();
  })();
})();
