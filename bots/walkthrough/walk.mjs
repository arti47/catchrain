// A full solo playthrough of Caught in the Rain, driven by the app's data-bot tags,
// screenshotted step by step, with every rule the app applies exercised at least once.
// Usage: npm run walkthrough [-- seed]  →  bots/reports/walkthrough/ (walk.json + img/)
import { createRequire } from "module";
import { writeFileSync, mkdirSync, rmSync } from "fs";
import { join } from "path";
const ROOT = new URL("../../", import.meta.url).pathname;
const require = createRequire(ROOT + "package.json");
const { chromium } = require("playwright-core");
const { serve, launch } = await import(new URL("../../tests/server.mjs", import.meta.url).href);

const OUT = process.env.WALK_OUT || new URL("../reports/walkthrough", import.meta.url).pathname;
rmSync(OUT, { recursive: true, force: true });
mkdirSync(join(OUT, "img"), { recursive: true });
const SEED = Number(process.argv[2] || 4207);

const { server, port } = await serve(ROOT);
const browser = await launch(chromium);
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: "reduce", serviceWorkers: "block" });
const page = await ctx.newPage();
const base = `http://127.0.0.1:${port}/index.html`;
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

// Seeded dice (replayable), and a steering queue for the few staged rolls: a value pushed
// to window.__steer answers the next 32-bit request (randInt(n) returns value % n).
await page.addInitScript((seed) => {
  let a = seed >>> 0;
  const next = () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0); };
  const saved = sessionStorage.getItem("walk.rng");
  if (saved) a = Number(saved);
  window.__steer = [];
  const fill = (arr) => {
    for (let i = 0; i < arr.length; i++) {
      if (arr.BYTES_PER_ELEMENT === 4 && window.__steer.length) arr[i] = window.__steer.shift() >>> 0;
      else arr[i] = next() >>> (32 - arr.BYTES_PER_ELEMENT * 8);
    }
    try { sessionStorage.setItem("walk.rng", String(a)); } catch (_) {}
    return arr;
  };
  Object.defineProperty(crypto, "getRandomValues", { value: fill, configurable: true });
}, SEED);

// --- recording --------------------------------------------------------------------
const steps = [];
const covered = new Map();     // rule id → first step number
const functions = new Map();   // app function → first step number
let chapter = { id: "", title: "", intro: "" };
const chapters = [];
let seenJournal = new Set();
let shotN = 0;

const wait = (ms = 220) => page.waitForTimeout(ms);
const state = () => page.evaluate(() => { const s = JSON.parse(localStorage.getItem("citr:v1") || "{}"); return s.activeId ? s.careers[s.activeId] : null; });
async function journalNew() {
  const c = await state();
  if (!c) return [];
  const out = [];
  for (const e of c.journal || []) {
    if (seenJournal.has(e.id)) continue;
    seenJournal.add(e.id);
    const m = e.meta || {};
    if (e.kind === "event" && !m.major) continue;
    out.push({ kind: e.kind, text: m.prose || e.text, mech: e.text !== (m.prose || e.text) ? e.text : null, line: m.line || null });
  }
  return out;
}
async function readCard() {
  return page.evaluate(() => {
    const d = [...document.querySelectorAll("[data-bot=dialog]")].pop();
    if (!d) return null;
    const res = d.querySelector("[data-bot=test-result]");
    return {
      title: d.dataset.botTitle, inline: d.dataset.botInline === "1",
      test: res ? { ...Object.fromEntries(Object.entries(res.dataset).filter(([k]) => k.startsWith("bot") && k !== "bot").map(([k, v]) => [k.slice(3).toLowerCase(), v])) } : null,
      events: [...d.querySelectorAll("[data-bot=event]")].map((e) => ({ t: e.dataset.botT, text: e.querySelector(".event-text") ? e.querySelector(".event-text").textContent.replace(/\s+/g, " ").trim() : e.textContent.trim(), total: e.dataset.botTotal, value: e.dataset.botValue, note: e.dataset.botNote })),
      choices: [...d.querySelectorAll("[data-bot=choice]")].map((b) => b.dataset.botLabel),
      actions: [...d.querySelectorAll("[data-bot=dialog-action]")].map((b) => b.dataset.botLabel || b.textContent.trim()),
      field: !!d.querySelector("[data-bot=prompt-input]"),
      dice: !!d.querySelector("[data-bot=die-face]"),
      body: (d.querySelector(".modal-body") || d).innerText.replace(/\s+\n/g, "\n").trim().slice(0, 600),
    };
  });
}
async function table() {
  return page.evaluate(() => { const t = document.querySelector("[data-bot=table]"); return t ? Object.fromEntries(Object.entries(t.dataset).filter(([k]) => k.startsWith("bot") && k !== "bot").map(([k, v]) => [k.slice(3).toLowerCase(), v])) : null; });
}

function begin(id, title, intro) { chapter = { id, title, intro }; chapters.push(chapter); }
function cover(ids, n) { for (const id of [].concat(ids || [])) if (!covered.has(id)) covered.set(id, n); }
function used(names, n) { for (const id of [].concat(names || [])) if (!functions.has(id)) functions.set(id, n); }

/** One step of the walkthrough: what is on screen now, what was pressed to get here, and what the rules did. */
async function step(title, { press = "", rules = [], fn = [], explain = "", staged = "", full = false } = {}) {
  await wait(320);
  const n = steps.length + 1;
  const img = `img/${String(++shotN).padStart(3, "0")}.jpg`;
  await page.screenshot({ path: join(OUT, img), type: "jpeg", quality: 70, fullPage: full });
  const card = await readCard();
  const tb = await table();
  const story = await journalNew();
  const auto = card ? autoRules(card) : [];
  const allRules = [...new Set([...rules, ...auto])];
  cover(allRules, n); used(fn, n);
  const route = await page.evaluate(() => location.hash.replace(/^#\//, "").split("?")[0] || "play");
  steps.push({ n, chapter: chapter.id, title, press, explain, staged, rules: allRules, fn, img, card, table: tb, story, route });
  process.stdout.write(`${n}. [${chapter.id}] ${title}${staged ? " (staged)" : ""}\n`);
  return card;
}

/** The rules a card shows, from what is on it. */
function autoRules(card) {
  const r = new Set();
  const ts = new Set(card.events.map((e) => e.t));
  if (card.test) { r.add("dice-d6"); r.add("test-sum"); r.add("test-bands"); r.add("test-attribute"); if (card.test.outcome !== "success") r.add("test-consequences"); }
  if (ts.has("consequence") || ts.has("threat_acts")) { r.add("consequence-sum"); r.add("consequence-bands"); }
  if (ts.has("threat_acts")) r.add("threats-act");
  if (ts.has("keyword_gained") && card.test && card.test.outcome === "failure") r.add("failure-keyword");
  if (ts.has("random_event") && card.test) r.add("doubles-event");
  if (card.events.some((e) => e.t === "danger" && e.note === "halved")) { r.add("below-danger"); r.add("danger-halve"); }
  if (card.events.some((e) => e.t === "danger" && e.note === "moving on")) r.add("danger-stage");
  if (card.events.some((e) => e.t === "danger" && !e.note)) r.add("danger-consequence");
  if (ts.has("threat_marked")) r.add("threat-marks");
  if (ts.has("threat_up")) r.add("threat-raise-least");
  if (ts.has("fatigue")) r.add("fatigue-track");
  if (ts.has("attribute_struck")) r.add("fatigue-track");
  if (ts.has("force_escape")) r.add("forced-escape");
  if (ts.has("game_over")) r.add(card.events.some((e) => /deck/i.test(e.text)) ? "deck-empty-ends" : "consequence-end");
  if (ts.has("deck_empty")) r.add("deck-empty-ends");
  if (ts.has("joker_no_sets")) r.add("joker-double");
  if (ts.has("false_lead")) r.add("joker-false-lead");
  if (ts.has("discard_false_lead")) r.add("false-lead-discard");
  if (ts.has("discard_established_truth")) r.add("truth-replace");
  if (ts.has("rival_returns") || ts.has("rival_defeated")) r.add("rivals");
  if (ts.has("investigation_roll")) { r.add("investigation-roll"); r.add("investigation-bands"); }
  if (ts.has("rest")) { r.add("rest-fatigue"); r.add("rest-strikes"); r.add("scene-discard"); }
  if (ts.has("signature_cleared")) r.add("rest-signature");
  if (ts.has("obligation_attended")) { r.add("obligation-strike"); r.add("scene-discard"); }
  if (ts.has("clock")) r.add("clock-mark");
  if (ts.has("threats_left")) r.add("threats-clear");
  if (ts.has("day_end")) { r.add("day-boundary"); r.add("day-obligations"); r.add("day-event"); }
  if (ts.has("keyword_used")) r.add("keyword-actions");
  if (ts.has("new_clue") && card.test && card.test.outcome === "success") r.add("bonus-clue");
  if (ts.has("new_clue") || ts.has("strengthen_clue")) r.add("acquisition-clue");
  return [...r];
}

// --- acting -----------------------------------------------------------------------------
const sel = (name, where = {}) => `[data-bot="${name}"]` + Object.entries(where).map(([k, v]) => `[data-bot-${k}="${v}"]`).join("");
async function tap(name, where = {}, { index = -1 } = {}) {
  const loc = page.locator(sel(name, where));
  const n = await loc.count();
  if (!n) throw new Error(`nothing tagged ${sel(name, where)} on screen`);
  const el = index < 0 ? loc.nth(n - 1) : loc.nth(index);
  await el.scrollIntoViewIfNeeded();
  await el.click();
  await wait();
}
const next = (label) => tap("next", label ? { label } : {});
async function tapText(name, { role = "button", exact = false } = {}) {
  const loc = page.getByRole(role, { name, exact });
  const n = await loc.count();
  if (!n) throw new Error(`no ${role} named "${name}"`);
  await loc.nth(n - 1).scrollIntoViewIfNeeded();
  await loc.nth(n - 1).click();
  await wait();
}
async function go(r) { await page.evaluate((x) => { location.hash = "#/" + x; }, r); await wait(400); }
async function stage(label, fn, arg) {
  await page.evaluate(({ src, arg }) => {
    const s = JSON.parse(localStorage.getItem("citr:v1"));
    const c = s.careers[s.activeId];
    // eslint-disable-next-line no-new-func
    new Function("c", "s", "arg", src)(c, s, arg);
    localStorage.setItem("citr:v1", JSON.stringify(s));
  }, { src: fn, arg });
  await page.reload();
  await wait(500);
  return label;
}
async function toggle(name) {
  const row = page.locator("label.switch").filter({ has: page.locator(".opt-text", { hasText: new RegExp("^" + name) }) });
  if (!(await row.count())) throw new Error(`no switch named ${name}`);
  await row.first().scrollIntoViewIfNeeded();
  await row.first().click();
  await wait(250);
}
async function setSetting(k, v) {
  await page.evaluate(({ k, v }) => { const s = JSON.parse(localStorage.getItem("citr:v1:settings") || "{}"); s[k] = v; localStorage.setItem("citr:v1:settings", JSON.stringify(s)); }, { k, v });
  await page.reload(); await wait(500);
}

const LINES = [
  "Rain on the glass, and nobody looks up.", "A door that should be locked is not.", "The night porter knows more than he says.",
  "It smells of wet coats and old paper.", "A name I have heard before, in another case.", "The light buzzes, flickers, and holds.",
  "Somebody has been here before me tonight.", "The ledger is missing its last three pages.",
];
let lineN = 0;
const aLine = () => LINES[lineN++ % LINES.length];

/**
 * Answer every card in front of us, photographing each one first. `plan` steers:
 *   dice: [faces…] for manual dice; choose(title, labels) → index; action(title, labels) → index;
 *   text: [lines…] for fields; note(card) → { title, explain, rules } for the step.
 */
async function cards(plan = {}, press = "") {
  let first = true;
  for (let i = 0; i < 24; i++) {
    const card = await readCard();
    if (!card) return;
    const info = plan.note ? plan.note(card) || {} : {};
    await step(info.title || card.title || "A card", { press: first ? press : "", explain: info.explain || explainCard(card), rules: info.rules || [], staged: info.staged || plan.staged || "", fn: info.fn || [] });
    first = false;
    if (card.dice) {
      const faces = await page.locator("[data-bot=die-face]").evaluateAll((els) => [...new Set(els.map((e) => e.dataset.botDie))]);
      for (const die of faces) {
        const f = plan.dice && plan.dice.length ? plan.dice.shift() : 1 + Math.floor(Math.random() * 6);
        await tap("die-face", { die, face: String(f) });
      }
      continue;
    }
    if (card.field) {
      await page.locator("[data-bot=prompt-input]").last().fill(plan.text && plan.text.length ? plan.text.shift() : aLine());
      await tap("dialog-action", {}, { index: 0 });
      continue;
    }
    if (card.choices.length) {
      const idx = plan.choose ? plan.choose(card.title, card.choices) : defaultChoice(card.title, card.choices);
      await tap("choice", { index: String(idx < 0 ? 0 : idx) });
      continue;
    }
    if (card.actions.length) {
      const idx = plan.action ? plan.action(card.title, card.actions) : 0;
      const loc = page.locator("[data-bot=dialog-action]");
      await loc.nth(Math.max(0, idx)).click();
      await wait(300);
      continue;
    }
    throw new Error(`card "${card.title}" has nothing to press`);
  }
}
function defaultChoice(title, labels) {
  if (/approach|deal with|how does/i.test(title)) {
    const vals = labels.map((l) => Number(l.split(" ").pop()));
    return vals.indexOf(Math.max(...vals));
  }
  if (/outcome stands/i.test(title)) {
    const tot = labels.map((l) => Number((l.match(/= (\d+)/) || [])[1]));
    return tot.indexOf(Math.max(...tot));
  }
  return 0;
}
const pickLabel = (re) => (title, labels) => { const i = labels.findIndex((l) => re.test(l)); return i < 0 ? 0 : i; };

/** Plain-language account of a card, from what is printed on it. */
function explainCard(card) {
  const bits = [];
  if (card.test) {
    const t = card.test;
    const band = t.outcome === "failure" ? "1–6 is a failure" : t.outcome === "cost" ? "7–9 is a success at a cost" : "10+ is a success";
    bits.push(`The test: 2d6 (${t.dice.replace(",", " + ")}) + the attribute (${t.attr}) = ${t.total}. On the book's table ${band}.`);
    if (t.danger !== undefined && t.danger !== "") bits.push(`Danger was ${t.danger}: ${Number(t.total) < Number(t.danger) ? "the total fell under it, so a threat comes in and danger is halved, rounded up." : "the total cleared it."}`);
  }
  for (const e of card.events) {
    if (e.t === "test") continue;
    bits.push(e.text);
  }
  if (!bits.length) bits.push(card.body.split("\n").slice(0, 3).join(" "));
  return bits.join(" ");
}

// --- the playthrough --------------------------------------------------------------------
const NOTE = {};
const book = (cite) => `(${cite})`;
const result = { seed: SEED, started: new Date().toISOString() };

try {
  await page.goto(base); await wait(600);

  // ===== Chapter 1 — a blank app =====
  begin("start", "A blank app", "Nothing on the device yet. The first screen says what the game is in three panels and offers one button.");
  await step("The first screen", { explain: "A blank app: three illustrated panels and Start playing. The line above the button is the guide — it always names the next thing to press.", fn: ["intro", "guide"] });
  await next("Start playing");
  await cards({ action: pickLabel(/play the first scene/i), note: (c) => ({ title: "An investigator and a case, dealt", explain: "Start playing rolls a name, a trait, attributes 2/1/0 in random order, an obligation and a signature keyword, then the case: a location, an object and a treachery from the genre's tables. Standard difficulty: 42 clue cards, 12 face cards with three set aside.", rules: ["creation", "problem", "deck-composition"], fn: ["start-playing"] }) }, "Start playing");
  await step("The Table", { explain: "The Table is where the case is told and played. The desk at the top holds the investigator, the clue deck (42), the clock and danger; the case strip below it states the problem. The scene picker is at the foot: the first scene of a case must be an investigation, so the other three tiles are barred.", rules: ["first-scene", "deck-composition"], fn: ["desk", "case-strip", "scene-picker"] });

  // ===== Chapter 2 — reading the Table =====
  begin("read", "Reading the Table", "Every number on the desk opens the rule behind it, and the guide's Why? explains the moment you are in.");
  await page.locator("[data-bot=table] .desk-item").nth(3).click(); await wait(300);
  await step("Danger, explained", { press: "Tap Danger on the desk", explain: "A rules sheet: danger starts at 0, rises by 1 for each move to a new stage, is halved (rounded up) when a test total falls below it, and the investigation roll adds it to 1d6.", fn: ["rule-sheet"] });
  await page.keyboard.press("Escape"); await wait();
  await page.locator("[data-bot=table] .desk-item").nth(2).click(); await wait(300);
  await step("The clock, explained", { press: "Tap the clock", explain: "Every scene marks one of four clock segments; when the fourth is marked the day turns.", fn: ["rule-sheet"] });
  await page.keyboard.press("Escape"); await wait();
  await page.locator(".coach .coach-toggle").first().click(); await wait(250);
  await step("The guide, opened", { press: "Tap the guide's line", explain: "The guide says what to press next and what it costs. Opened, it offers Why? — what each choice does and how near each ending is.", fn: ["guide"] });
  await tapText("Why?"); await wait(300);
  await step("Why? — the moment you are in", { press: "Why?", explain: "Every scene you could take and what it costs; how near the case is to each of its four endings; and what three guesses would be worth if you stopped now.", fn: ["why"] });
  await page.keyboard.press("Escape"); await wait();
  await page.locator("a.case-strip").click(); await wait(400);
  await step("The mystery sheet", { press: "Tap the case strip", explain: "The book's mystery sheet, on one page: the problem, danger, the scene, every clue set, the truth deck, threats and rivals. It only shows; play happens on the Table.", fn: ["mystery-sheet"] });
  await go("play");

  await go("settings");
  await toggle("Rivals");
  await wait(300);
  await step("Game rules: rivals on", { press: "Settings › Rivals", explain: "The optional rules from Chapter 3 are switches. Career is on by default; rivals is switched on here so that threats can come back.", fn: ["settings"] });
  await go("play");

  // ===== Chapter 3 — the first investigation (app dice) =====
  begin("investigate", "The first investigation", "Played on the app's own dice: nothing staged.");
  await next();
  await cards({ note: (c) => (c.title === "Investigation" ? { title: "The investigation roll", rules: ["investigation-roll", "investigation-bands"], fn: ["investigation-scene"] } : null) }, "Investigation scene");
  await step("The scene opens on its two questions", { explain: "Every scene opens with the book's two questions — where is this, who is here — with oracle words already out as tiles. The stage rail shows where in the investigation you are.", fn: ["framing-beat", "stage-rail"] });
  await page.locator("[data-bot=frame-word]").first().click();
  await page.locator("[data-bot=frame-input]").fill(await page.locator("[data-bot=frame-input]").inputValue() + " — the museum after closing, a guard who will not look up.");
  await wait(150);
  await step("Writing the scene", { press: "Tap an oracle word, then write", explain: "A tile drops its word into the answer; the rest is yours.", fn: ["framing-beat"] });
  await tap("frame-set");
  await step("The scene, set", { press: "Set the scene", explain: "The answer is the scene's opening paragraph in the story.", fn: ["story"] });

  let actedOnce = false, lineOnce = false, chipOnce = false;
  for (let k = 0; k < 14; k++) {
    const t = await table();
    if (!t || t.scene !== "investigation" || t.done === "1") break;
    const threats = await page.locator("[data-bot=threat]").count();
    if (threats && !actedOnce) {
      actedOnce = true;
      await tap("act-against");
      await cards({}, "Act against it");
      continue;
    }
    const label = await page.locator("[data-bot=next]").getAttribute("data-bot-label");
    await next();
    await cards({}, label);
    if (!lineOnce && (await page.locator("[data-bot=beat-line]").count())) {
      lineOnce = true;
      const box = page.locator("[data-bot=beat-line]").last();
      await box.fill("My hand is on the railing; I count the steps.");
      await box.blur(); await wait();
      await step("A line of your own under a beat", { press: "Type under the newest beat", explain: "Every beat of the scene in play has a faint Add a line…, seeded with a two-word oracle prompt. It saves as you type and no undo takes it away.", fn: ["add-a-line"], rules: ["story-roll"] });
    }
    if (!chipOnce && (await page.locator(".dice-chip summary").count())) {
      chipOnce = true;
      await page.locator(".dice-chip summary").last().click(); await wait();
      await step("The arithmetic behind a sentence", { press: "Tap a dice chip", explain: "The story reads as sentences; the chip beside each roll keeps the exact arithmetic one tap away.", fn: ["dice-chip"] });
    }
  }
  // The pen.
  await page.locator("[data-bot=pen-input]").fill("I leave by the loading bay. Somebody's cigarette is still warm.");
  await wait(120);
  await tap("pen-keep");
  await step("The pen: your own line", { press: "Write, then Keep", explain: "The pen at the foot of the story keeps whatever you write as a paragraph of the case.", fn: ["pen"] });
  await tap("pen-oracle");
  await step("The pen: ask the oracle", { press: "Oracle", explain: "Two or three words from the subject oracles (action, descriptor, focus — ruling A25) land in the story as the game's answer.", rules: ["oracle-subject"], fn: ["pen-oracle"] });
  await tap("pen-yesno");
  await step("The pen: yes or no", { press: "Yes / no", explain: "A closed question goes to the 1d6 yes/no oracle (ruling A11).", rules: ["oracle-yesno"], fn: ["pen-yesno"] });

  // End the scene; keep a rival if one is offered.
  for (let k = 0; k < 6; k++) {
    const label = await page.locator("[data-bot=next]").getAttribute("data-bot-label").catch(() => null);
    if (!label) break;
    if (/end the scene/i.test(label)) {
      await next();
      await cards({ choose: (title, labels) => (/follows you out/i.test(title) ? 0 : 0), note: (c) => (/follows you out/i.test(c.title) ? { title: "A threat follows you out — keep it as a rival", explain: "With the rivals rule, a threat still standing at the end of a scene can join your list of six, at level 2 or its own level if higher.", rules: ["rivals", "threats-clear"] } : null) }, "End the scene");
      break;
    }
    await next(); await cards({}, label);
  }
  await step("The chapter closes", { explain: "The scene ends; the clock moves one segment. The scene picker comes back at the foot of the story.", rules: ["clock-mark"], fn: ["chapter-break"] });

  // ===== Chapter 4 — the other scenes =====
  begin("scenes", "Rest, obligation and truth", "The three other kinds of scene, each with its cost.");
  const pick = async (type) => { await tap("scene-pick", { type }); };
  await pick("rest");
  await cards({ note: (c) => ({ title: "A rest scene", fn: ["rest-scene"] }) }, "Rest tile");
  await step("A rest scene asks its two questions too", { explain: "Rest and obligation scenes are scenes: they open on the same two questions.", fn: ["framing-beat"] });
  await page.locator("[data-bot=frame-input]").fill("A booth at the all-night café; the waitress calls me love.");
  await tap("frame-set");
  await next("End the scene"); await cards({}, "End the scene");
  await pick("obligation");
  await cards({ note: (c) => (c.title === "Obligation" ? { title: "An obligation scene", fn: ["obligation-scene"] } : { title: c.title }) }, "Obligation tile");
  await next("End the scene"); await cards({}, "End the scene");
  // A truth scene needs a clue set; the first investigation took one.
  const sets = Number((await table()).sets);
  if (sets > 0) {
    await pick("truth");
    await cards({ note: (c) => (/truth/i.test(c.title) || /connection/i.test(c.title) ? { title: c.title.includes("connection") ? "The truth cards turn over" : "Establish a truth", rules: ["truth-reveal"], fn: ["truth-scene"] } : null) }, "Truth tile");
    await next("End the scene"); await cards({}, "End the scene");
  }
  // Fill the day: investigations until the clock turns.
  for (let k = 0; k < 8; k++) {
    const t = await table();
    if (!t || Number(t.day) > 1) break;
    const label = await page.locator("[data-bot=next]").getAttribute("data-bot-label");
    await next();
    await cards({ action: (title, labels) => { const i = labels.findIndex((l) => /resolve it with a test/i.test(l)); return i >= 0 ? i : 0; }, note: (c) => (/is over/i.test(c.title) ? { title: "The day turns", explain: explainCard(c) + " The day is over: every obligation not attended costs a fatigue, the clock and obligation strikes clear, and a random event opens the new day — resolved with a test.", rules: ["day-boundary", "day-obligations", "day-event"], fn: ["dawn"] } : null) }, label);
  }
  await step("A new day", { explain: "Day 2: the clock is empty again and the obligations are back.", fn: ["dawn"] });

  // ===== Chapter 5 — undo =====
  begin("undo", "Undo", "Twenty steps deep; a line you wrote survives it.");
  const before = await table();
  await next(); await cards({}, await page.locator("[data-bot=next]").getAttribute("data-bot-label").catch(() => "Next"));
  await step("After one more step", { explain: "One more step taken." });
  await page.locator("#undo-btn").click(); await wait(400);
  await step("…and taken back", { press: "Undo (header)", explain: `Undo restores the state before the last step: danger ${before.danger}, fatigue ${before.fatigue}, clock ${before.clock}. Anything you wrote under a beat stays.`, fn: ["undo"] });

  // ===== Chapter 6 — the end of case 1 =====
  begin("solve1", "Closing the first case", "Resolve the mystery at the end of a scene; name three cards; answer what you earned.");
  for (let k = 0; k < 10; k++) {
    if (await page.locator("[data-bot=resolve]").count()) break;
    const label = await page.locator("[data-bot=next]").getAttribute("data-bot-label");
    await next(); await cards({}, label);
  }
  await tap("resolve");
  await cards({ note: () => ({ title: "Resolve the mystery?", explain: "You may resolve the mystery at the end of any scene. It ends the case for good.", rules: [], fn: ["resolve"] }) }, "Resolve the mystery");
  await step("The solve: twelve face cards", { explain: "Three face cards were set aside before play. Cards revealed in truth scenes are struck — ruled out — but can still be picked.", fn: ["solve-picker"] });
  const pickCards = async (want) => {
    const all = await page.locator("[data-bot=guess-card]").evaluateAll((els) => els.map((e) => ({ card: e.dataset.botCard, ruled: e.dataset.botRuled })));
    const choices = want || all.filter((x) => x.ruled !== "1").slice(0, 3).map((x) => x.card);
    for (const c of choices) await tap("guess-card", { card: c });
    return choices;
  };
  const guesses1 = await pickCards();
  await step("Three cards named", { press: guesses1.join(", "), explain: "Tap to name a card, tap again to take it back.", fn: ["solve-picker"] });
  await next("Reveal the three cards");
  await cards({}, "Reveal the three cards");
  await step("The reveal", { explain: "The three set-aside cards turn over. A guess is right when it names one of them — unless that card appears twice across the truth cards, which makes it a red herring. Each correct guess earns one experience, plus the difficulty's bonus (standard +2).", rules: ["solve-score", "red-herring", "xp-award"], fn: ["reveal"] });
  if (await page.getByRole("button", { name: "Answer" }).count()) {
    await page.getByRole("button", { name: "Answer" }).first().click(); await wait(300);
    await cards({ text: ["The location was where the Resident first met the person who would betray them."] }, "Answer");
    await step("An answer, written as true", { explain: "Each correct guess buys one answer, in order: why the location, why the object, why the treachery.", rules: ["solve-answers"], fn: ["answers"] });
  } else {
    await step("No answers this time", { explain: "No correct guesses means no answers: the truth stays out there.", rules: ["solve-answers"] });
  }
  if (await page.getByRole("button", { name: /lingering question/i }).count()) {
    await page.getByRole("button", { name: /lingering question/i }).first().click(); await wait(300);
    await cards({ text: ["Who was the night porter really waiting for?"] }, "Add a lingering question");
  }
  await step("A lingering question", { explain: "Questions left open can seed the next mystery.", fn: ["lingering"] });
  const dangerEnd1 = Number((await state()).mystery.danger);
  await next("Close the case");
  await cards({}, "Close the case");
  await step("The case closed", { explain: `The mystery goes into the career's history. Danger ended at ${dangerEnd1}; the next case starts at half of it, rounded up (${Math.ceil(dangerEnd1 / 2)}).`, rules: ["danger-carry"], fn: ["close-case"] });

  // ===== Chapter 7 — the career =====
  begin("career", "Between cases: the career", "Experience is spent between mysteries.");
  await go("careers");
  await step("Careers and experience", { explain: "The investigator's experience and the six benefits it can buy (1–6 XP); two of them add an obligation.", rules: ["xp-benefits"], fn: ["careers"], full: true });
  await page.getByRole("button", { name: /New obligation/ }).click(); await wait(300);
  await cards({ text: ["Visit my brother at the hospice every Sunday."] }, "New obligation (+2 XP)");
  await step("A new obligation, for 2 experience", { explain: "Shouldering a new obligation between mysteries pays 2 experience (Ch.3, Career).", rules: ["xp-benefits"], fn: ["new-obligation"] });
  const spend = page.locator("button", { hasText: "Spend" }).filter({ hasNot: page.locator("[disabled]") });
  const enabled = await page.locator("button:has-text('Spend'):not([disabled])").count();
  if (enabled) {
    await page.locator("button:has-text('Spend'):not([disabled])").first().click(); await wait(300);
    await cards({}, "Spend");
    await step("Experience spent", { explain: "The cheapest benefit bought: reduce the danger the next case starts at by 1.", rules: ["xp-benefits"], fn: ["spend-xp"] });
  }

  // ===== Chapter 8 — a second case, set up by hand, on Hard =====
  begin("case2", "A second case, set up by hand", "The mystery wizard: genre, difficulty, the problem and a motivation. Hard adds two red herrings and +3 experience.");
  await go("mystery");
  await step("The mystery wizard", { explain: "Pick the genre whose tables you roll on, and the difficulty.", fn: ["mystery-wizard"] });
  await tap("seg-opt", { group: "Difficulty", value: "hard" }).catch(async () => { await page.getByRole("radio", { name: /Hard/ }).click(); await wait(); });
  await tap("roll", { label: "Roll all three" });
  await tap("roll", { label: "Roll one" });
  await step("Hard, with the problem rolled", { press: "Hard · Roll all three · Roll one", explain: "Hard shuffles two duplicate face cards into the truth deck before the three are set aside — red herrings — and pays +3 experience.", rules: ["difficulty-deck", "problem"], fn: ["mystery-wizard"] });
  await next("Start the mystery");
  await go("play");
  const t2 = await table();
  await step("Case 2 begins", { explain: `Danger starts at ${t2.danger}: half the last case's ending danger, rounded up, less any danger the career spent.`, rules: ["danger-carry"] });

  // ===== Chapter 9 — manual dice and the rare rules, staged =====
  begin("staged", "Every remaining rule, staged", "Manual dice is switched on, so the faces are chosen like dice set down on a table. Where a rule needs a particular deck or state, the step says exactly what was arranged before it.");
  await go("settings");
  await toggle("Manual dice");
  await wait(300);
  await step("Manual dice on", { press: "Settings › Manual dice", explain: "Every resolution roll — tests, the investigation roll, consequences, threats, rest — is entered by tapping the faces you rolled. Table rolls stay digital (ruling A15).", fn: ["manual-dice", "settings"] });
  await go("play");

  // Each staged rule gets a fresh investigation scene, arranged exactly as its step says.
  const SETUP = `
    const m = c.mystery, inv = c.investigators[0];
    const order = ["infiltration", "discovery", "acquisition"];
    const stage = arg.stage || "discovery";
    m.scene = { id: "st" + Date.now(), type: "investigation", stage, order: order.concat(stage === "escape" ? ["escape"] : []), index: Math.max(0, order.indexOf(stage)), done: !!arg.done, forceEscape: false, startedAt: Date.now(), actorId: inv.id, participants: [inv.id], rolls: {}, framing: arg.framing || "(staged)" };
    if (stage === "escape") m.scene.index = 3;
    m.threats = (arg.threats || []).map((t, i) => ({ id: "th" + i + Date.now(), name: t[0], level: t[1], marks: t[2] || 0, removed: false, attachedTo: inv.id }));
    if (arg.danger !== undefined) m.danger = arg.danger;
    inv.fatigue = arg.fatigue || 0;
    inv.attributes = arg.attrs || { power: 2, insight: 1, method: 0 };
    inv.struck = arg.struck || {};
    if (arg.rivals) c.rivals = arg.rivals;
    if (arg.sets) m.clueSets = Object.assign(m.clueSets || {}, arg.sets);
    if (arg.burnAll) for (const s of Object.values(m.clueSets)) if (!s.truth) s.falseLead = true;
    if (arg.deckTop) m.clueDeck = arg.deckTop.concat(m.clueDeck.filter((x) => x.rank !== "JOKER"));
    if (arg.keywords) inv.keywords = inv.keywords.concat(arg.keywords);
    if (arg.signatureStruck) inv.keywords.forEach((k) => { if (k.signature) k.struck = true; });
    m.ended = false; m.endTrigger = null; m.round = null;
  `;
  const set = (rank, extra = {}) => ({ [rank]: { rank, cards: [{ id: "c" + rank, rank, suit: "H" }], entries: ["(staged clue)"], description: "(staged clue)", prompts: [], truth: false, falseLead: false, truthCards: [], ...extra } });
  const card = (rank, suit = "D") => ({ id: "k" + rank + suit + Math.random().toString(16).slice(2, 6), rank, suit });
  const findings = [];
  /** One staged rule: arrange, act, answer, and check the rule actually fired. */
  async function scenario({ title, arranged, arg, act = "next", dice = [], text, choose, action, expect = [], rules = [], explain = "", note }) {
    await stage(arranged, SETUP, arg);
    await step(`Arranged: ${title}`, { staged: arranged, explain: `Set up for this step: ${arranged}. Attributes are Power 2, Insight 1, Method 0, so the bot's approach is Power.` });
    let press = "";
    if (act === "next") { press = await page.locator("[data-bot=next]").getAttribute("data-bot-label"); await next(); }
    else if (act === "threat") { press = "Act against it"; await tap("act-against"); }
    else if (act === "keyword") { press = "Tap a ready keyword"; await tap("keyword", {}, { index: 0 }); }
    else if (typeof act === "function") press = await act();
    const seen = [];
    const plan = { dice: dice.slice(), text: text ? text.slice() : undefined, choose, action, staged: arranged,
      note: (c) => { for (const e of c.events) seen.push(e.t); const n = note ? note(c) : null; if (n) return n; return c.test || c.events.length ? { title, rules, explain: explainCard(c) + (explain ? " " + explain : "") } : null; } };
    await cards(plan, press);
    for (const t of expect) if (!seen.includes(t)) findings.push(`${title}: expected "${t}", saw ${seen.join(" ") || "nothing"}`);
  }
  const NO_RIVALS = [];

  await scenario({ title: "Doubles: a random event", arranged: "a discovery stage, no threats, danger 0", arg: { danger: 0, rivals: NO_RIVALS }, dice: [3, 3, 5], expect: ["random_event"], rules: ["doubles-event"], explain: "Doubles add a random event: three oracle words that change what happens next." });
  await scenario({ title: "10+: a bonus clue", arranged: "a discovery stage, no threats", arg: { danger: 0, rivals: NO_RIVALS }, dice: [6, 5], expect: ["new_clue", "stage"], rules: ["bonus-clue", "danger-stage"], explain: "Any 10+ also gains a clue, in any scene; clearing the stage moves on and costs 1 danger." });
  await scenario({ title: "Under danger: a threat, and danger halves", arranged: "danger 9, no threats", arg: { danger: 9, rivals: NO_RIVALS }, dice: [1, 2, 6], expect: ["threat_in", "danger"], rules: ["below-danger", "danger-halve", "failure-keyword"], explain: "A total under danger brings a level 1 threat and halves danger, rounded up." });
  await scenario({ title: "A consequence with no threat raises danger", arranged: "danger 2, no threats", arg: { danger: 2, rivals: NO_RIVALS }, dice: [1, 2, 2], expect: ["danger"], rules: ["danger-consequence", "consequence-bands"], explain: "1–3 on the consequences table raises a threat's level; with no threat present it raises danger by 1 (co-op: 3)." });
  await scenario({ title: "The least advanced threat rises; every threat acts", arranged: "two threats, levels 1 and 2", arg: { danger: 0, threats: [["A wet dog", 1], ["The landlord", 2]], rivals: NO_RIVALS }, dice: [3, 4, 1, 4, 4], expect: ["threat_up", "threat_acts"], rules: ["threat-raise-least", "threats-act", "consequence-sum"], explain: "Each threat not acted against rolls 1d6 + its level on the consequences table." });
  await scenario({ title: "Acting against a threat: marked twice, removed", arranged: "one level 2 threat", arg: { danger: 0, threats: [["The landlord", 2]], rivals: NO_RIVALS }, act: "threat", dice: [6, 5], expect: ["threat_marked", "threat_removed"], rules: ["threat-marks"], explain: "7–9 marks a threat once, 10+ twice; marks equal to its level remove it." });
  await scenario({ title: "The track fills: a strike, a threat, run", arranged: "fatigue 4, no threats", arg: { danger: 0, fatigue: 4, rivals: NO_RIVALS }, dice: [1, 2, 5], expect: ["attribute_struck", "force_escape"], rules: ["fatigue-track", "forced-escape"], explain: "The fifth box strikes the highest unstruck attribute, clears the track and carries the excess; mid-investigation a threat comes in if none is present and the scene skips to escape." });
  await scenario({ title: "A tie for the highest attribute: you choose", arranged: "fatigue 4, Power 2 and Insight 2", arg: { danger: 0, fatigue: 4, attrs: { power: 2, insight: 2, method: 0 }, rivals: NO_RIVALS }, dice: [1, 2, 5], choose: (t, l) => (/track is full/i.test(t) ? 1 : defaultChoice(t, l)), expect: ["attribute_struck"], rules: ["strike-tie"], explain: "When two attributes tie for highest, the player chooses which gives out (ruling A2).",
    note: (c) => (/track is full/i.test(c.title) ? { title: "The track is full — which gives out?", rules: ["strike-tie"], explain: "Power and Insight are tied at 2: the player chooses (ruling A2)." } : null) });
  await scenario({ title: "A keyword buys a re-roll", arranged: "three keywords in hand, no threats", arg: { danger: 0, rivals: NO_RIVALS, keywords: [{ id: "kwA", text: "Skeleton key", signature: false, struck: false }, { id: "kwB", text: "Old favour", signature: false, struck: false }, { id: "kwC", text: "Torch", signature: false, struck: false }] }, dice: [1, 2, 6, 6, 5], action: (() => { let once = false; return (t, l) => { const i = l.findIndex((x) => /re-roll with a keyword/i.test(x)); if (i >= 0 && !once) { once = true; return i; } return 0; }; })(), expect: [], rules: ["keyword-actions"], explain: "A keyword spent after seeing an outcome buys one re-roll: both results side by side, keep either.",
    note: (c) => (/outcome stands/i.test(c.title) ? { title: "Which outcome stands?", rules: ["keyword-actions"], fn: ["reroll"], explain: "The first roll and the re-roll side by side; you keep either." } : null) });
  await scenario({ title: "A keyword strengthens a clue", arranged: "an open clue set (the 7s), a keyword in hand", arg: { danger: 0, rivals: NO_RIVALS, sets: set("7"), keywords: [{ id: "kwD", text: "Magnifier", signature: false, struck: false }] }, act: "keyword", choose: (t, l) => (/^use/i.test(t) ? Math.max(0, l.findIndex((x) => /strengthen|search/i.test(x))) : 0), expect: ["keyword_used"], rules: ["keyword-actions"] });
  await scenario({ title: "A keyword removes a threat", arranged: "a level 3 threat, a keyword in hand", arg: { danger: 0, rivals: NO_RIVALS, threats: [["The man in the grey coat", 3]], keywords: [{ id: "kwE", text: "A friend at the precinct", signature: false, struck: false }] }, act: "keyword", choose: (t, l) => (/^use/i.test(t) ? Math.max(0, l.findIndex((x) => /eliminat|remove/i.test(x))) : 0), expect: ["threat_removed"], rules: ["keyword-actions"] });
  await scenario({ title: "A joker: one lead was never real", arranged: "a joker on top of the clue deck, the 7s open", arg: { danger: 0, rivals: NO_RIVALS, sets: set("7"), deckTop: [{ id: "jk1", rank: "JOKER", suit: null }] }, dice: [6, 5], choose: (t, l) => 0, expect: ["false_lead"], rules: ["joker-false-lead"], explain: "A joker turns one clue set that is not yet a truth into a false lead; its cards go, the joker leaves the game and the draw continues." });
  await scenario({ title: "A false lead's card: discarded, no replacement", arranged: "a 7 on top of the deck; the 7s are a false lead", arg: { danger: 0, rivals: NO_RIVALS, sets: set("7", { falseLead: true }), deckTop: [card("7", "D")] }, dice: [6, 5], expect: ["discard_false_lead"], rules: ["false-lead-discard"] });
  await scenario({ title: "A truth's card: discarded and replaced", arranged: "a 9 on top of the deck; the 9s are an established truth", arg: { danger: 0, rivals: NO_RIVALS, sets: set("9", { truth: true }), deckTop: [card("9", "C")] }, dice: [6, 5], expect: ["discard_established_truth"], rules: ["truth-replace"] });
  await scenario({ title: "A joker with nothing to burn: danger doubles", arranged: "a joker on top; every set already a truth or a false lead; danger 3", arg: { danger: 3, rivals: NO_RIVALS, burnAll: true, deckTop: [{ id: "jk2", rank: "JOKER", suit: null }] }, dice: [6, 5], expect: ["joker_no_sets"], rules: ["joker-double"] });
  await scenario({ title: "A threat follows you out, as a rival", arranged: "a finished scene with a level 2 threat still standing; rivals on", arg: { done: true, stage: "acquisition", threats: [["The night porter", 2]], rivals: NO_RIVALS }, choose: () => 0, expect: ["threats_left"], rules: ["rivals", "threats-clear"],
    note: (c) => (/follows you out/i.test(c.title) ? { title: "Keep it as a rival", rules: ["rivals"], explain: "A threat still standing at the end of a scene may join the list of six rivals, at level 2 or its own level if higher." } : null) });
  // The rival comes back: an investigation roll of 4 brings a threat; the rival die 5 brings a rival instead.
  await stage("scene cleared, ready for a new investigation", "c.mystery.scene = null; c.mystery.threats = []; c.investigators[0].struck = {}; c.investigators[0].fatigue = 0;");
  await page.evaluate(() => window.__steer.push(0));
  await step("Arranged: a rival on the list", { staged: "the rival list holds the night porter; the slot roll steered to the first", explain: "When a threat would be introduced and you have rivals, 4–6 on 1d6 brings back a rival instead, rolled on the list of six." });
  await tap("scene-pick", { type: "investigation" });
  await cards({ dice: [3, 5], staged: "investigation die 3 (+ danger), rival die 5", note: (c) => (c.events.some((e) => e.t === "rival_returns") ? { title: "A rival returns", rules: ["rivals"] } : null) }, "Investigation scene");
  if (await page.locator("[data-bot=frame-input]").count()) { await page.locator("[data-bot=frame-input]").fill("The parking garage, level minus two."); await tap("frame-set"); }
  if (await page.locator("[data-bot=threat]").count()) {
    await tap("act-against");
    await cards({ dice: [6, 5, 6, 5], staged: "faces 6 + 5", note: (c) => (c.events.some((e) => e.t === "rival_defeated") ? { title: "A rival beaten: off the list, and a keyword", rules: ["rivals"] } : null) }, "Act against it");
  }
  await scenario({ title: "Every attribute struck: leave the scene", arranged: "all three attributes struck mid-scene", arg: { danger: 0, rivals: [], struck: { power: true, insight: true, method: true } }, action: pickLabel(/leave the scene/i), expect: [], rules: ["struck-attribute"],
    note: (c) => (/nothing left/i.test(c.title) ? { title: "Nothing left to try", rules: ["struck-attribute"], explain: "A struck attribute cannot be used; with all three struck there is no test to make, so the investigator leaves empty-handed (ruling A22)." } : null) });
  if (/end the scene/i.test(await page.locator("[data-bot=next]").getAttribute("data-bot-label"))) { await next(); await cards({ choose: () => 0 }, "End the scene"); }
  await stage("fatigue 3, every attribute struck, the signature keyword struck", "const i = c.investigators[0]; i.fatigue = 3; i.struck = { power: true, insight: true, method: true }; i.keywords.forEach((k) => { if (k.signature) k.struck = true; }); c.mystery.scene = null;");
  await step("Arranged: worn out", { staged: "fatigue 3, every attribute struck, the signature keyword struck", explain: "Ready for a rest." });
  await tap("scene-pick", { type: "rest" });
  await cards({ dice: [2], staged: "rest die 2", note: (c) => (c.title === "Rest" ? { title: "Rest: fatigue, strikes, the signature keyword", rules: ["rest-fatigue", "rest-strikes", "rest-signature", "scene-discard"], explain: explainCard(c) + " A rest clears 1d6 fatigue right to left, every attribute strike, and recharges signature keywords; ordinary keywords stay struck. It costs one clue card." } : null) }, "Rest tile");
  if (await page.locator("[data-bot=frame-input]").count()) { await page.locator("[data-bot=frame-input]").fill("Home. The radiator knocks all night."); await tap("frame-set"); }
  await next("End the scene"); await cards({ choose: () => 0 }, "End the scene");
  await scenario({ title: "9 or more: the investigation is over", arranged: "a level 3 threat in the scene", arg: { danger: 0, rivals: [], threats: [["The drowned man", 3]] }, dice: [3, 4, 5, 6], expect: ["game_over"], rules: ["consequence-end"], explain: "A threat acts on 1d6 + its level: 6 + 3 = 9, and 9+ on the consequences table ends the investigation (ruling A23)." });
  result.findings = findings;
  await step("It ends here", { explain: "The end card names the trigger; all that is left is the solve.", fn: ["end-card"] });
  await next("Resolve the mystery");
  const m2 = (await state()).mystery;
  const all2 = m2.setAside.concat(m2.truthDeck, m2.truthRevealed).map((x) => x.rank + x.suit);
  const herring = all2.find((x, i) => all2.indexOf(x) !== i);
  const rest2 = (await page.locator("[data-bot=guess-card]").evaluateAll((els) => els.map((e) => e.dataset.botCard))).filter((x) => x !== herring).slice(0, 2);
  for (const cc of [herring, ...rest2]) await tap("guess-card", { card: cc });
  await step("A red herring named", { staged: `read from the save: ${herring} is in the truth cards twice`, press: [herring, ...rest2].join(", "), explain: "On Hard, two face cards are doubled. A guess naming a doubled card is a red herring and counts as wrong, even if one copy was set aside." });
  await next("Reveal the three cards"); await cards({}, "Reveal the three cards");
  await step("Hard's reveal", { explain: "The herring is marked; experience is correct guesses + 3 for Hard.", rules: ["red-herring", "solve-score", "xp-award"], fn: ["reveal"] });
  await next("Close the case"); await cards({}, "Close the case");

  // ===== Chapter 10 — Easy: an empty deck ends the case =====
  begin("case3", "Easy, and an empty deck", "Easy reveals three truth cards before play. A case also ends when the clue deck runs out.");
  await go("mystery");
  await tap("seg-opt", { group: "Difficulty", value: "easy" }).catch(async () => { await page.getByRole("radio", { name: /Easy/ }).click(); await wait(); });
  await tap("roll", { label: "Roll all three" }); await tap("roll", { label: "Roll one" });
  await next("Start the mystery"); await go("play");
  await step("Easy: three truth cards already out", { explain: "Easy reveals three truth cards at the start: they are ruled out before the first scene.", rules: ["difficulty-deck"] });
  await tap("scene-pick", { type: "investigation" }); await cards({ dice: [2] }, "Investigation scene");
  if (await page.locator("[data-bot=frame-input]").count()) { await page.locator("[data-bot=frame-input]").fill("The bus depot at dawn."); await tap("frame-set"); }
  for (let k = 0; k < 6; k++) { const t = await table(); if (!t || t.done === "1" || t.scene !== "investigation") break; await next(); await cards({ dice: [5, 6, 4, 4, 3, 5, 2] }, "Stage test"); }
  if (/end the scene/i.test(await page.locator("[data-bot=next]").getAttribute("data-bot-label"))) { await next(); await cards({ choose: () => 0 }, "End the scene"); }
  await stage("The clue deck down to one card", "c.mystery.clueDeck = c.mystery.clueDeck.filter((x) => x.rank !== 'JOKER').slice(0, 1);");
  await tap("scene-pick", { type: "rest" });
  await cards({ dice: [1], staged: "One clue card left · rest die 1", note: (c) => (c.events.some((e) => e.t === "deck_empty" || e.t === "game_over") ? { title: "The deck runs out", rules: ["deck-empty-ends"], explain: "A rest discards a clue card. With the last one gone the clue deck is empty — and an empty clue deck ends the investigation." } : null) }, "Rest tile");
  await step("The case ends on an empty deck", { explain: "Whatever emptied it, the mystery is over." });

  // ===== Chapter 11 — the rest of the app =====
  begin("tour", "Everything else", "The Notebook, the Book, the sheets and the settings.");
  await go("journal");
  await step("The Notebook", { explain: "Every case kept as its story, newest first; the one in play points back to the Table.", fn: ["notebook"], full: true });
  const folder = page.locator("details.case-folder > summary").first();
  if (await folder.count()) { await folder.click(); await wait(300); await step("A closed case, read back", { explain: "A closed case opens to its story, read-only: chapters, beats, your lines.", fn: ["notebook-case"] }); }
  await page.getByRole("button", { name: "Add someone" }).click(); await wait(250);
  await cards({ text: ["Marguerite, the night porter", "She keeps the keys and every secret behind them."] }, "Add someone");
  await step("People and places", { explain: "A house aid: the people and places you invent, kept so they are still here next week.", fn: ["cast"] });
  await page.getByRole("radio", { name: "Rolls" }).click().catch(() => {}); await wait(250);
  await step("The rolls", { explain: "Rolls: the dice alone, newest first — the record a referee would read.", fn: ["notebook-rolls"] });
  await go("rules");
  await step("The Book: rules", { explain: "The rules library: every rule in the book's words, each linking to the screen that applies it.", fn: ["book-rules"] });
  await go("tables");
  await page.locator("#screen details.acc summary").first().click(); await wait(200);
  await page.getByRole("button", { name: "Roll 1d66" }).first().click(); await wait(400);
  await step("The Book: tables", { press: "Open a table · Roll 1d66", explain: "All 34 d66 tables, searchable; a roll lands as two dice on the row.", fn: ["book-tables"] });
  await go("oracle");
  await page.getByRole("button", { name: "Ask", exact: true }).click(); await wait(300);
  await page.getByRole("button", { name: "Two words" }).click(); await wait(300);
  await step("The Book: oracles", { press: "Ask · Two words", explain: "The yes/no oracle on a die and its four bands, and the subject oracles.", rules: ["oracle-yesno", "oracle-subject"], fn: ["book-oracles"] });
  await go("sheet");
  await step("The investigator sheet", { explain: "Attributes and fatigue on the front of the card.", fn: ["sheet"] });
  await page.locator(".inv-flip-btn").first().click().catch(() => {}); await wait(500);
  await step("…turned over", { press: "Turn the card", explain: "Keywords and obligations on the back.", fn: ["sheet-flip"] });
  await go("clues");
  await step("The clues and the case board", { explain: "Clue sets pinned to a corkboard, the truths, the false leads, and the twelve face cards as the deduction so far.", fn: ["clues"], full: true });
  await go("tutorial");
  await step("The walkthrough the app carries", { explain: "Ten steps from creation to a closed case, each linking to its screen.", fn: ["tutorial"] });
  await go("settings");
  await step("Settings", { explain: "Game rules (career, rivals, co-op, manual dice, the guide, setting the scene) and Look (theme, text size, depth); the rest folded.", fn: ["settings"], full: true });
  await page.locator("#screen details.settings-more > summary").click(); await wait(250);
  await page.getByRole("button", { name: "Check my data" }).click(); await wait(300);
  await step("Your data", { press: "Check my data", explain: "Export and import a backup, check the stored data, check for updates, and the two clean slates — each behind a confirmation naming what is lost.", fn: ["data"], full: true });
  await page.getByRole("button", { name: "Put down this case" }).click().catch(() => {}); await wait(300);
  if (await readCard()) { await step("A clean slate, asked first", { press: "Put down this case", explain: "Irreversible things say what they lose before they do it. Cancelled here.", fn: ["clean-slate"] }); await page.keyboard.press("Escape"); await wait(); }
  await page.locator("#theme-btn").click(); await wait(400);
  await go("play");
  await step("Day theme", { press: "The theme button", explain: "Warm paper by day, wet asphalt by night; the button shows the theme you are on.", fn: ["theme"] });
  await page.locator("#theme-btn").click(); await wait(200); await page.locator("#theme-btn").click(); await wait(200);
} catch (e) {
  result.crash = String(e && e.stack || e);
  console.error("CRASH", e);
  await page.screenshot({ path: join(OUT, "crash.jpg"), type: "jpeg", quality: 70 }).catch(() => {});
}

result.errors = errors;
result.steps = steps;
result.chapters = chapters;
result.covered = Object.fromEntries(covered);
result.functions = Object.fromEntries(functions);
writeFileSync(join(OUT, "walk.json"), JSON.stringify(result, null, 1));
console.log(`\n${steps.length} steps; ${covered.size} rules covered; ${errors.length} page errors${result.crash ? "; CRASHED" : ""}`);
await browser.close(); server.close();
