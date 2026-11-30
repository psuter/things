// A small JavaScript port of the §3.1 reduction in Sets/QFBAPA/NaiveReduction.lean.
//
// It mirrors the Lean definitions one-to-one (names in comments), so that the page's
// figures can be computed live. It is checked against Lean's own `#eval` output in
// test.js. The correctness *proof* lives in Lean; this file only illustrates it.

(function (root) {
  'use strict';

  // ---------------------------------------------------------------------------
  // Syntax (Syntax.lean). Set variables are named by letters; the Lean version
  // numbers them 0, 1, 2, ... in order of first occurrence.
  //   SetTerm : {var: name} | {empty} | {univ} | {union,a,b} | {inter,a,b} | {diff,a,b} | {compl,a}
  //   IntTerm : {const: k} | {card: S} | {plus,a,b} | {times,k,a}
  //   Atom    : {setEq,a,b} | {subset,a,b} | {intEq,a,b} | {intLe,a,b} (+ display-only ops)

  // ---------------------------------------------------------------------------
  // Parser for conjunctions of atoms, e.g.  |A| > 1 ∧ A ⊆ B ∧ |B ∩ C| ≤ 2

  const ALIASES = [
    [/\bcup\b/g, '∪'], [/\bcap\b/g, '∩'], [/\bsubset\b/g, '⊆'], [/<=/g, '≤'], [/>=/g, '≥'],
    [/!=/g, '≠'], [/&&|&|\band\b/g, '∧'], [/\bempty\b/g, '∅'], [/~/g, '¬'],
  ];

  function tokenize(src) {
    for (const [re, s] of ALIASES) src = src.replace(re, s);
    const toks = [];
    const re = /\s*(\d+|[A-Za-z][A-Za-z0-9_]*|[∪∩\\⊆=≤≥<>≠∧,()|+\-*∅¬ᶜ])/y;
    let m;
    re.lastIndex = 0;
    while (re.lastIndex < src.length) {
      const start = re.lastIndex;
      m = re.exec(src);
      if (!m) {
        if (/^\s*$/.test(src.slice(start))) break;
        throw new Error(`unexpected character “${src.slice(start).trim()[0]}”`);
      }
      toks.push(m[1]);
    }
    return toks;
  }

  function parse(src) {
    const toks = tokenize(src);
    let i = 0;
    const peek = () => toks[i];
    const eat = (t) => { if (toks[i] !== t) throw new Error(`expected “${t}”` + (toks[i] ? ` but found “${toks[i]}”` : ' at the end')); i++; };
    const isSetName = (t) => /^[A-TV-Z]$/.test(t || '');

    function setAtom() {
      const t = peek();
      if (t === '(') { i++; const e = setExpr(); eat(')'); return post(e); }
      if (t === '∅') { i++; return post({ empty: true }); }
      if (t === 'U') { i++; return post({ univ: true }); }
      if (t === '¬') { i++; return { compl: setAtom() }; }
      if (isSetName(t)) { i++; return post({ var: t }); }
      throw new Error(t ? `expected a set, found “${t}”` : 'expected a set');
    }
    function post(e) { while (peek() === 'ᶜ') { i++; e = { compl: e }; } return e; }
    function setInter() {
      let e = setAtom();
      while (peek() === '∩') { i++; e = { inter: true, a: e, b: setAtom() }; }
      return e;
    }
    function setExpr() {
      let e = setInter();
      while (peek() === '∪' || peek() === '\\') {
        const op = toks[i++];
        const b = setInter();
        e = op === '∪' ? { union: true, a: e, b } : { diff: true, a: e, b };
      }
      return e;
    }
    function intFactor() {
      const t = peek();
      if (t === '|') { i++; const s = setExpr(); eat('|'); return { card: s }; }
      if (/^\d+$/.test(t || '')) {
        i++;
        if (peek() === '*' || peek() === '|' || peek() === '(') {
          if (peek() === '*') i++;
          return { times: true, k: Number(t), a: intFactor() };
        }
        return { const: Number(t) };
      }
      if (t === '(') { i++; const e = intExpr(); eat(')'); return e; }
      if (t === '-') { i++; return { times: true, k: -1, a: intFactor() }; }
      throw new Error(t ? `expected a number or |S|, found “${t}”` : 'expected a number or |S|');
    }
    function intExpr() {
      let e = intFactor();
      while (peek() === '+' || peek() === '-') {
        const op = toks[i++];
        const b = intFactor();
        e = { plus: true, a: e, b: op === '+' ? b : { times: true, k: -1, a: b } };
      }
      return e;
    }
    function atom() {
      // A set atom if a set expression is followed by = or ⊆; otherwise an integer atom.
      const save = i;
      if (peek() !== '|' && !/^\d+$/.test(peek() || '') && peek() !== '-') {
        try {
          const a = setExpr();
          const op = peek();
          if (op === '=' || op === '⊆' || op === '≠') {
            i++;
            const b = setExpr();
            if (op === '≠') return { not: { setEq: true, a, b } };
            return op === '=' ? { setEq: true, a, b } : { subset: true, a, b };
          }
        } catch (e) { /* fall through to an integer atom */ }
        i = save;
      }
      const a = intExpr();
      const op = toks[i++];
      if (!['=', '≤', '≥', '<', '>', '≠'].includes(op)) throw new Error(op ? `expected a comparison, found “${op}”` : 'expected a comparison');
      const b = intExpr();
      return { cmp: op, a, b };
    }
    const atoms = [atom()];
    while (peek() === '∧' || peek() === ',') { i++; atoms.push(atom()); }
    if (i < toks.length) throw new Error(`unexpected “${toks[i]}”`);
    return atoms;
  }

  // ---------------------------------------------------------------------------
  // Variables and regions

  // SetTerm.vars / Formula.setVars: variables in order of first occurrence, no duplicates.
  function setVars(atoms) {
    const vs = [];
    const go = (t) => {
      if (!t || typeof t !== 'object') return;
      if (t.var && !vs.includes(t.var)) vs.push(t.var);
      for (const k of ['a', 'b', 'card', 'compl', 'not']) if (t[k]) go(t[k]);
    };
    atoms.forEach(go);
    return vs;
  }

  // regions = List.sublists, in Mathlib's order: [], [a], [b], [a,b], [c], [a,c], ...
  function sublists(vs) {
    let res = [[]];
    for (let j = vs.length - 1; j >= 0; j--) {
      // List.sublists (a :: l) = sublists l >>= fun x => [x, a :: x]
      const a = vs[j];
      res = res.flatMap((x) => [x, [a, ...x]]);
    }
    return res;
  }

  // SetTerm.memb: is region P (the variables it lies inside) inside set term t?
  function memb(P, t) {
    if (t.var) return P.includes(t.var);
    if (t.empty) return false;
    if (t.univ) return true;
    if (t.union) return memb(P, t.a) || memb(P, t.b);
    if (t.inter) return memb(P, t.a) && memb(P, t.b);
    if (t.diff) return memb(P, t.a) && !memb(P, t.b);
    if (t.compl) return !memb(P, t.compl);
    throw new Error('bad set term');
  }

  // ---------------------------------------------------------------------------
  // The translation (cardLin, subsetLin, toLin). A linear term is {coef: Map regionKey→k, c}.

  const key = (P) => '[' + P.join(',') + ']';

  function cardLin(vs, t) {                       // cardLin: the regions inside t
    return sublists(vs).filter((P) => memb(P, t));
  }

  function linOf(vs, e) {
    const coef = new Map(); let c = 0;
    const add = (k, x) => coef.set(k, (coef.get(k) || 0) + x);
    const go = (e, m) => {
      if ('const' in e) c += m * e.const;
      else if (e.card) for (const P of cardLin(vs, e.card)) add(key(P), m);
      else if (e.plus) { go(e.a, m); go(e.b, m); }
      else if (e.times) go(e.a, m * e.k);
    };
    go(e, 1);
    return { coef, c };
  }

  // The translated constraints, in the paper's style (one or two per atom), and the
  // structure Lean prints (for the comparison in test.js).
  function translate(atoms) {
    const vs = setVars(atoms);
    const regs = sublists(vs);
    const cons = [];
    const lean = [];
    const subsetC = (S, T, src) => {
      const d = { diff: true, a: S, b: T };
      const regsIn = cardLin(vs, d);
      cons.push({ src, lhs: { regs: regsIn }, op: '=', rhs: { c: 0 }, test: (env) => sum(env, regsIn) === 0 });
      lean.push(['eq', { sum: regsIn.map(key) }, { const: 0 }]);
    };
    for (const a of atoms) {
      if (a.subset) subsetC(a.a, a.b, a);
      else if (a.setEq) {                         // S = T  ↦  S ⊆ T ∧ T ⊆ S
        const before = lean.length;
        subsetC(a.a, a.b, a); subsetC(a.b, a.a, a);
        lean.splice(before, 2, ['and', lean[before], lean[before + 1]]);
      } else if (a.not && a.not.setEq) {          // S ≠ T  ↦  ¬(S ⊆ T ∧ T ⊆ S)
        const r1 = cardLin(vs, { diff: true, a: a.not.a, b: a.not.b });
        const r2 = cardLin(vs, { diff: true, a: a.not.b, b: a.not.a });
        cons.push({ src: a, neqSets: [r1, r2], test: (env) => sum(env, r1) + sum(env, r2) > 0 });
      } else if (a.cmp) {
        const L = linOf(vs, a.a), R = linOf(vs, a.b);
        const val = (env, X) => { let v = X.c; for (const [k, x] of X.coef) v += x * (env[k] || 0); return v; };
        const ops = { '=': (x, y) => x === y, '≤': (x, y) => x <= y, '≥': (x, y) => x >= y,
                      '<': (x, y) => x < y, '>': (x, y) => x > y, '≠': (x, y) => x !== y };
        cons.push({ src: a, lhs: L, op: a.cmp, rhs: R, test: (env) => ops[a.cmp](val(env, L), val(env, R)) });
        lean.push(['cmp', a.cmp, leanTerm(vs, a.a), leanTerm(vs, a.b)]);
      }
    }
    return { vs, regs, cons, lean };
  }
  const sum = (env, regs) => regs.reduce((s, P) => s + (env[key(P)] || 0), 0);
  function leanTerm(vs, e) {
    if ('const' in e) return { const: e.const };
    if (e.card) return { sum: cardLin(vs, e.card).map(key) };
    if (e.plus) return { plus: [leanTerm(vs, e.a), leanTerm(vs, e.b)] };
    if (e.times) return { times: [e.k, leanTerm(vs, e.a)] };
  }

  // ---------------------------------------------------------------------------
  // A bounded search for a solution (not a decision procedure: it only looks for
  // region sizes up to `bound`), preferring models with few elements.

  function solve(tr, bound = 3) {
    const ks = tr.regs.map(key);
    const n = ks.length;
    const env = {};
    for (let total = 0; total <= n * bound; total++) {
      const found = place(0, total);
      if (found) return found;
    }
    return null;
    function place(j, left) {
      if (j === n - 1) {
        if (left > bound) return null;
        env[ks[j]] = left;
        return tr.cons.every((c) => c.test(env)) ? { ...env } : null;
      }
      // larger regions last: try putting elements into later (more specific) regions first
      for (let x = Math.min(bound, left); x >= 0; x--) {
        env[ks[j]] = x;
        const r = place(j + 1, left - x);
        if (r) return r;
      }
      return null;
    }
  }

  // The model construction of toLIA_sound: disjoint fresh elements for each region,
  // U = all of them, and each set variable = the regions inside it.
  function buildModel(tr, env) {
    let next = 1;
    const elems = {};
    for (const P of tr.regs) {
      elems[key(P)] = Array.from({ length: env[key(P)] || 0 }, () => 'e' + next++);
    }
    const U = Object.values(elems).flat();
    const sets = {};
    for (const s of tr.vs) sets[s] = tr.regs.filter((P) => P.includes(s)).flatMap((P) => elems[key(P)]);
    return { elems, U, sets };
  }

  const api = { tokenize, parse, setVars, sublists, memb, cardLin, translate, solve, buildModel, key };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.QFBAPA = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
