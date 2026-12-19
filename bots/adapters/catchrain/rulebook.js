/* Caught in the Rain — the rules checks (npx play-bots rules), written from the rulebook
   (docs/rules/, CLAUDE.md §2), never from the app's code. Everything goes through the screen:
   the deal, the scene picker, the big Next button, the approach chooser and the cards; the one
   thing reached past the screen is the dice, through rulebook.setDice (the adapter's init script
   queues the next die faces; d66 table look-ups and the shuffle never take one).

   A dice list is [[sides, face], …] in the order the book rolls them: the investigation roll,
   then a test's two dice, then (on a failure or a cost) the consequence die. */

const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));
const CH2 = "Rulebook — Ch.2";

// --- Screen helpers ---------------------------------------------------------------------
const table = async (u) => u.read("table");
const nextLabel = async (u) => { const n = await u.read("next"); return n ? (n.label || n.text || "") : ""; };
const openCard = async (u) => u.read("dialog");

// Answer whatever card is open the way a player who wants to carry on would: keep, save,
// continue. A choice of approach takes `approach`; any other choice its first option.
async function answer(u, approach = "Power") {
  const d = await openCard(u);
  if (!d) return null;
  const title = d.title || "";
  if (await u.has("prompt-input")) { await u.tap("dialog-action", { index: 0 }); return title; }
  const choices = await u.all("choice");
  if (choices.length) {
    const want = choices.findIndex((c) => !c.disabled && (c.label || "").toLowerCase().startsWith(approach.toLowerCase()));
    await u.tap("choice", { index: want >= 0 ? want : choices.findIndex((c) => !c.disabled) });
    return title;
  }
  await u.tap("dialog-action", { index: 0 });
  return title;
}
async function clear(u, approach) { const seen = []; for (let i = 0; i < 10; i++) { const t = await answer(u, approach); if (t == null) break; seen.push(t); await u.wait(120); } return seen; }

// The first scene: tap the big button (it names the investigation), read the card, open the scene.
async function investigate(u) {
  await u.tap("next");
  await u.waitFor("dialog", null, 3000);
  const ev = await u.all("event");
  const inv = ev.find((e) => e.t === "investigation_roll") || ev[0] || {};
  const titles = await clear(u);
  const t = await table(u);
  return { die: num(inv.die ?? inv.total), total: num(inv.total), stage: (await u.read("stage") || {}).stage, threats: await u.all("threat"), table: t, titles };
}

// One stage test with a chosen approach. Cards before the result (a new clue, a keyword, doubles)
// are answered and remembered; the result card is read before it closes.
async function test(u, approach) {
  const before = await table(u);
  await u.tap("next");
  const titles = [];
  let res = null, events = [];
  for (let i = 0; i < 12 && !res; i++) {
    await u.wait(150);
    if (await u.has("test-result")) { res = await u.read("test-result"); events = await u.all("event"); break; }
    const t = await answer(u, approach);
    if (t != null) titles.push(t);
  }
  if (!res) throw new Error("no test result came up");
  titles.push(...(await clear(u, approach)));
  const after = await table(u);
  return { res, events, titles, before, after, dice: (res.dice || "").split(",").map(Number), total: num(res.total), attr: num(res.attr), outcome: res.outcome };
}

// The approach whose value is v on this investigator (the deal shuffles 2/1/0).
const approachWith = (t, v) => ["power", "insight", "method"].find((a) => num(t[a]) === v);
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// A quiet first scene (die 1: discovery, no threat), then one test at the given total using the
// attribute worth 2, with the consequence die (when the result calls for one) set too.
function stageTest({ total, cons = 4, doubles = false, attr = 2 }) {
  const s = total - attr;
  const a = doubles ? s / 2 : Math.max(1, Math.min(6, Math.floor(s / 2) - (s % 2 === 0 ? 1 : 0)));
  const b = s - a;
  return {
    dice: [[6, 1], [6, a], [6, b], [6, cons]],
    async run(u) {
      await investigate(u);
      const t = await table(u);
      const ap = approachWith(t, attr);
      const r = await test(u, cap(ap));
      return r;
    },
  };
}

const outcomeOf = (total) => (total <= 6 ? "failure" : total <= 9 ? "cost" : "success");

const CASES = [];
// Ch.2, Investigation scenes: 1–3 quiet at discovery, 4–5 infiltration + level 1, 6+ level 2.
// Danger is 0 at the start of a case, so the die is the total.
for (const [die, stage, level] of [[1, "discovery", 0], [3, "discovery", 0], [4, "infiltration", 1], [5, "infiltration", 1], [6, "infiltration", 2]]) {
  CASES.push({ id: `investigation-roll-${die}`, rule: "investigation-bands", kind: "edge", cite: `${CH2}, Investigation scenes`, dice: [[6, die]],
    run: investigate,
    expect: (r) => {
      const p = [];
      if (r.total !== die) p.push(`the roll shows ${r.total}, the die was set to ${die} with danger 0`);
      if (r.stage !== stage) p.push(`starts at ${r.stage}, the book says ${stage}`);
      if (level === 0 && r.threats.length) p.push(`a quiet roll brought ${r.threats.length} threat(s)`);
      if (level && (r.threats.length !== 1 || num(r.threats[0].level) !== level)) p.push(`expected one level ${level} threat, got ${r.threats.map((t) => "L" + t.level).join(", ") || "none"}`);
      return p;
    } });
}
// Ch.2, Attribute tests: 2d6 + attribute; 1–6 failure, 7–9 success at a cost, 10+ success.
// The band edges, and the best and worst faces.
for (const total of [6, 7, 9, 10]) {
  const st = stageTest({ total });
  CASES.push({ id: `test-total-${total}`, rule: "test-bands", kind: "edge", cite: `${CH2}, Attribute tests`, dice: st.dice, run: st.run,
    expect: (r) => {
      const p = [];
      if (r.dice[0] + r.dice[1] + r.attr !== r.total) p.push(`${r.dice.join(" + ")} + ${r.attr} is shown as ${r.total}`);
      if (r.total !== total) p.push(`the total is ${r.total}, the dice were set for ${total}`);
      if (r.outcome !== outcomeOf(total)) p.push(`${total} reads as ${r.outcome}; the book says ${outcomeOf(total)}`);
      return p;
    } });
}
for (const [label, a, b, attr] of [["worst", 1, 2, 0], ["best", 6, 5, 2]]) {
  CASES.push({ id: `test-${label}-faces`, rule: "test-sum", kind: "edge", cite: `${CH2}, Attribute tests`, dice: [[6, 1], [6, a], [6, b], [6, 4]],
    async run(u) { await investigate(u); const t = await table(u); return test(u, cap(approachWith(t, attr))); },
    expect: (r) => {
      const want = a + b + attr;
      const p = [];
      if (r.total !== want) p.push(`${a} + ${b} + ${attr} is shown as ${r.total}`);
      if (r.outcome !== outcomeOf(want)) p.push(`${want} reads as ${r.outcome}; the book says ${outcomeOf(want)}`);
      return p;
    } });
}
// Ch.2, Attribute tests: doubles add a random event; other dice don't.
for (const [doubles, total] of [[true, 8], [false, 8]]) {
  const st = stageTest({ total, doubles });
  CASES.push({ id: doubles ? "doubles-event" : "no-doubles-no-event", rule: "doubles-event", kind: "edge", cite: `${CH2}, Attribute tests`, dice: st.dice, run: st.run,
    expect: (r) => {
      const ev = r.titles.some((t) => /doubles/i.test(t)) || r.events.some((e) => /random_event|doubles/.test(e.t || ""));
      if (doubles && r.dice[0] !== r.dice[1]) return [`the dice were set to doubles and show ${r.dice.join(", ")}`];
      return doubles === ev ? [] : [doubles ? "doubles brought no random event" : "a roll without doubles brought a random event"];
    } });
}
// Ch.2, Keywords: a failure gains a keyword; a success at a cost does not.
for (const total of [6, 7]) {
  const st = stageTest({ total });
  CASES.push({ id: `keyword-on-${total}`, rule: "failure-keyword", kind: "edge", cite: `${CH2}, Keywords`, dice: st.dice, run: st.run,
    expect: (r) => {
      const gained = num(r.after.keywords) - num(r.before.keywords);
      return total <= 6 ? (gained === 1 ? [] : [`a failure gained ${gained} keyword(s), the book says one`]) : (gained === 0 ? [] : [`a success at a cost gained ${gained} keyword(s)`]);
    } });
}
// Ch.2, Gaining clues: a 10+ on any test gains a bonus clue. At discovery nothing else gives one,
// so a 10 adds a clue set and a 9 doesn't.
for (const total of [9, 10]) {
  const st = stageTest({ total, cons: 4 });
  CASES.push({ id: `bonus-clue-${total}`, rule: "bonus-clue", kind: "edge", cite: `${CH2}, Gaining clues`, dice: st.dice, run: st.run,
    expect: (r) => {
      const sets = num(r.after.sets) - num(r.before.sets);
      const deck = num(r.before.deck) - num(r.after.deck);
      if (total >= 10) return sets === 1 ? [] : [`a 10 at discovery added ${sets} clue set(s); the book gives a bonus clue`];
      // A 9 is a success at a cost: consequence die 4 discards one card, and no clue is gained.
      return sets === 0 && deck === 1 ? [] : [`a 9 at discovery: ${sets} new set(s), ${deck} card(s) off the deck (the book: no clue; consequence 4 discards one)`];
    } });
}
// Ch.2, Stages: moving to the next stage costs 1 danger (rulings A1, A14; flowchart p.26).
{
  const st = stageTest({ total: 10 });
  CASES.push({ id: "danger-on-stage-move", rule: "danger-stage", kind: "edge", cite: "Rulebook — Ch.2, Investigation flowchart, p. 26", dice: st.dice, run: st.run,
    expect: (r) => {
      const p = [];
      if (num(r.after.danger) !== num(r.before.danger) + 1) p.push(`danger went ${r.before.danger} → ${r.after.danger} moving from discovery to acquisition; the book adds 1`);
      return p;
    } });
}
// Ch.2, Consequences (solo): 1–3 raise a threat, or danger by 1 with none present; 4 discard a
// card; 5–6 one fatigue. A failure at 6, no threat present, with the consequence die set.
for (const [cons, what] of [[1, "danger"], [3, "danger"], [4, "discard"], [5, "fatigue"], [6, "fatigue"]]) {
  const st = stageTest({ total: 6, cons });
  CASES.push({ id: `consequence-${cons}`, rule: what === "danger" ? "danger-consequence" : "consequence-bands", kind: "edge", cite: `${CH2}, Consequences`, dice: st.dice, run: st.run,
    expect: (r) => {
      const c = r.events.find((e) => e.t === "consequence");
      if (!c) return ["a failure rolled no consequence"];
      if (num(c.total) !== cons) return [`the consequence shows ${c.total}, the die was set to ${cons} with no threat present`];
      const d = { danger: num(r.after.danger) - num(r.before.danger), deck: num(r.before.deck) - num(r.after.deck), fatigue: num(r.after.fatigue) - num(r.before.fatigue) };
      const want = { danger: what === "danger" ? 1 : 0, deck: what === "discard" ? 1 : 0, fatigue: what === "fatigue" ? 1 : 0 };
      return Object.keys(want).filter((k) => d[k] !== want[k]).map((k) => `consequence ${cons}: ${k} changed by ${d[k]}, the book says ${want[k]}`);
    } });
}

// Ch.2, Fatigue: five boxes. Five failures at a quiet discovery, each with consequence 5 (one
// fatigue): the fourth leaves 4 marked and nothing struck; the fifth fills the track, strikes the
// highest unstruck attribute and clears it.
CASES.push({ id: "fatigue-fills-at-five", rule: "fatigue-track", kind: "edge", cite: `${CH2}, Fatigue`,
  dice: [[6, 1], ...Array.from({ length: 5 }, () => [[6, 1], [6, 3], [6, 5]]).flat()],
  async run(u) {
    await investigate(u);
    const t0 = await table(u);
    const ap = cap(approachWith(t0, 2));
    const steps = [];
    for (let i = 0; i < 5; i++) { const r = await test(u, ap); steps.push({ total: r.total, fatigue: num(r.after.fatigue), struck: r.after.struck || "" }); }
    return { ap: ap.toLowerCase(), steps };
  },
  expect: ({ ap, steps }) => {
    const p = [];
    if (steps.some((s) => s.total !== 6)) return [`the failures were set to total 6 and show ${steps.map((s) => s.total).join(", ")}`];
    const four = steps[3], five = steps[4];
    if (four.fatigue !== 4 || four.struck) p.push(`after four fatigue: ${four.fatigue} marked, struck "${four.struck}" (the book: 4 marked, nothing struck)`);
    if (!five.struck.split(",").includes(ap)) p.push(`the fifth fatigue struck "${five.struck}"; the book strikes the highest attribute, ${ap}`);
    if (five.fatigue !== 0) p.push(`the track shows ${five.fatigue} after it filled; the book clears it`);
    return p;
  } });

// --- The dice --------------------------------------------------------------------------
// One attribute test per roll, through the real Next button. A scene that ends, or a case that
// ends, is carried on through the screen like a player would: end the scene, start another.
async function rollTest(u) {
  for (let guard = 0; guard < 30; guard++) {
    await clear(u);
    const label = await nextLabel(u);
    if (/^(Find a way in|Find where the clue is|Take the clue|Get out)/.test(label)) {
      // Any approach still open; with every attribute struck the button leads to "Leave the
      // scene" (ruling A22), which clear() answers.
      const t = await table(u);
      const open = ["power", "insight", "method"].filter((a) => !(t.struck || "").split(",").includes(a));
      if (!open.length) { await u.tap("next"); continue; }
      return test(u, cap(open[Math.floor(Math.random() * open.length)]));
    }
    if (/^Investigation scene/.test(label)) { await investigate(u); continue; }
    if (/^End the scene/.test(label) || /^Rest/.test(label) || /^Leave/.test(label)) { await u.tap("next"); continue; }
    if (await u.has("scene-pick", { type: "investigation" })) {
      const pick = await u.read("scene-pick", { type: "investigation" });
      if (pick && !pick.barred) { await u.tap("scene-pick", { where: { type: "investigation" } }); await clear(u); continue; }
      await u.tap("scene-pick", { where: { type: "rest" } }); continue;
    }
    // The case is over (or something unexpected): a new case from a blank app.
    await u.eval(() => { localStorage.removeItem("citr:v1"); location.reload(); });
    await u.wait(700);
    await deal(u);
  }
  throw new Error("couldn't reach another attribute test");
}

// Fairness is judged on the dice the app ships: the browser's crypto, not the bots' seeded stand-in.
async function realDice(u) {
  await u.eval(() => { localStorage.setItem("pb.realDice", "1"); location.reload(); });
  await u.wait(800);
}

const P2D6 = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
const sumDist = Object.fromEntries(Object.entries(P2D6).map(([k, v]) => [k, v / 36]));
const pAtLeast = (t) => Object.entries(P2D6).filter(([k]) => Number(k) >= t).reduce((a, [, v]) => a + v, 0) / 36;

const DICE = [
  { id: "test-2d6", rule: "dice-d6", rolls: 360, prepare: realDice, roll: rollTest, value: (r) => r.dice[0] + r.dice[1], expect: { dist: sumDist } },
  { id: "test-faces", rule: "dice-d6", from: "test-2d6", value: (r) => r.dice, expect: { faces: 6 } },
  { id: "test-success-rate", rule: "test-bands", from: "test-2d6", expect: { p: (r) => pAtLeast(10 - r.attr), hit: (r) => r.outcome === "success" } },
  { id: "test-failure-rate", rule: "test-bands", from: "test-2d6", expect: { p: (r) => 1 - pAtLeast(7 - r.attr), hit: (r) => r.outcome === "failure" } },
  { id: "yesno-die", rule: "oracle-yesno", rolls: 360, prepare: realDice,
    async roll(u) {
      // The story keeps a window of beats, so a new answer is told apart by its id, not a count.
      const last = () => u.eval(() => { const all = [...document.querySelectorAll('[data-bot="beat"][data-bot-kind="oracle"]')]; const b = all[all.length - 1]; return b ? { id: b.dataset.beat || "", beat: b.dataset.beat || "", text: b.textContent || "" } : null; });
      const b0 = await last();
      await u.tap("pen-yesno");
      for (let i = 0; i < 20; i++) { const b = await last(); if (b && (!b0 || b.id !== b0.id || b.beat !== b0.beat)) { const m = (b.text || "").match(/d6\s*(\d)/); if (m) return Number(m[1]); } await u.wait(60); }
      throw new Error("the yes/no answer never reached the story");
    },
    expect: { faces: 6 } },
];

// --- Random states: many new investigators and cases, each checked against creation ------
const RANDOM = [{
  id: "new-case", rule: "creation", rules: ["deck-composition", "first-scene"], count: 40,
  async make(u) {
    await u.eval(() => { localStorage.removeItem("citr:v1"); location.reload(); });
    await u.wait(700);
    await deal(u);
    const t = await table(u);
    const labels = await u.eval(() => [...document.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).filter((l) => /fatigue \d+ of \d+|clock \d+ of \d+/.test(l)));
    const tiles = await u.all("scene-pick");
    return { t, labels, tiles };
  },
  check({ t, labels, tiles }) {
    const p = [];
    const attrs = ["power", "insight", "method"].map((a) => num(t[a])).sort();
    if (attrs.join(",") !== "0,1,2") p.push(`attributes ${attrs.join("/")}, the book says 2/1/0`);
    if (num(t.fatigue) !== 0) p.push(`a new investigator starts with ${t.fatigue} fatigue`);
    if (num(t.clock) !== 0) p.push(`the clock starts at ${t.clock}`);
    if (num(t.obligations) !== 1) p.push(`${t.obligations} obligations at creation, the book says one`);
    if (num(t.keywords) !== 1) p.push(`${t.keywords} keywords at creation, the book says one signature keyword`);
    if (num(t.deck) !== 42) p.push(`the clue deck holds ${t.deck}, the book says 42 (ace–10 in four suits, two jokers)`);
    if (num(t.truthdeck) !== 9) p.push(`the truth deck holds ${t.truthdeck} after three set aside, the book says 9`);
    if (num(t.danger) !== 0) p.push(`a new case starts at danger ${t.danger}`);
    if (!labels.some((l) => /fatigue 0 of 5/.test(l))) p.push("the fatigue track does not read out of five boxes");
    if (!labels.some((l) => /clock 0 of 4/.test(l))) p.push("the clock does not read out of four segments");
    const open = tiles.filter((x) => !x.barred).map((x) => x.type);
    if (open.join(",") !== "investigation") p.push(`a new case offers ${open.join(", ")}; the book begins with an investigation`);
    return p;
  },
}];

// Start playing: the deal card, then into the first scene's picker.
async function deal(u) {
  await u.tap("next");
  await u.wait(300);
  if (await u.has("dialog-action")) {
    const acts = await u.all("dialog-action");
    const i = acts.findIndex((a) => /play the first scene/i.test(a.label || a.text));
    await u.tap("dialog-action", { index: i >= 0 ? i : 0 });
    await u.wait(300);
  }
}

module.exports = {
  mode: "solo",
  setDice: "(list) => { window.__pbDice = (window.__pbDice || []).concat(list.map(([, v]) => v - 1)); }",
  setup: deal,
  dice: DICE,
  cases: CASES,
  random: RANDOM,
  // Numbers in data.js (extracted from the book) that the checks above must notice if planted.
  data: [
    { file: "data.js", pattern: "\\{ min: -99, max: (\\d+), stage: \"infiltration_skipped\"" },
    { file: "data.js", pattern: "\\{ min: (\\d+), max: 5, startStage: \"infiltration\"" },
    { file: "data.js", pattern: "\\{ min: 6, max: 99, startStage: \"infiltration\", threatLevel: (\\d+)" },
    { file: "data.js", pattern: "\\{ min: -99, max: (\\d+), id: \"failure\"" },
    { file: "data.js", pattern: "\\{ min: (\\d+), max: 9, id: \"cost\"" },
    { file: "data.js", pattern: "\\{ min: (\\d+), max: 99, id: \"success\"" },
    { file: "data.js", pattern: "\\{ min: (\\d+), max: 4, id: \"discard\", text: \"Discard a card" },
    { file: "data.js", pattern: "export const FATIGUE_BOXES = (\\d+);" },
    { file: "data.js", pattern: "export const CLOCK_SEGMENTS = (\\d+);" },
    { file: "data.js", pattern: "export const ATTRIBUTE_ARRAY = \\[(\\d+), 1, 0\\];" },
  ],
};
