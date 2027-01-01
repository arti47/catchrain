/* Caught in the Rain adapter for play-bots.
   The bots play the app through invisible data-bot tags only, and a referee written from the
   rulebook (docs/rules/, CLAUDE.md §2) re-works every result from what the screen shows.
   Modes: solo, co-op parties of 2–4 sharing one device (the game has no GM and no networked
   play — CLAUDE.md §1.1, decision 1), and solo with Manual dice (the bots roll and tap faces).
   Porting guide: node_modules/play-bots/README.md. Engine changes go to arti47/play-bots. */
const F = require("./flows");

// Seeds derive from a mode's index: new modes go at the end.
const MODES = ["solo", "p2-co", "p3-co", "p4-co", "solo-manual"];
const partySize = (m) => (/^p(\d)-co$/.test(m) ? Number(m[1]) : 1);
const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));

// The rules inventory: every rule the book defines, one entry per number, table and
// procedure (docs/rules/ cites the chapter). `checked` rules have a ctx.verify check.
const RULES = [
  // Setup and creation (Ch.1)
  { id: "creation", rule: "A new investigator has attributes 2/1/0, fatigue 0 and clock 0", cite: "Rulebook — Ch.1, Creating an investigator", status: "checked" },
  { id: "deck-composition", rule: "Clue deck: ace–10 in four suits plus both jokers (42); truth deck: the twelve face cards, three set aside", cite: "Rulebook — Ch.1, The decks", status: "checked", why: "Checked by count at the start of a standard case (42 clue cards, 9 truth cards); the cards themselves stay hidden until the solve" },
  { id: "difficulty-deck", rule: "Hard adds two red herrings; easy reveals three truth cards, trivial six", cite: "Rulebook — Ch.3, Difficulty", status: "gap", why: "Start playing is always standard; the bots do not use the mystery wizard's difficulty yet" },
  { id: "first-scene", rule: "Begin play with an investigation scene", cite: "Rulebook — Ch.1, Game setup, step 6", status: "checked" },
  { id: "problem", rule: "Location and object from the genre, treachery from the general table (61–66 name a second object)", cite: "Rulebook — Ch.1, The problem", status: "manual", why: "Rolled table words, nothing to compute" },
  // Tests (Ch.2)
  { id: "dice-d6", rule: "An attribute test rolls 2d6; every die shows 1–6", cite: "Rulebook — Ch.2, Attribute tests", status: "checked" },
  { id: "test-sum", rule: "Total = 2d6 + the attribute", cite: "Rulebook — Ch.2, Attribute tests", status: "checked" },
  { id: "test-attribute", rule: "The attribute added is the approach the player chose", cite: "Rulebook — Ch.2, Attribute tests", status: "checked" },
  { id: "test-bands", rule: "1–6 failure, 7–9 success at a cost, 10+ success", cite: "Rulebook — Ch.2, Attribute tests", status: "checked" },
  { id: "struck-attribute", rule: "A struck attribute cannot be used", cite: "Rulebook — Ch.2, Fatigue", status: "checked" },
  { id: "test-consequences", rule: "Failure and success at a cost roll a consequence; success does not", cite: "Rulebook — Ch.2, Attribute tests", status: "checked" },
  { id: "failure-keyword", rule: "A failure gains a keyword", cite: "Rulebook — Ch.2, Keywords", status: "checked" },
  { id: "bonus-clue", rule: "A 10+ on any test gains a bonus clue", cite: "Rulebook — Ch.2, Gaining clues", status: "checked", why: "Rules checks: a 10 and a 9 at discovery, dice set (rulebook.js)" },
  { id: "doubles-event", rule: "Doubles add a random event", cite: "Rulebook — Ch.2, Attribute tests", status: "checked" },
  { id: "below-danger", rule: "A total below the current danger adds a level 1 threat and halves danger (rounded up)", cite: "Rulebook — Ch.2, Danger", status: "checked", why: "Checked in investigation scenes, where the app shows the danger a roll faced" },
  // Consequences, fatigue, threats (Ch.2)
  { id: "consequence-sum", rule: "Consequences roll 1d6, + a threat's level when a threat acts", cite: "Rulebook — Ch.2, Consequences", status: "checked" },
  { id: "consequence-bands", rule: "1–3 raise a threat (none: danger), 4 discard, 5–6 one fatigue, 7–8 two, 9+ the end; co-op: danger +3, two discards", cite: "Rulebook — Ch.2, Consequences; Ch.3, Multiplayer", status: "checked" },
  { id: "consequence-end", rule: "A consequence of 9+ ends the investigation", cite: "Rulebook — Ch.2, Consequences (ruling A23)", status: "checked" },
  { id: "danger-consequence", rule: "A threat-raising consequence with no threat present raises danger by 1 (co-op 3)", cite: "Rulebook — Ch.2, Consequences; Ch.3, Multiplayer", status: "checked" },
  { id: "fatigue-track", rule: "Five boxes; filling the track strikes the highest unstruck attribute, clears it and carries the excess", cite: "Rulebook — Ch.2, Fatigue", status: "checked" },
  { id: "strike-tie", rule: "Ties for the highest attribute: the player chooses", cite: "App ruling A2 (CLAUDE.md §2.4; the book is silent)", status: "manual", why: "A choice, not a number" },
  { id: "forced-escape", rule: "A filled track mid-investigation adds a threat if none and skips to escape", cite: "Rulebook — Ch.2, Investigation", status: "gap", why: "The stage reading after a filled track is not yet compared" },
  { id: "threats-act", rule: "Each threat not acted against acts after every test (a threat brought in by the test does not)", cite: "Rulebook — Ch.2, Threats", status: "checked" },
  { id: "threat-marks", rule: "Acting against a threat: 7–9 marks it once, 10+ twice; marks equal to its level remove it", cite: "Rulebook — Ch.2, Threats", status: "checked" },
  { id: "threat-raise-least", rule: "A rising threat is the least advanced one", cite: "App ruling A12 (CLAUDE.md §2.4; the book is silent)", status: "manual", why: "An app ruling where the book is silent" },
  // Investigation (Ch.2)
  { id: "investigation-roll", rule: "The investigation roll is 1d6 + current danger", cite: "Rulebook — Ch.2, Investigation scenes", status: "checked" },
  { id: "investigation-bands", rule: "1–3 quiet (discovery, no threat), 4–5 infiltration + level 1 threat, 6+ infiltration + level 2 threat", cite: "Rulebook — Ch.2, Investigation scenes", status: "checked" },
  { id: "danger-stage", rule: "Danger +1 for each move to the next stage; ending the scene costs nothing", cite: "Rulebook — Ch.2, Investigation flowchart, p. 26 (rulings A1, A14)", status: "checked" },
  { id: "danger-halve", rule: "Halving danger rounds up", cite: "Rulebook — Ch.2, Danger", status: "checked" },
  { id: "acquisition-clue", rule: "Clearing acquisition grants a clue", cite: "Rulebook — Ch.2, Stages", status: "gap", why: "The clue dialog is answered but the set counts are not compared around it yet" },
  // Clues, jokers, truths, keywords (Ch.2)
  { id: "joker-double", rule: "A joker with no eligible set doubles danger", cite: "Rulebook — Ch.2, Jokers", status: "checked" },
  { id: "joker-false-lead", rule: "A joker turns an open clue set into a false lead and the draw continues", cite: "Rulebook — Ch.2, Jokers", status: "gap", why: "The set the bot picks is not followed onto the Clues screen yet" },
  { id: "false-lead-discard", rule: "A card matching a false lead is discarded with no replacement", cite: "Rulebook — Ch.2, Clues", status: "gap", why: "Needs the drawn card's rank against the Clues screen" },
  { id: "truth-replace", rule: "A card matching an established truth is discarded and replaced", cite: "Rulebook — Ch.2, Clues", status: "gap", why: "Needs the drawn card's rank against the Clues screen" },
  { id: "truth-reveal", rule: "A truth scene reveals truth cards equal to the set's size, or what remains", cite: "Rulebook — Ch.2, Truth scenes (ruling A7)", status: "checked" },
  { id: "keyword-actions", rule: "A keyword is struck to re-roll a test, strengthen a clue, or remove a threat", cite: "Rulebook — Ch.2, Keywords", status: "gap", why: "The bots spend keywords; what each action did is not yet compared" },
  { id: "deck-empty-ends", rule: "An empty clue deck ends the investigation", cite: "Rulebook — Ch.2, Ending", status: "gap", why: "Rarely reached in a bot session; the end card is read but not judged" },
  // Scenes, the clock, the day (Ch.2)
  { id: "rest-fatigue", rule: "A rest clears 1d6 fatigue", cite: "Rulebook — Ch.2, Rest scenes", status: "checked" },
  { id: "rest-strikes", rule: "A rest clears every attribute strike", cite: "Rulebook — Ch.2, Rest scenes", status: "checked" },
  { id: "rest-signature", rule: "A rest recharges signature keywords; ordinary keywords stay struck", cite: "Rulebook — Ch.2, Rest scenes (ruling A10)", status: "gap", why: "Keyword strike state is not read around a rest yet" },
  { id: "scene-discard", rule: "Rest and obligation scenes each discard one clue card", cite: "Rulebook — Ch.2, Rest and obligation scenes", status: "checked" },
  { id: "obligation-strike", rule: "An obligation scene strikes one obligation", cite: "Rulebook — Ch.2, Obligation scenes", status: "checked" },
  { id: "clock-mark", rule: "Every scene marks one clock segment", cite: "Rulebook — Ch.2, The clock", status: "checked" },
  { id: "day-boundary", rule: "Four segments make a day; then the clock clears and a new day begins", cite: "Rulebook — Ch.2, The clock", status: "checked" },
  { id: "day-obligations", rule: "At the day's end, mark one fatigue per obligation not struck", cite: "Rulebook — Ch.2, The clock (ruling A24)", status: "checked" },
  { id: "day-event", rule: "The new day opens with a random event resolved with an attribute test", cite: "Rulebook — Ch.2, The clock", status: "manual", why: "Oracle words; the test it leads to is judged like any other" },
  { id: "threats-clear", rule: "Threats do not survive the end of a scene", cite: "Rulebook — Ch.2 (ruling A5)", status: "gap", why: "The threat count after a scene's end is not compared yet" },
  // The solve (Ch.2) and the career (Ch.3)
  { id: "solve-score", rule: "Name the three set-aside cards; each correct guess counts", cite: "Rulebook — Ch.2, Solving the mystery", status: "checked" },
  { id: "red-herring", rule: "A guess naming a card that appears twice is a red herring, and wrong", cite: "Rulebook — Ch.3, Red herrings", status: "checked" },
  { id: "solve-answers", rule: "Each correct guess answers one question, in order", cite: "Rulebook — Ch.2, Solving the mystery", status: "manual", why: "Written answers, nothing to compute" },
  { id: "xp-award", rule: "One experience per correct guess plus the difficulty bonus (hard +3, standard +2, easy 0, trivial −1)", cite: "Rulebook — Ch.3, Career", status: "checked" },
  { id: "danger-carry", rule: "Between mysteries in a career, danger halves, rounded up", cite: "Rulebook — Ch.3, Career (ruling A16)", status: "checked" },
  { id: "xp-benefits", rule: "Six benefits at 1–6 experience; two add an obligation; a voluntary new obligation pays 2", cite: "Rulebook — Ch.3, Career", status: "gap", why: "The bots do not spend experience yet" },
  { id: "rivals", rule: "Leftover threats may become rivals; 4–6 brings one back; beating one hands a keyword", cite: "Rulebook — Ch.3, Rivals", status: "gap", why: "The rival chooser is answered but rival returns are not judged yet" },
  // Co-op (Ch.3)
  { id: "coop-shared-scenes", rule: "Investigation and truth scenes are played by everyone; other scenes one each", cite: "Rulebook — Ch.3, Multiplayer", status: "gap", why: "The round panel is played through but not judged yet" },
  { id: "coop-clock", rule: "The clock is marked once everyone has had a scene", cite: "Rulebook — Ch.3, Multiplayer (ruling A19)", status: "gap", why: "Clock checks run solo only for now" },
  { id: "coop-attach", rule: "A threat attaches to whoever caused it; acting against it re-attaches it", cite: "Rulebook — Ch.3, Multiplayer", status: "gap", why: "Attachment is shown in words on the threat card, not read yet" },
  // Oracles and the record (Ch.1, Ch.4)
  { id: "oracle-yesno", rule: "The yes/no oracle is 1d6 in four bands", cite: "Rulebook — Ch.4 (ruling A11)", status: "checked", why: "Rules checks: the die is fair over 360 asks through the pen. The four bands' edges are not checked: they need the Ch.4 page to write them from the book" },
  { id: "oracle-subject", rule: "Two words from action + descriptor, focus as the third", cite: "Rulebook — Ch.4 (ruling A25)", status: "manual", why: "Table words, nothing to compute" },
  { id: "story-roll", rule: "Every roll reaches the record", cite: "Rulebook — Ch.1, Keeping a record", status: "checked" },
];

module.exports = {
  name: "Caught in the Rain",
  appRoot: ".",
  entry: "/index.html",
  viewport: { width: 390, height: 844 },
  blockRoutes: [],
  modes: MODES,
  quickModes: ["solo", "p2-co", "solo-manual"],
  quick: { sessions: 1, beats: 160, wrap: 90 },
  full: { sessions: 3, beats: 320, wrap: 140 },
  modeLabel: (m) => ({ solo: "Solo", "p2-co": "Co-op · 2 on one device", "p3-co": "Co-op · 3 on one device", "p4-co": "Co-op · 4 on one device", "solo-manual": "Solo · manual dice" }[m] || m),
  seats: (m) => Array.from({ length: partySize(m) }, (_, i) => ({ role: "player", seat: i + 1 })),
  // Settings before the app boots (once), and the app's crypto dice drawn from the page's
  // seeded Math.random so a run replays from its seed.
  initScript: (m) => `(() => {
    try {
      if (!localStorage.getItem("bots.init")) {
        // Merged, not replaced: a check's own page script (the UI checks' theme) may have set some already.
        const had = JSON.parse(localStorage.getItem("citr:v1:settings") || "{}");
        localStorage.setItem("citr:v1:settings", JSON.stringify(Object.assign({ multiplayer: ${partySize(m) > 1}, manualDice: ${m === "solo-manual"}, career: true, rivals: true, coach: true, sceneFraming: true, depth: false }, had)));
        localStorage.setItem("bots.init", "1");
      }
    } catch (_) {}
    // The rules checks' one dice hook (rulebook.setDice): window.__pbDice holds the next die
    // faces. A resolution die (a test, a consequence, the investigation roll, a rest, the
    // yes/no) takes the next face; d66 table look-ups and the deck shuffle never do, so a
    // keyword or a prompt rolled between two dice cannot eat a face meant for a die.
    window.__pbDice = window.__pbDice || [];
    // The dice-fairness checks roll the app's own dice: pb.realDice keeps the browser's
    // crypto (the seeded stand-in restarts on every reload, which a long run of rolls needs).
    const real = crypto.getRandomValues.bind(crypto);
    let realDice = false; try { realDice = localStorage.getItem("pb.realDice") === "1"; } catch (_) {}
    const forDie = () => { if (!window.__pbDice.length) return false; const st = new Error().stack || ""; return !/\bd66\b|rollTable|shuffle/.test(st); };
    const fill = (a) => { if (realDice && !window.__pbDice.length) return real(a); for (let i = 0; i < a.length; i++) a[i] = (a.BYTES_PER_ELEMENT === 4 && forDie()) ? window.__pbDice.shift() >>> 0 : Math.floor(Math.random() * 4294967296) >>> (32 - a.BYTES_PER_ELEMENT * 8); return a; };
    try { Object.defineProperty(crypto, "getRandomValues", { value: fill, configurable: true }); } catch (_) {}
  })();`,
  screenMap: {},
  styleHints: {},
  rules: RULES,
  ux: require("./ux"),
  rulebook: require("./rulebook"),
  ui: require("./ui"),
  understand: require("./understand"),
  // Planted bugs: the referee must catch each (npx play-bots mutate). Files as the browser asks for them.
  mutants: [
    { id: "bands-shifted", rule: "test-bands", file: "data.js", find: '{ min: -99, max: 6, id: "failure"', replace: '{ min: -99, max: 7, id: "failure"' },
    { id: "attribute-doubled", rule: "test-sum", file: "src/roller.js", find: "const total = dice[0] + dice[1] + attrValue;", replace: "const total = dice[0] + dice[1] + attrValue * 2;" },
    { id: "no-failure-keyword", rule: "failure-keyword", file: "src/roller.js", find: "if (outcome.gainKeyword) await gainKeyword(events, inv);", replace: "if (false) await gainKeyword(events, inv);" },
    { id: "fatigue-one-is-two", rule: "fatigue-track", file: "data.js", find: '{ min: 5, max: 6, id: "fatigue1"', replace: '{ min: 5, max: 6, id: "fatigue2"' },
    { id: "quiet-is-loud", rule: "investigation-bands", file: "data.js", find: '{ min: 4, max: 5, startStage: "infiltration", threatLevel: 1,', replace: '{ min: 4, max: 5, startStage: "infiltration", threatLevel: 2,' },
    { id: "stage-costs-two", rule: "danger-stage", file: "src/lifecycle.js", find: "    m.danger += 1;", replace: "    m.danger += 2;" },
    { id: "rest-short", rule: "rest-fatigue", file: "src/lifecycle.js", find: "inv.fatigue = Math.max(0, inv.fatigue - die);", replace: "inv.fatigue = Math.max(0, inv.fatigue - die + 1);" },
    { id: "clock-double", rule: "clock-mark", file: "src/lifecycle.js", find: "for (const inv of c.investigators) inv.clock += 1;", replace: "for (const inv of c.investigators) inv.clock += 2;" },
    { id: "xp-extra", rule: "xp-award", file: "src/solve.js", find: "m.correct + diff.xpBonus", replace: "m.correct + diff.xpBonus + 1" },
    { id: "first-scene-open", rule: "first-scene", file: "src/play.js", find: 'if (type !== "investigation" && !(m.scenesPlayed || 0)) {', replace: "if (false) {" },
    { id: "success-marks-once", rule: "threat-marks", file: "src/roller.js", find: '(outcome.id === "success" ? 2 : 1)', replace: '(outcome.id === "success" ? 1 : 1)' },
  ],

  async setup(ctx) {
    const players = ctx.bots.filter((b) => b.role === "player");
    const first = players[0];
    await ctx.act(first, "deals the first case", async (c) => {
      await c.need(first, "next", { where: { label: "Start playing" } }, "A blank app offers");
      for (let i = 0; i < 3 && (await F.dialog(c)); i++) await F.answerDialog(c, first);
      await F.go(c, "play");
      const t = await F.table(c);
      first.mem.invid = t && t.invid;
      first.mem.heroName = t && t.who;
      if (t) {
        const attrs = [num(t.power), num(t.insight), num(t.method)].sort();
        await c.verify(first, "deck-composition", num(t.deck) === 42 && num(t.truthdeck) === 9 ? [] : [{ type: "rules", message: `A new standard case starts with ${t.deck} clue cards and ${t.truthdeck} truth cards (the book: 42 and 12 − 3 set aside)` }]);
        await c.verify(first, "creation", attrs.join() === "0,1,2" && num(t.fatigue) === 0 && num(t.clock) === 0 ? [] : [{ type: "rules", message: `A new investigator has attributes ${t.power}/${t.insight}/${t.method}, fatigue ${t.fatigue}, clock ${t.clock}` }]);
      }
    });
    for (const p of players.slice(1)) {
      await ctx.act(p, "joins the party", async (c) => {
        await F.joinParty(c, p);
        const t = await F.table(c);
        p.mem.invid = t && t.invid;
        p.mem.heroName = t && t.who;
        if (t) { const a = [num(t.power), num(t.insight), num(t.method)].sort(); await c.verify(p, "creation", a.join() === "0,1,2" && num(t.fatigue) === 0 ? [] : [{ type: "rules", message: `A new investigator has attributes ${t.power}/${t.insight}/${t.method} and fatigue ${t.fatigue}` }]); }
      });
    }
  },

  async playSession(ctx) {
    ctx.mem.wrap = false;
    ctx.mem.story = ctx.mem.story || [];
    const limit = ctx.opts.beats + (ctx.opts.wrap || 80);
    for (let k = 0; k < limit; k++) {
      if (k === ctx.opts.beats) ctx.mem.wrap = true; // time to bring the case to a close
      const t = await F.table(ctx).catch(() => null);
      const bot = F.actor(ctx, t);
      if (t && (await ctx.screen.has("beat"))) {
        // Keep the story as it was told, for the report.
        const beats = await ctx.screen.all("beat");
        ctx.mem.storyNow = beats.map((b) => ({ kind: b.kind, text: b.text }));
      }
      const done = await ctx.act(bot, "beat", (c) => F.beat(c, bot));
      if (done === "closed") { ctx.mem.story.push(...(ctx.mem.storyNow || [])); ctx.mem.storyNow = []; return; }
      if (done === "stuck") return;
    }
    await ctx.find("stall", `The case did not close within ${limit} beats`, "");
  },

  async story(ctx) {
    const lines = [...(ctx.mem.story || []), ...(ctx.mem.storyNow || [])];
    return lines.filter((l) => l.text).map((l) => ({ kind: l.kind, text: l.text }));
  },

  async invariants(ctx) {
    const out = [];
    const t = await ctx.screen.read("table").catch(() => null);
    if (t) {
      const f = num(t.fatigue), clock = num(t.clock), d = num(t.danger), deck = num(t.deck);
      if (f < 0 || f > 4) out.push({ message: `Fatigue reads ${f} (the track holds 0–4; the fifth box strikes and clears)` });
      if (clock < 0 || clock > 3) out.push({ message: `The clock reads ${clock} (four segments, 0–3 between days)` });
      if (d < 0) out.push({ message: `Danger reads ${d}` });
      if (deck < 0) out.push({ message: `The clue deck reads ${deck}` });
      for (const a of ["power", "insight", "method"]) if (num(t[a]) < 0 || num(t[a]) > 3) out.push({ message: `${a} reads ${t[a]} (0–3)` });
    }
    const wide = await ctx.page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1).catch(() => false);
    if (wide) out.push({ message: "The page scrolls sideways" });
    const stray = await ctx.page.evaluate(() => [...document.querySelectorAll("[data-bot=beat], [data-bot=event]")].map((e) => e.textContent).find((x) => /\b(undefined|NaN|null|\[object Object\])\b/.test(x)) || null).catch(() => null);
    if (stray) out.push({ message: `A line in the story prints machinery: "${stray.slice(0, 80)}"` });
    return out;
  },

  drive: {
    route: "() => location.hash.replace(/^#\\//, '').split('?')[0] || 'play'",
    goRoute: "(r) => { location.hash = '#/' + (r || 'play'); }",
    stateLines: `() => {
      const t = document.querySelector('[data-bot=table]');
      const d = [...document.querySelectorAll('[data-bot=dialog]')].pop();
      const next = document.querySelector('[data-bot=next]');
      const lines = [];
      if (t) { const r = t.dataset; lines.push('  ' + r.botWho + ' · fatigue ' + r.botFatigue + '/5 · day ' + r.botDay + ' clock ' + r.botClock + '/4 · danger ' + r.botDanger + ' · deck ' + r.botDeck + (r.botScene ? ' · scene ' + r.botScene : '')); }
      const st = document.querySelector('[data-bot=stage]'); if (st) lines.push('  stage: ' + st.dataset.botStage);
      document.querySelectorAll('[data-bot=threat]').forEach((x) => lines.push('  threat: ' + x.dataset.botName + ' L' + x.dataset.botLevel + ' marks ' + x.dataset.botMarks));
      if (d) { lines.push('  card: ' + d.dataset.botTitle); d.querySelectorAll('[data-bot=choice],[data-bot=dialog-action]').forEach((b) => lines.push('    · ' + (b.dataset.botLabel || b.textContent.trim()))); }
      else if (next) lines.push('  next: ' + next.dataset.botLabel);
      [...document.querySelectorAll('[data-bot=beat]')].slice(-4).forEach((b) => lines.push('  » ' + b.textContent.replace(/\\s+/g, ' ').trim().slice(0, 110)));
      return lines;
    }`,
    verbs: {
      story: { help: "the case so far, as the Table tells it", run: async ({ page }) => page.evaluate(() => [...document.querySelectorAll("[data-bot=beat]")].map((e) => "· " + e.textContent.replace(/\s+/g, " ").trim()).join("\n") || "(nothing told yet)") },
    },
  },
};
