#!/usr/bin/env node
/* Checks data/gen.js (TEAS Math "new numbers" questions) the hard way: for thousands of seeds per template it reads the
   numbers back out of the printed question and re-solves it here, separately from gen.js, then checks that the keyed
   choice matches. Also checks: 4 different choices, a reason for every wrong choice, no NaN/undefined anywhere,
   the same seed always gives the same question, and each template has real variety.
   node tools/test-gen.js        (part of github/run-checks.js) */
"use strict";
const path = require("path");
const G = require(path.join(__dirname, "..", "data", "gen.js"));
const N = 3000;
const nums = s => (String(s).replace(/−/g, "-").replace(/(\d),(\d{3})/g, "$1$2").match(/-?\d+(\.\d+)?/g) || []).map(Number);
const first = s => nums(s)[0];
const r = (x, dp) => { const f = Math.pow(10, dp); return Math.round(x * f + 1e-9) / f; };
const UNIT = { mg: 1e-3, g: 1, kg: 1e3, mcg: 1e-6, mL: 1e-3, L: 1, mm: 1e-3, cm: 1e-2, m: 1 };
const HH = { "lb>kg": x => x / 2.2, "kg>lb": x => x * 2.2, "in>cm": x => x * 2.54, "cm>in": x => x / 2.54, "oz>mL": x => x * 30, "tsp>mL": x => x * 5, "tbsp>mL": x => x * 15, "cups>mL": x => x * 240, "cup>mL": x => x * 240 };
const SOLVE = {
  dose_weight: q => { const [lb, D, n] = nums(q); return r(lb / 2.2 * D / n, 1); },
  liquid_dose: q => { const [X, S, V] = nums(q); return r(X / S * V, 1); },
  iv_drip: q => { const [V, h, DF] = nums(q); return Math.round(V * DF / (h * 60)); },
  metric: q => { const m = q.match(/Convert ([\d.,]+) (\w+) to (\w+)\./); return +(first(m[1]) * UNIT[m[2]] / UNIT[m[3]]).toPrecision(10); },
  household: q => { const m = q.match(/Convert ([\d.,]+) (\w+) to (\w+)\./); return r(HH[m[2] + ">" + m[3]](first(m[1])), 1); },
  pct_of: q => { const v = nums(q); const p = /What is/.test(q) ? v[0] : v[1], n = /What is/.test(q) ? v[1] : v[0]; return r(p / 100 * n, 2); },
  pct_change: q => { const [a, b] = nums(q); return r(Math.abs(b - a) / a * 100, 1); },
  proportion: q => { const [n, C, m] = nums(q); return r(C / n * m, 2); },
  equation: q => { const m = q.replace(/−/g, "-").match(/(\d+)x ([+-]) (\d+) = (-?\d+)/); const a = +m[1], b = (m[2] === "-" ? -1 : 1) * +m[3], c = +m[4]; return (c - b) / a; },
  circle: q => { const v = first(q.split("of ")[1]); const rad = /diameter/.test(q) ? v / 2 : v; return r(3.14 * rad * rad, 2); },
  mean: q => { const v = nums(q.split(":")[1].split("What")[0]); return r(v.reduce((a, b) => a + b, 0) / v.length, 1); }
};
let checks = 0, fails = 0; const bad = (k, s, msg) => { if (fails++ < 25) console.log(`✗ ${k} seed ${s}: ${msg}`); };
for (const k of G.list()) {
  if (!SOLVE[k]) { bad(k, "-", "no independent solver in test-gen.js"); continue; }
  const stems = new Set(); let none = 0;
  for (let s = 1; s <= N; s++) {
    const q = G.make(k, s); checks++;
    if (!q) { none++; continue; }
    stems.add(q.q);
    const want = SOLVE[k](q.q), got = first(q.o[0]);
    if (!(Math.abs(want - got) <= 1e-9 * Math.max(1, Math.abs(want)))) bad(k, s, `keyed ${q.o[0]}, re-solved ${want} | ${q.q}`);
    if (q.a !== 0 || q.o.length !== 4 || new Set(q.o).size !== 4) bad(k, s, "choices not 4 different, key not first");
    if (q.w.length !== 4 || q.w[0] !== "" || q.w.slice(1).some(w => !w || w.length < 15)) bad(k, s, "missing a why-wrong reason");
    const all = JSON.stringify([q.q, q.o, q.e, q.t, q.w]);
    if (/NaN|undefined|Infinity|null|\[object/.test(all)) bad(k, s, "bad text: " + all.slice(0, 200));
    if (k !== "equation" && q.o.some(o => /−|-\d/.test(o))) bad(k, s, "negative choice: " + q.o.join(" ; "));
    if (q.o.some(o => first(o) === 0 && !(k === "equation" && o === q.o[0]))) bad(k, s, "a choice prints 0: " + q.o.join(" ; "));
    if (q.o.slice(1).some(o => first(o) === got)) bad(k, s, "a wrong choice prints the same number as the key");
    if (JSON.stringify(G.make(k, s)) !== JSON.stringify(q)) bad(k, s, "same seed gave a different question");
    if (q.id !== `ma-gen.${k}.${s}` || q.sec !== "ma" || !q.unit || !q.lv || !q.e.length || !q.t) bad(k, s, "missing fields");
    checks += 8;
  }
  if (none) bad(k, "-", `${none} of ${N} seeds made no question`);
  const min = { metric: 100, circle: 30 }[k] || 150;
  if (stems.size < min) bad(k, "-", `only ${stems.size} different questions in ${N} seeds (want ≥ ${min})`);
  console.log(`  ${k.padEnd(12)} ${String(stems.size).padStart(5)} different questions`);
}
if (fails) { console.log(`✗ test-gen: ${fails} problem${fails > 1 ? "s" : ""} in ${checks} checks`); process.exit(1); }
console.log(`✓ test-gen: ${G.list().length} templates, ${checks} checks, every keyed answer re-solved from the wording`);
