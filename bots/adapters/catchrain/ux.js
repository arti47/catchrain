/* Caught in the Rain UX bots (npx play-bots ux): what a newcomer does, step by step, tapped by
   visible label — the play-bots personas play these and report where people get stuck. Every task
   starts on a fresh device (first launch, the app's own defaults: night theme, guide on). Budgets
   are for a newcomer; personas scale them. Modelled on the Dragonbane adapter's ux.js. */

// The four stages, as the big button at the foot of the Table names them (Ch.2, p.26 flowchart).
const STAGES = ["Find a way in", "Find where the clue is", "Take the clue", "Get out"];
// The Next button: the one big button the guide points at. Its visible label is the stage or
// scene it names, over a small line of what it costs.
const NEXT = { css: "#action-host .btn.primary", label: "the big Next button" };

// First launch: "Start playing" deals an investigator and a case, then into the first scene.
// Attempts 2 and 3 (the newbie's learning curve) reopen the app on the same device: the case is
// already dealt, so the deal is skipped — the app comes back on the Table, where play goes on.
async function deal(u) {
  if (u.attempt === 1 || await u.sees("Start playing")) {
    await u.tap("Start playing");
    // A quick double tap may already have answered the deal card.
    if (await u.sees("Play the first scene")) await u.tap("Play the first scene");
  }
  await backToTable(u);
  // Reopened somewhere else (a drawer, the Book): back to the Table.
  if (!(await u.eval(() => /^#\/(play)?$/.test(location.hash) || location.hash === ""))) await u.tap("Table");
}

// A stray tap can open a whole-screen sheet whose only way on is Back (noted as its own finding):
// a person reads it and goes back.
async function backToTable(u) {
  const sheet = await u.eval(() => { const d = [...document.querySelectorAll(".modal-overlay")].filter((e) => e.getClientRects().length).pop(); return !!d && !d.classList.contains("beat-live"); });
  if (sheet && await u.sees("Back")) await u.tap("Back");
}

// Open the first investigation: roll 1d6 + danger, then the scene's opening beat.
async function openScene(u) {
  await backToTable(u);
  // A later attempt may find a scene still open from the last one: finish it first.
  if (await u.sees("End the scene")) { await u.tap("End the scene"); await carryOn(u); }
  if (STAGES.includes(await stageNow(u))) return;
  // The big button names the scene the guide recommends (a rest, when the investigator is tired);
  // choosing an investigation anyway is its tile.
  if (await u.sees("Investigation scene")) await u.tap("Investigation scene", { result: true });
  else await u.tap("Investigation", { result: true });
  await u.tap("Set the scene");
}

// The approach with the most pips: a newcomer picks what their investigator is best at.
// Is the approach chooser open? (Its three buttons start with an attribute and its pips.)
const choosing = (u) => u.eval(() => {
  const card = [...document.querySelectorAll(".modal-card")].filter((e) => e.getClientRects().length).pop();
  return !!card && [...card.querySelectorAll("button")].some((b) => /^(Power|Insight|Method)\s+\d/.test(b.innerText || ""));
});
async function bestApproach(u) {
  const best = await u.eval(() => {
    const card = [...document.querySelectorAll(".modal-card")].filter((e) => e.getClientRects().length).pop();
    if (!card) return null;
    const opts = [...card.querySelectorAll("button")].filter((b) => !b.disabled)
      .map((b) => { const m = (b.innerText || "").match(/^(Power|Insight|Method)\s+(\d)/); return m ? { name: m[1], v: +m[2] } : null; })
      .filter(Boolean).sort((a, b) => b.v - a.v);
    return opts[0] ? opts[0].name : null;
  });
  await u.tap(best || "Power", { why: "Choosing how the investigator goes about it" });
}

// Whatever a roll hands you, answered the way a newcomer would: keep it, save it, carry on.
const ANSWERS = ["Keep it", "Save", "Play it", "Continue", "Done", "Let them go"];
const cardOpen = (u) => u.eval(() => [...document.querySelectorAll(".modal-card")].some((e) => e.getClientRects().length));
async function carryOn(u, max = 8) {
  for (let i = 0; i < max && await cardOpen(u); i++) {
    if (await choosing(u)) { await bestApproach(u); continue; }   // a doubles event's own test
    let hit = null;
    for (const a of ANSWERS) if (await u.sees(a)) { hit = a; break; }
    // A card with none of those (a joker asking which lead was never real): take its first choice.
    if (hit) await u.tap(hit, { why: "After a roll, a newcomer looks for a way to carry on" });
    else await u.tap({ css: ".modal-card button:not([disabled])", label: "the card's first choice" });
  }
}

// One stage: the big button, an approach, then whatever the roll hands back.
async function playStage(u) {
  await u.tap(NEXT);
  if (await choosing(u)) await bestApproach(u);
  await carryOn(u);
}

// What the big button names now (it steps aside for a moment while a card closes).
const stageNow = async (u) => { for (let i = 0; i < 8; i++) { const t = await readNext(u); if (t) return t; await u.wait(250); } return ""; };
const readNext = (u) => u.eval((names) => {
  const b = [...document.querySelectorAll("#action-host .btn.primary")].find((e) => e.getClientRects().length);
  const t = b ? (b.innerText || b.textContent || "").trim() : "";
  if (!t) return "";
  return names.find((n) => t.startsWith(n)) || (/End the scene/.test(t) ? "End the scene" : t.split("\n")[0]);
}, STAGES);

module.exports = {
  firstLaunch: true,
  tasks: [
    // A doubles event or a new clue adds a card or two to the first roll: 7–9 taps seen.
    { id: "first-roll", goal: "Open the app for the first time, start a case, make your first roll and carry on", budget: { taps: 12, seconds: 40 },
      async run(u) {
        await deal(u);
        if ((await stageNow(u)) === "Resolve the mystery") { u.note("The last attempt's case ended: nothing left to play on this device"); return; }
        await openScene(u);
        await playStage(u);
        await u.expect("[aria-label*='Show the arithmetic']", "The roll is told in the story, with its dice");
      } },
    // A whole scene is as long as its dice make it: 15–31 taps seen across personas and seeds.
    { id: "whole-scene", goal: "Play the first investigation scene to its end and get back to choosing a scene", budget: { taps: 40, seconds: 150 },
      async run(u) {
        await deal(u);
        if ((await stageNow(u)) === "Resolve the mystery") { u.note("The last attempt's case ended: nothing left to play on this device"); return; }
        await openScene(u);
        for (let i = 0; i < 12; i++) {
          const now = await stageNow(u);
          if (now === "End the scene") break;
          // The dice can end the case inside the scene (a 9+ consequence): the next step is the solve.
          if (now === "Resolve the mystery") { await u.expect("How it ended", "The case says why it ended"); return; }
          if (!STAGES.includes(now)) { u.note("The big button says: " + now); break; }
          if (await u.sees("Try it again")) { await u.tap("Try it again"); if (await choosing(u)) await bestApproach(u); await carryOn(u); continue; }
          await playStage(u);
        }
        await u.tap("End the scene");
        await carryOn(u);
        await u.expect("Rest", "The scene tiles come back: rest, obligation, truth, investigation");
      } },
    { id: "write-line", goal: "Write a line of your own into the story", budget: { taps: 7, seconds: 30 },
      async run(u) {
        await deal(u);
        await u.type("Write a line", "The rain hasn't stopped since Tuesday.");
        await u.tap("Keep");
        await u.expect("[data-bot=beat]", "The line shows in the story");
      } },
    { id: "ask-oracle", goal: "Ask the game a yes-or-no question when you don't know what happens", budget: { taps: 5, seconds: 25 },
      async run(u) {
        await deal(u);
        await u.tap("Yes / no", { result: true });
        await u.expect("Asked yes or no", "The answer lands in the story");
      } },
    { id: "what-is-danger", goal: "Find out what the danger number means", budget: { taps: 5, seconds: 25 },
      async run(u) {
        await deal(u);
        await u.tap("Danger");
        await u.expect("danger", "The rule sheet says what danger does");
        await u.tap("Got it");
      } },
    { id: "investigator", goal: "Look at your investigator's keywords and obligations", budget: { taps: 6, seconds: 25 },
      async run(u) {
        await deal(u);
        await u.tap("Open the investigator");
        // A quick double tap can land on the drawer's way back (noted as its own finding).
        if (!(await u.sees("Back: keywords")) && await u.sees("Open the investigator")) await u.tap("Open the investigator");
        await u.tap("Back: keywords and obligations");
        await u.expect("Obligation", "The back of the card shows the obligations");
      } },
    { id: "look-up", goal: "Look up a rule in the Book", budget: { taps: 6, seconds: 25 },
      async run(u) {
        await u.tap("Book");
        if (await u.sees("Rules")) await u.tap("Rules", { mayDoNothing: true });
        await u.type("Search the rules", "fatigue", { odd: false });
        await u.expect("Fatigue", "The Book opens the matching rule");
      } },
  ],
  // The rulebook's own words (docs/rules/, the book's chapters) and words a screen must not use in
  // their place. "Case" is the app's deliberate everyday word for a mystery (owner, 2026-12-19).
  terms: [
    { use: "investigator", not: ["character", "hero", "player character", "PC"] },
    { use: "attribute", not: ["stat", "stats", "ability score"] },   // "Skill" is a word on the book's own focus oracle
    { use: "fatigue", not: ["stress", "hit points", "HP", "health"] },   // "Persistent exhaustion" is a row of the book's own threat table
    { use: "danger", not: ["doom", "heat", "tension"] },
    { use: "threat", not: ["enemy", "monster", "foe", "opponent"] },
    { use: "keyword", not: ["perk", "feat", "trait point"] },
    { use: "obligation", not: ["chore"] },   // "Sense of duty" is a row of the book's own motivation table
    { use: "red herring", not: ["decoy"] },
  ],
  // Game words a newcomer won't know, and what to say instead.
  jargon: [
    { word: "danger", plain: "how bad things are getting (it makes every roll riskier)" },
    { word: "clue set", plain: "cards of one rank you've found" },
    { word: "truth", plain: "a clue you've proved" },
    { word: "false lead", plain: "a clue that turned out wrong" },
    { word: "red herring", plain: "a fake answer card" },
    { word: "threat", plain: "something in the scene working against you" },
    { word: "rival", plain: "a threat that keeps coming back" },
    { word: "keyword", plain: "an edge you can spend once" },
    { word: "signature", plain: "your investigator's own edge, back after a rest" },
    { word: "obligation", plain: "something in their life they must keep up" },
    { word: "fatigue", plain: "tiredness" },
    { word: "clock", plain: "the four parts of a day" },
    { word: "stage", plain: "a step of the scene" },
    { word: "discovery", plain: "finding where the clue is" },
    { word: "infiltration", plain: "getting in" },
    { word: "acquisition", plain: "taking the clue" },
    { word: "escape", plain: "getting out" },
    { word: "consequence", plain: "what goes wrong" },
    { word: "oracle", plain: "a random answer or idea" },
    { word: "d66", plain: "two dice read as tens and units" },
    { word: "1d6", plain: "one six-sided die" },
    { word: "2d6", plain: "two six-sided dice added up" },
    { word: "struck", plain: "used up for now" },
    { word: "joker", plain: "the card that ruins a lead" },
  ],
  // Words the screen explains: the guide, "What this screen does", rule links, the desk's own
  // "What this means" buttons, the rule sheets.
  explained: ".coach, details.explain, details.aside, .xlink, .xlinks, [aria-label*='What this means'], .acc-body, .stage-rail, .modal-card .rule-sheet",
  result: "[data-bot=test-result], .outcome-big",
  nav: "#tab-bar",
  help: "details.explain > summary, .coach-toggle, .coach-row, details.aside > summary",
  dialog: ".modal-card",
  screen: "#screen",
  // Screen name: the route (the open card's title is added by play-bots itself).
  route: "() => location.hash.replace(/^#\\//, '').split('?')[0] || 'play'",
  // Accepted with the owner (2026-12-19), each a deliberate design choice:
  accept: [
    { kind: "a11y", why: "The only a11y warning left is meta-viewport: the zoom lock is product decision 12 (CLAUDE.md §1.1); the text-size setting is the answer" },
    { kind: "jargon", why: "The rulebook's own words (truth, obligation, keyword, danger…): the game is played in them, and each is explained where it shows (the desk's What this means, the rule sheets, the Book)" },
    { kind: "choice-overload", screen: "^rules", why: "The Book's rules page is its table of contents: equal chapter rows under a search box" },
    { kind: "no-primary", screen: "^rules", why: "Reading matter, nothing to press next: the table of contents" },
    { kind: "reading-level", why: "The rule sheets and results quote the rulebook; the guide line says the next step in plain words" },
    { kind: "lost-place", why: "Only right after the persona's own reload or back: the saved game is kept and the Table names the next step" },
    { kind: "not-easier", why: "A scene is as long as its dice: doubles and new clues add cards to a repeat" },
  ],
  undo: [{ id: "undo-roll", what: "Make a roll you didn't mean to, then take it back",
    async mistake(u) {
      await deal(u);
      await openScene(u);
      await playStage(u);
    }, undo: ["Undo"] }],
  update: { sw: "service-worker.js", prompt: ".toast-action" },
  // Route names (tests/routes.mjs): the Table, the investigator drawer and the Book's rules —
  // where a newcomer's first session goes.
  screens: ["play", "sheet", "rules"],
  ends: [],
  quiz: [
    { q: "How much danger is the case in right now?", answer: "() => { const b = [...document.querySelectorAll('[aria-label^=\"Danger\"]')][0]; return b ? (b.getAttribute('aria-label').match(/\\d+/) || [''])[0] : ''; }" },
    { q: "What total do you need on 2d6 plus your attribute to succeed with no cost?", answer: "() => '10 or more'" },
    { q: "How many clue cards are left in the deck?", answer: "() => { const b = [...document.querySelectorAll('[aria-label*=\"clue cards left\"]')][0]; return b ? (b.getAttribute('aria-label').match(/\\d+/) || [''])[0] : ''; }" },
  ],
  strangerGoals: [
    "Start a case and play your first scene to its end",
    "Write something of your own into the story",
    "Find out what danger and fatigue mean",
    "Rest, then work out who did it and solve the case",
  ],
};
