/* Scrub In: TEAS Math questions with new numbers every time (pilot, 2026-12-07).
   Each template makes a multiple-choice question in the same format as data/bank.js, from a seed:
     TEASGEN.make(name, seed) -> {id:"ma-gen.<name>.<seed>", gen:"ma-gen.<name>", seed, sec:"ma", unit, lv, type:"mc", q, o, a:0, e, t, w, src:"gen"}
   The right answer is always o[0]; the page shuffles the choices. Every wrong choice is a real mistake, and w[] says which one.
   The same seed always gives the same question, so a reported question can be rebuilt exactly.
   Checked by tools/test-gen.js, which re-solves each question from its wording over thousands of seeds.
   TEAS conversions used here (ATI's list): 1 kg = 2.2 lb, 1 in = 2.54 cm, 1 oz = 30 mL, 1 tsp = 5 mL, 1 tbsp = 15 mL, 1 cup = 240 mL, π = 3.14. */
(function (root) {
  "use strict";
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const int = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  const rnd = (x, dp) => { const f = Math.pow(10, dp); return Math.round(x * f + (x >= 0 ? 1e-9 : -1e-9)) / f; };
  // Plain numbers: commas, no trailing zeros, a real minus sign.
  function num(x, dp) { if (dp == null) dp = 6; const v = rnd(x, dp); const s = Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: dp }); return (v < 0 ? "−" : "") + s; }
  const money = x => "$" + rnd(x, 2).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const T = {};
  // build(r) returns {q, ans:[value, label], wrong:[[value, label, why]×3], e:[steps], t, gap?}
  // gap(a, b) is true when two choices are too close to tell apart (default: within 3% or equal once printed).
  function add(name, unit, lv, title, build) { T[name] = { name, unit, lv, title, build }; }

  /* 1. Dosage by body weight (unit 7) */
  add("dose_weight", 7, "M", "Dosage by body weight", r => {
    const kg = r() < 0.5 ? pick(r, [10, 15, 20, 25, 30, 35, 40]) : int(r, 8, 45), lb = rnd(kg * 2.2, 1), D = pick(r, [5, 8, 10, 12, 15, 20, 25, 30, 40, 50]), n = pick(r, [2, 3, 4]);
    const day = kg * D, ans = rnd(day / n, 1), mg = v => num(v, 1) + " mg";
    return {
      q: `A child weighs ${num(lb)} lb. The order is ${D} mg/kg/day, given in ${n} equal doses. How many milligrams are in each dose? Round to the nearest tenth if needed. (1 kg = 2.2 lb)`,
      ans: [ans, mg(ans)],
      wrong: [
        [day, mg(day), "That is the whole day's amount. Divide it into " + n + " doses."],
        [rnd(lb * D / n, 1), mg(lb * D / n), "This uses pounds. Change pounds to kilograms first (÷ 2.2)."],
        [rnd(lb * 2.2 * D / n, 1), mg(lb * 2.2 * D / n), "This multiplies by 2.2. Pounds → kilograms means dividing by 2.2."]],
      e: [`Change pounds to kilograms: ${num(lb)} ÷ 2.2 = ${kg} kg.`, `Daily dose: ${kg} kg × ${D} mg/kg = ${num(day)} mg per day.`, `Split into ${n} doses: ${num(day)} ÷ ${n} = ${mg(ans)} per dose.`],
      t: "Weight-based doses: pounds → kg first, then × the dose per kg, then split by the number of doses."
    };
  });

  /* 2. Liquid dose: desired over have (unit 3) */
  add("liquid_dose", 3, "E", "Liquid dose (desired ÷ have × volume)", r => {
    let S, V, X, ans, g = 0;
    do { S = pick(r, [20, 25, 40, 50, 80, 100, 125, 200, 250, 500]); V = pick(r, [2, 4, 5, 10, 15]); X = S * int(r, 1, 16) / 4; ans = X * V / S; }
    while ((!Number.isInteger(X) || !Number.isInteger(rnd(ans * 10, 6)) || X === S) && g++ < 200);
    const ml = v => num(v, 1) + " mL";
    return {
      q: `The order is ${num(X)} mg. The medicine on hand has ${S} mg in ${V} mL. How many milliliters should be given? Round to the nearest tenth if needed.`,
      ans: [ans, ml(ans)],
      wrong: [
        [rnd(S * V / X, 1), ml(S * V / X), "This is flipped: have ÷ desired. Use desired ÷ have."],
        [rnd(X / S, 1), ml(X / S), `This forgot to multiply by the ${V} mL that the ${S} mg comes in.`],
        [rnd(X / V, 1), ml(X / V), "This divides the order by the volume. Divide by the strength (mg) instead, then × the volume."]],
      e: [`Desired ÷ have × volume.`, `${num(X)} mg ÷ ${S} mg = ${num(X / S, 4)}.`, `${num(X / S, 4)} × ${V} mL = ${ml(ans)}.`],
      t: `D/H × V: what you want, over what you have, times the volume it comes in. Quick check: the order is ${X > S ? "more" : "less"} than ${S} mg, so the answer should be ${X > S ? "more" : "less"} than ${V} mL.`
    };
  });

  /* 3. IV drip rate (unit 3) */
  add("iv_drip", 3, "M", "IV drip rate (drops per minute)", r => {
    let V, h, DF, g = 0;
    do { V = pick(r, [100, 150, 200, 250, 300, 400, 500, 600, 750, 800, 1000, 1200, 1500, 2000]); h = pick(r, [1, 2, 3, 4, 5, 6, 8, 10, 12, 24]); DF = pick(r, [10, 15, 20, 60]); }
    while ((V / h > 250 || V / h < 20 || V * DF / (h * 60) > 100) && g++ < 200);   // keep it like a real gravity drip: 20–250 mL/hr, at most 100 gtt/min
    const ans = Math.round(V * DF / (h * 60)), gt = v => num(Math.round(v)) + " gtt/min";
    return {
      q: `Infuse ${num(V)} mL over ${h} hour${h === 1 ? "" : "s"}. The tubing's drop factor is ${DF} gtt/mL. What is the drip rate in drops per minute? Round to the nearest whole drop.`,
      ans: [ans, gt(ans)],
      wrong: [
        [Math.round(V * DF / h), gt(V * DF / h), "That is drops per hour. Change hours to minutes (× 60)."],
        [Math.round(V / (h * 60)), gt(V / (h * 60)), `That is mL per minute. Multiply by the drop factor (${DF} gtt/mL).`],
        /* with 60 gtt/mL tubing, drops per minute equal mL per hour, so that wrong answer would be right: use a wrong drop factor instead */
        DF === 60 ? [Math.round(V * 15 / (h * 60)), gt(V * 15 / (h * 60)), "That uses 15 gtt/mL, a common macrodrip factor. This tubing is microdrip: 60 gtt/mL."]
          : [Math.round(V / h), gt(V / h), "That is the pump rate in mL per hour, not drops per minute."]],
      e: [`gtt/min = volume (mL) × drop factor ÷ time (min).`, `Time: ${h} hr × 60 = ${h * 60} min.`, `${num(V)} × ${DF} ÷ ${h * 60} = ${num(V * DF / (h * 60), 2)} → ${gt(ans)}.`],
      t: "Drip rate = mL × gtt/mL ÷ minutes. Always turn hours into minutes."
    };
  });

  /* 4. Metric conversions (unit 7) */
  const MET = [["g", "mg", 1000], ["mg", "g", 0.001], ["L", "mL", 1000], ["mL", "L", 0.001], ["kg", "g", 1000], ["g", "kg", 0.001],
               ["mg", "mcg", 1000], ["mcg", "mg", 0.001], ["cm", "mm", 10], ["mm", "cm", 0.1], ["m", "cm", 100], ["cm", "m", 0.01]];
  add("metric", 7, "E", "Metric conversions", r => {
    const [a, b, f] = pick(r, MET), big = f > 1;
    const x = big ? pick(r, [0.04, 0.25, 0.5, 0.75, 1.2, 1.5, 2.5, 3.6, 4.8, 6.4, 0.08, 0.125]) : pick(r, [40, 250, 500, 750, 1200, 1500, 2500, 3600, 80, 125, 4800, 64]);
    const ans = x * f, s = v => num(v, 6) + " " + b, fac = f > 1 ? f : Math.round(1 / f), step = Math.log10(fac);
    const by = big ? "×" : "÷", rule = `(1 ${big ? a : b} = ${num(fac)} ${big ? b : a})`;
    const tooMany = `The decimal moved ${step + 1} places. It should move ${step} ${rule}.`,
          tooFew = step === 1 ? `The decimal didn't move. It should move 1 place ${rule}.` : `The decimal moved ${step - 1} place${step - 1 === 1 ? "" : "s"}, too few. It should move ${step} ${rule}.`;
    return {
      q: `Convert ${num(x, 6)} ${a} to ${b}.`,
      ans: [ans, s(ans)],
      wrong: [
        [x / f, s(x / f), `This goes the wrong way. ${a} → ${b} is a ${big ? "smaller" : "bigger"} unit, so the number gets ${big ? "bigger" : "smaller"}.`],
        // ×10 is one place too many when multiplying (smaller unit) but one too few when dividing (bigger unit), and ÷10 the reverse
        [ans * 10, s(ans * 10), big ? tooMany : tooFew],
        [ans / 10, s(ans / 10), big ? tooFew : tooMany]],
      e: [`1 ${big ? a : b} = ${num(fac)} ${big ? b : a}.`, `Going from ${a} to ${b} is going to a ${big ? "smaller" : "bigger"} unit, so ${big ? "multiply" : "divide"} by ${num(fac)}.`, `${num(x, 6)} ${by} ${num(fac)} = ${s(ans)}.`],
      t: "Smaller unit → bigger number. Moving the decimal 3 places is × or ÷ 1,000."
    };
  });

  /* 5. Household/imperial ↔ metric (unit 7) */
  const IMP = [ // from, to, factor (multiply), the factor students mix it up with
    ["lb", "kg", 1 / 2.2, "2.2", 2.54], ["kg", "lb", 2.2, "2.2", 2.54], ["in", "cm", 2.54, "2.54", 2.2], ["cm", "in", 1 / 2.54, "2.54", 2.2],
    ["oz", "mL", 30, "30", 15], ["tsp", "mL", 5, "5", 15], ["tbsp", "mL", 15, "15", 5], ["cups", "mL", 240, "240", 30]];
  const IMPN = { lb: "1 kg = 2.2 lb", kg: "1 kg = 2.2 lb", in: "1 in = 2.54 cm", cm: "1 in = 2.54 cm", oz: "1 oz = 30 mL", tsp: "1 tsp = 5 mL", tbsp: "1 tbsp = 15 mL", cups: "1 cup = 240 mL" };
  add("household", 7, "M", "Household and metric conversions", r => {
    const [a, b, f, fs, alt] = pick(r, IMP);
    const x = ({ lb: int(r, 18, 260), kg: int(r, 3, 120), in: int(r, 4, 75), cm: int(r, 10, 200),
      oz: int(r, 1, 40), tsp: int(r, 1, 12) / 2, tbsp: int(r, 1, 12) / 2, cups: int(r, 1, 16) / 4 })[a];
    const mult = f > 1, ans = rnd(x * f, 1), s = v => num(rnd(v, 1), 1) + " " + b;
    const altv = mult ? x * alt : x / alt;
    return {
      q: `Convert ${num(x)} ${x === 1 && a === "cups" ? "cup" : a} to ${b}. Round to the nearest tenth if needed. (${IMPN[a]})`,
      ans: [ans, s(ans)],
      wrong: [
        [x / f < 1 ? rnd(x / f, 3) : rnd(x / f, 1), x / f < 1 ? num(rnd(x / f, 3), 3) + " " + b : s(x / f), `This ${mult ? "divides" : "multiplies"}. Going from ${a} to ${b}, ${mult ? "multiply" : "divide"} by ${fs}.`],
        [rnd(altv, 1), s(altv), `This uses ${num(alt)}, the factor for a different conversion. Use ${IMPN[a]}.`],
        [rnd(ans * 10, 1), s(ans * 10), "The decimal is one place off. Redo the multiplication or division."]],
      e: [`${IMPN[a]}.`, `${a} → ${b}: ${mult ? "multiply" : "divide"} by ${fs}.`, `${num(x)} ${mult ? "×" : "÷"} ${fs} = ${s(ans)}.`],
      t: "Ask which unit is bigger. Going to the smaller unit, the number gets bigger."
    };
  });

  /* 6. Percent of a number (unit 4) */
  add("pct_of", 4, "E", "Percent of a number", r => {
    let p, N, ans, g = 0;
    do { p = pick(r, [5, 8, 12, 15, 18, 20, 25, 30, 35, 40, 45, 60, 65, 75, 85]); N = pick(r, [20, 40, 60, 80, 120, 140, 160, 240, 250, 320, 360, 480, 25, 45, 85]); ans = p * N / 100; }
    while (!Number.isInteger(rnd(ans * 10, 6)) && g++ < 200);
    const story = r() < 0.5;
    const q = story ? `A clinic has ${num(N)} patients scheduled today. If ${p}% of them are new patients, how many new patients are scheduled?` : `What is ${p}% of ${num(N)}?`;
    if (story && !Number.isInteger(ans)) return null;
    return {
      q,
      ans: [ans, num(ans, 2)],
      wrong: [
        [ans * 100, num(ans * 100, 2), `This forgot to change ${p}% to a decimal (${num(p / 100)}). It multiplies by ${p} instead.`],
        [ans * 10, num(ans * 10, 2), `${p}% is ${num(p / 100)}, not ${num(p / 10)}: move the decimal two places.`],
        [rnd(N / p, 2), num(N / p, 2), `This divides ${num(N)} by ${p}. "Of" means multiply.`]],
      e: [`Change the percent to a decimal: ${p}% = ${num(p / 100)}.`, `"Of" means multiply: ${num(p / 100)} × ${num(N)} = ${num(ans, 2)}.`],
      t: "Percent → decimal: move the decimal two places left. 10% of a number is easy to find first, then scale."
    };
  });

  /* 7. Percent change (unit 4) */
  add("pct_change", 4, "M", "Percent increase or decrease", r => {
    let old, pct, up, nw, g = 0;
    const thing = pick(r, [["A patient's weight went from", "lb to", "lb"], ["A unit's supply budget changed from $", "to $", ""], ["Daily clinic visits went from", "to", ""]]), wt = thing[2] === "lb";
    do { old = pick(r, wt ? [120, 150, 160, 180, 200, 220, 240, 250] : [40, 50, 60, 80, 120, 150, 160, 200, 240, 250, 400, 500]); pct = pick(r, wt ? [5, 10, 15, 20] : [10, 15, 20, 25, 30, 40, 50, 60, 75]); up = r() < 0.5; nw = old * (1 + (up ? 1 : -1) * pct / 100); }
    while (!Number.isInteger(rnd(nw, 6)) && g++ < 200);   // weights stay believable: 120–250 lb, a change of 20% or less
    nw = rnd(nw, 6); const d = Math.abs(nw - old), word = up ? "increase" : "decrease";
    const show = v => (thing[1] === "to $" ? v.toLocaleString("en-US") : num(v));
    const q = `${thing[0]}${thing[0].endsWith("$") ? "" : " "}${show(old)} ${thing[1]}${thing[1].endsWith("$") ? "" : " "}${show(nw)}${thing[2] ? " " + thing[2] : ""}. What was the percent ${word}? Round to the nearest tenth of a percent if needed.`;
    const pc = v => num(rnd(v, 1), 1) + "%";
    return {
      q,
      ans: [pct, pc(pct)],
      wrong: [
        [rnd(d / nw * 100, 1), pc(d / nw * 100), `This divides by the new value. Percent change always divides by the original (${num(old)}).`],
        [d, pc(d), `${num(d)} is the amount of change, not the percent. Divide it by the original, then × 100.`],
        [rnd(nw / old * 100, 1), pc(nw / old * 100), `That is the new value as a percent of the old. ${up ? "Subtract 100% from it" : "Subtract it from 100%"} to get the change.`]],
      e: [`Change: ${num(Math.max(nw, old))} − ${num(Math.min(nw, old))} = ${num(d)}.`, `Divide by the original: ${num(d)} ÷ ${num(old)} = ${num(d / old, 4)}.`, `× 100 = ${pc(pct)} ${word}.`],
      t: "Percent change = (new − old) ÷ OLD × 100. The original value goes on the bottom."
    };
  });

  /* 8. Proportions / unit price (unit 3) */
  add("proportion", 3, "E", "Proportions and unit rates", r => {
    let n, m, unit, g = 0;
    do { n = pick(r, [3, 4, 5, 6, 8, 12]); m = pick(r, [2, 5, 7, 9, 10, 15, 18, 20]); unit = pick(r, [0.45, 0.75, 1.25, 1.5, 2.25, 3.5, 4.8, 0.6]); } while ((m === n || !Number.isInteger(rnd(n * unit * 100, 6))) && g++ < 200);
    const C = rnd(n * unit, 2), ans = rnd(unit * m, 2);
    const it = pick(r, [["boxes of gloves", "box"], ["bags of saline", "bag"], ["rolls of tape", "roll"], ["packs of gauze", "pack"]]);
    return {
      q: `${n} ${it[0]} cost ${money(C)}. At the same price, how much do ${m} ${it[0]} cost?`,
      ans: [ans, money(ans)],
      wrong: [
        [rnd(C * n / m, 2), money(C * n / m), "This sets up the proportion upside down. Keep the same units on top: cost over items on both sides."],
        [rnd(C * m, 2), money(C * m), `This multiplies the total by ${m}. First find the price of 1 ${it[1]} (÷ ${n}).`],
        [unit, money(unit), `That is the price of 1 ${it[1]}. Now multiply by ${m}.`]],
      e: [`Price of 1 ${it[1]}: ${money(C)} ÷ ${n} = ${money(unit)}.`, `${m} × ${money(unit)} = ${money(ans)}.`, `Or set up ${money(C)}/${n} = x/${m} and cross-multiply.`],
      t: "Find the unit rate (the price of 1), then multiply. Same units on top in both fractions."
    };
  });

  /* 9. Two-step equations (unit 5) */
  add("equation", 5, "E", "Solve a two-step equation", r => {
    const a = int(r, 2, 6), x = int(r, -6, 12) || 3, k = pick(r, [-4, -3, -2, -1, 1, 2, 3, 4]), b = a * k, c = a * x + b;
    const sign = b < 0 ? "−" : "+", eq = `${a}x ${sign} ${Math.abs(b)} = ${num(c)}`;
    return {
      q: `Solve for x: ${eq}`,
      ans: [x, "x = " + num(x)],
      wrong: [
        [x + 2 * k, "x = " + num(x + 2 * k), `This ${b < 0 ? "subtracts" : "adds"} ${Math.abs(b)} on both sides. To undo ${sign} ${Math.abs(b)}, ${b < 0 ? "add" : "subtract"} it.`],
        [x + k - b, "x = " + num(x + k - b), `This divides by ${a} first but leaves the ${Math.abs(b)} alone. Undo the ${sign} ${Math.abs(b)} first, then divide.`],
        [a * a * x, "x = " + num(a * a * x), `This multiplies by ${a}. Undo × ${a} by dividing.`]],
      e: [`Undo the ${sign} ${Math.abs(b)}: ${num(c)} ${b < 0 ? "+" : "−"} ${Math.abs(b)} = ${num(c - b)}, so ${a}x = ${num(c - b)}.`, `Divide by ${a}: x = ${num(c - b)} ÷ ${a} = ${num(x)}.`, `Check: ${a}(${num(x)}) ${sign} ${Math.abs(b)} = ${num(c)}. ✓`],
      t: "Undo in reverse order: first the + or −, then the × or ÷. Plug your answer back in to check.",
      gap: (p, q) => p === q
    };
  });

  /* 10. Area of a circle (unit 8) */
  add("circle", 8, "M", "Area of a circle", r => {
    const dia = r() < 0.5, rad = int(r, 2, 20), d = 2 * rad, A = rnd(3.14 * rad * rad, 2);
    const s = v => num(rnd(v, 2), 2) + " cm²";
    return {
      q: `${rad > 10 ? "A circle" : "A circular wound dressing"} has a ${dia ? "diameter" : "radius"} of ${dia ? d : rad} cm. What is its area? Use π = 3.14 and round to the nearest hundredth if needed.`,
      ans: [A, s(A)],
      wrong: [
        [rnd(3.14 * d * d, 2), s(3.14 * d * d), dia ? `This squares the diameter. Use the radius: ${d} ÷ 2 = ${rad} cm.` : `This doubles the radius before squaring. The ${rad} cm is already the radius.`],
        [rnd(2 * 3.14 * rad, 2), s(2 * 3.14 * rad), "That is the circumference (2πr), the distance around."],
        [rnd(3.14 * rad, 2), s(3.14 * rad), "This forgot to square the radius: A = π × r × r."]],
      e: [dia ? `Radius = diameter ÷ 2 = ${d} ÷ 2 = ${rad} cm.` : `The radius is ${rad} cm.`, `A = π r² = 3.14 × ${rad} × ${rad} = 3.14 × ${rad * rad}.`, `A = ${s(A)}.`],
      t: "Area = π r² (square units). Circumference = 2 π r. Halve a diameter before squaring."
    };
  });

  /* 11. Mean (unit 10) */
  add("mean", 10, "E", "Find the mean", r => {
    const n = pick(r, [5, 6]); let v, g = 0;
    do { v = Array.from({ length: n }, () => int(r, 62, 98)); const s = v.reduce((a, b) => a + b, 0), m = s % n; v[n - 1] -= m; } while (v[n - 1] < 55 && g++ < 50);
    const s = v.reduce((a, b) => a + b, 0), mean = s / n, so = v.slice().sort((a, b) => a - b);
    const med = n % 2 ? so[(n - 1) / 2] : (so[n / 2 - 1] + so[n / 2]) / 2, mid = (so[0] + so[n - 1]) / 2;
    const what = pick(r, ["quiz scores", "patients' heart rates (beats per minute)"]);
    return {
      q: `${n === 5 ? "Five" : "Six"} ${what}: ${v.join(", ")}. What is the mean?`,
      ans: [mean, num(mean, 1)],
      wrong: [
        [med, num(med, 1), "That is the median (the middle value when sorted), not the mean."],
        [rnd(s / (n - 1), 1), num(s / (n - 1), 1), `This divides by ${n - 1}. There are ${n} values, so divide by ${n}.`],
        [mid, num(mid, 1), "That is halfway between the highest and lowest. The mean uses every value."]],
      e: [`Add them: ${v.join(" + ")} = ${num(s)}.`, `Divide by how many there are: ${num(s)} ÷ ${n} = ${num(mean, 1)}.`],
      t: "Mean = sum ÷ count. Median = middle of the sorted list. They are often close, so read which one is asked.",
      gap: (p, q) => Math.abs(p - q) < 0.95
    };
  });

  const MIN_GAP = 0.03;
  const near = (p, q) => { const m = Math.max(Math.abs(p), Math.abs(q)); return m === 0 || Math.abs(p - q) / m < MIN_GAP; };
  function make(name, seed) {
    const t = T[name]; if (!t) return null;
    seed = seed == null ? Math.floor(Math.random() * 2147483647) : seed >>> 0;
    for (let k = 0; k < 60; k++) {
      const r = mulberry32((seed + k * 7919) >>> 0), b = t.build(r);
      if (!b) continue;
      const vals = [b.ans[0]].concat(b.wrong.map(w => w[0])), labels = [b.ans[1]].concat(b.wrong.map(w => w[1]));
      const close = b.gap || near;
      // every choice must print as a real, nonzero number (rounding 1 ÷ 240 to the nearest tenth gives 0, which is no choice at all)
      let okk = new Set(labels).size === 4 && vals.every(v => isFinite(v)) && labels.every(l => !/^(\$|x = )?0( |$|%)/.test(l) && !/^\$0\.00$/.test(l));
      for (let i = 0; okk && i < 4; i++) for (let j = i + 1; j < 4; j++) if (close(vals[i], vals[j])) okk = false;
      if (!okk) continue;
      return { id: `ma-gen.${name}.${seed}`, gen: "ma-gen." + name, seed, sec: "ma", unit: t.unit, lv: t.lv, type: "mc", q: b.q, o: labels, a: 0,
        e: b.e, t: b.t, w: [""].concat(b.wrong.map(w => w[2])), vals, src: "gen" };
    }
    return null;
  }
  const list = unit => Object.keys(T).filter(k => unit == null || T[k].unit === +unit);
  const api = { version: 1, T, list, make, MIN_GAP, num, money };
  root.TEASGEN = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
