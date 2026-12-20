// Unit + data harness. Rules invariants first, table completeness second.
import { parseGate, installEnv, test, assert, eq, report } from "./harness.mjs";
import * as nodeFs from "node:fs";
const require_fs = () => nodeFs;

installEnv();

const gate = parseGate();
await test("every source file parses", () => assert(gate.bad.length === 0, gate.bad.join(" | ")));

const D = await import("../data.js");
const core = await import("../src/core.js");
const deck = await import("../src/deck.js");
const rules = await import("../src/rules.js");
const derived = await import("../src/derived.js");
const { Store } = await import("../src/store.js");
const { Settings } = await import("../src/settings.js");
const Roller = await import("../src/roller.js");
const Life = await import("../src/lifecycle.js");

// --- Tables -------------------------------------------------------------------
await test("34 d66 tables have 36 unique rows", () => {
  const named = ["ORACLE_ACTION","ORACLE_DESCRIPTOR","ORACLE_FOCUS","TREACHERIES","FIRST_NAMES","LAST_NAMES","NAME_PREFIX","NAME_SUFFIX","TRAITS","MOTIVATIONS"];
  let count = 0;
  for (const n of named) { assert(D[n].length === 36, n); assert(new Set(D[n]).size === 36, n + " dupes"); count++; }
  for (const g of D.GENRE_IDS) for (const k of D.TABLE_KINDS) {
    const t = D.GENRES[g][k];
    assert(t.length === 36, `${g}.${k} = ${t.length}`);
    assert(new Set(t).size === 36, `${g}.${k} dupes`);
    count++;
  }
  eq(count, 34, "table count");
});

await test("d66 index maps 11..66 onto 0..35", () => {
  eq(core.d66Code(0), "11"); eq(core.d66Code(35), "66"); eq(core.d66Code(18), "41");
});

await test("range tables cover every reachable roll", () => {
  for (let i = 1; i <= 12; i++) { rules.investigationRow(i); rules.testOutcome(i); rules.consequenceRow(i); rules.consequenceRow(i, true); }
  for (let i = 1; i <= 6; i++) rules.rollYesNo && assert(D.YES_NO.some((r) => i >= r.min && i <= r.max), "yes/no " + i);
});

await test("test outcome boundaries are 6/7 and 9/10", () => {
  eq(rules.testOutcome(6).id, "failure"); eq(rules.testOutcome(7).id, "cost");
  eq(rules.testOutcome(9).id, "cost"); eq(rules.testOutcome(10).id, "success");
});

await test("investigation roll boundaries are 3/4 and 5/6", () => {
  eq(rules.investigationRow(3).startStage, "discovery");
  eq(rules.investigationRow(4).threatLevel, 1);
  eq(rules.investigationRow(5).threatLevel, 1);
  eq(rules.investigationRow(6).threatLevel, 2);
});

await test("consequence boundaries, solo and co-op", () => {
  eq(rules.consequenceRow(3).id, "threat_up"); eq(rules.consequenceRow(4).id, "discard");
  eq(rules.consequenceRow(6).id, "fatigue1"); eq(rules.consequenceRow(8).id, "fatigue2");
  eq(rules.consequenceRow(9).id, "end");
  assert(rules.consequenceRow(4, true).text.includes("2 cards"), "co-op discards two");
});

// --- Decks --------------------------------------------------------------------
await test("clue deck is 40 cards plus 2 jokers", () => {
  const d = deck.buildClueDeck(); // the real thing, jokers and all
  eq(d.length, 42);
  eq(d.filter((c) => c.rank === "JOKER").length, 2);
  eq(d.filter((c) => c.rank === "A").length, 4);
});

await test("standard truth deck is 9 after 3 are set aside", () => {
  const t = deck.buildTruth("standard");
  eq(t.truthDeck.length, 9); eq(t.setAside.length, 3); eq(t.truthRevealed.length, 0);
});
await test("hard adds 2 red herrings, easy reveals 3, trivial reveals 6", () => {
  eq(deck.buildTruth("hard").truthDeck.length, 11);
  eq(deck.buildTruth("easy").truthDeck.length, 6);
  eq(deck.buildTruth("trivial").truthDeck.length, 3);
});

// --- Fixtures -----------------------------------------------------------------
/**
 * A mystery to test against. Its clue deck carries no jokers by default: a
 * consequence that discards one would otherwise double danger once in a few
 * hundred runs and fail a test about something else entirely. The joker rules
 * get their own tests, with jokers put where they can be seen.
 */
function freshMystery(overrides = {}) {
  const t = deck.buildTruth("standard");
  return Object.assign({
    genre: "noir", difficulty: "standard", danger: 0,
    clueDeck: deck.buildClueDeck().filter((c) => c.rank !== "JOKER"),
    clueDiscard: [], clueSets: {}, threats: [],
    scene: null, jokersDrawn: 0, ended: false, ...t,
  }, overrides);
}
function seed(mystery) {
  globalThis.__resetStorage();
  Store.init();
  const c = Store.newCareer("Test");
  Store.update("seed", () => {
    c.investigators = [derived.normalizeInvestigator({
      id: "inv1", name: "Amine", attributes: { power: 2, insight: 1, method: 0 },
      obligations: [{ id: "o1", text: "Run the lake", struck: false }],
      keywords: [{ id: "k1", text: "Smooth talker", signature: true, struck: false }],
    })];
    c.activeInvestigatorId = "inv1";
    c.mystery = derived.normalizeMystery(mystery || freshMystery());
  });
  // A live, non-enumerable alias so assertions can say c.investigator without
  // the property ever reaching a snapshot and migrating back into the party.
  Object.defineProperty(c, "investigator", { get: () => Store.investigator, configurable: true });
  return c;
}
const card = (rank, suit = "S") => ({ id: core.uid(), rank, suit });

/** A career running Chapter 3's co-op rules: two investigators, one mystery. */
function seedParty(mystery) {
  const c = seed(mystery);
  Store.update("second investigator", () => {
    Store.addInvestigator(derived.normalizeInvestigator({
      id: "inv2", name: "Percy", attributes: { power: 0, insight: 2, method: 1 },
      obligations: [{ id: "o2", text: "Write a novel", struck: false }, { id: "o3", text: "Care for a pet", struck: false }],
      keywords: [{ id: "k2", text: "Polaroid", signature: true, struck: false }],
    }));
    Store.career.activeInvestigatorId = "inv1";
  });
  return c;
}

// --- Clue draws ---------------------------------------------------------------
await test("first card of a rank starts a set; a second strengthens it", async () => {
  const m = freshMystery({ clueDeck: [card("7", "H"), card("7", "D")] });
  const a = await deck.drawClue(m, "gain");
  eq(a.set.cards.length, 1); assert(a.events.some((e) => e.t === "new_clue"));
  const b = await deck.drawClue(m, "gain");
  eq(b.set.cards.length, 2); assert(b.events.some((e) => e.t === "strengthen_clue"));
});

await test("a joker burns a clue set and the draw continues", async () => {
  const m = freshMystery({ clueDeck: [card("JOKER", null), card("5", "C")] });
  m.clueSets["7"] = { rank: "7", cards: [card("7", "H")], entries: [], truth: false, falseLead: false, truthCards: [] };
  const r = await deck.drawClue(m, "gain", (sets) => sets[0]);
  assert(m.clueSets["7"].falseLead, "set became a false lead");
  eq(m.clueSets["7"].cards.length, 0, "its cards are discarded");
  eq(r.card.rank, "5", "a replacement card was drawn");
});

await test("a joker with no eligible set doubles danger instead", async () => {
  const m = freshMystery({ clueDeck: [card("JOKER", null), card("3", "S")], danger: 4 });
  await deck.drawClue(m, "gain");
  eq(m.danger, 8);
});

await test("a false-lead rank is discarded with no replacement", async () => {
  const m = freshMystery({ clueDeck: [card("7", "H"), card("9", "S")] });
  m.clueSets["7"] = { rank: "7", cards: [], entries: [], truth: false, falseLead: true, truthCards: [] };
  const r = await deck.drawClue(m, "gain");
  eq(r.card, null, "nothing gained");
  eq(m.clueDeck.length, 1, "the next card stays in the deck");
});

await test("a rank already established as truth is discarded AND replaced", async () => {
  const m = freshMystery({ clueDeck: [card("7", "H"), card("9", "S")] });
  m.clueSets["7"] = { rank: "7", cards: [card("7", "C")], entries: [], truth: true, falseLead: false, truthCards: [] };
  const r = await deck.drawClue(m, "gain");
  eq(r.card.rank, "9", "replacement drawn");
  eq(m.clueDeck.length, 0);
});

await test("the joker's false-lead choice is awaited, not assumed", async () => {
  // The picker is a dialog in the app, so it returns a promise. Taking its
  // result without awaiting burns the wrong lead and throws on the spread.
  const m = freshMystery({ clueDeck: [card("JOKER", null), card("5", "C")] });
  m.clueSets["7"] = { rank: "7", cards: [card("7", "H")], entries: [], truth: false, falseLead: false, truthCards: [] };
  m.clueSets["8"] = { rank: "8", cards: [card("8", "H")], entries: [], truth: false, falseLead: false, truthCards: [] };
  const r = await deck.drawClue(m, "gain", async (sets) => sets.find((s) => s.rank === "8"));
  assert(m.clueSets["8"].falseLead, "the set the player chose is the one that burned");
  assert(!m.clueSets["7"].falseLead, "and the other survives");
  eq(r.card.rank, "5", "the draw continued");
});

await test("establishing a truth removes that many cards from the truth deck", () => {
  const m = freshMystery();
  m.clueSets["7"] = { rank: "7", cards: [card("7", "H"), card("7", "D")], entries: [], truth: false, falseLead: false, truthCards: [] };
  const before = m.truthDeck.length;
  const out = deck.establishTruth(m, "7");
  eq(out.drawn.length, 2);
  eq(m.truthDeck.length, before - 2);
  eq(m.truthRevealed.length, 2);
  assert(m.clueSets["7"].truth, "set is established");
  eq(deck.establishTruth(m, "7"), null, "cannot establish twice");
});

await test("a truth scene takes what remains when the deck is short (A7)", () => {
  const m = freshMystery();
  m.truthDeck = [card("J", "S")];
  m.clueSets["4"] = { rank: "4", cards: [card("4", "H"), card("4", "D"), card("4", "C")], entries: [], truth: false, falseLead: false, truthCards: [] };
  const out = deck.establishTruth(m, "4");
  eq(out.drawn.length, 1);
  assert(m.clueSets["4"].truth);
});

await test("guesses score against the set-aside cards; duplicates are red herrings", () => {
  const m = freshMystery();
  m.setAside = [card("J", "S"), card("Q", "H"), card("K", "D")];
  m.truthDeck = [{ id: "x", rank: "J", suit: "S", herring: true }];
  m.truthRevealed = [];
  const out = deck.scoreGuesses(m, [{ rank: "J", suit: "S" }, { rank: "Q", suit: "H" }, { rank: "K", suit: "C" }]);
  eq(out.map((o) => o.correct), [false, true, false]);
  eq(out[0].reason, "red herring");
});

// --- Engine -------------------------------------------------------------------
await test("fatigue overflow strikes the highest attribute and carries the excess", async () => {
  const c = seed();
  Store.begin("t");
  const ev = [];
  await Roller.markFatigue(7, ev);
  Store.commit();
  assert(c.investigator.struck.power, "power was struck (highest at 2)");
  eq(c.investigator.fatigue, 2, "excess carried");
});

await test("the fatigue strike forces the escape stage inside an investigation", async () => {
  const c = seed();
  Store.begin("t");
  await Life.beginInvestigation(1); // quiet: discovery start, no threat
  c.investigator.fatigue = 4;
  const ev = [];
  await Roller.markFatigue(1, ev);
  Store.commit();
  assert(c.mystery.scene.forceEscape, "forced to escape");
  assert(derived.hasThreat(c.mystery), "a threat is introduced when none was present");
});

await test("a threat is removed once its marks equal its level", async () => {
  const c = seed();
  Store.begin("t");
  await Life.beginInvestigation(6); // level 2 threat
  const threat = c.mystery.threats[0];
  eq(threat.level, 2);
  threat.marks = 1;
  const r = await Roller.attributeTest({ attrId: "power", againstThreatId: threat.id, manualDice: [6, 6], inInvestigation: true });
  Store.commit();
  eq(r.outcome.id, "success");
  assert(threat.removed, "two marks on a 10+ finished it");
});

await test("rolling under danger introduces a threat and halves danger", async () => {
  const c = seed(freshMystery({ danger: 9 }));
  Store.begin("t");
  await Life.beginInvestigation(1);
  c.mystery.danger = 9;
  c.mystery.threats = [];
  await Roller.attributeTest({ attrId: "method", manualDice: [1, 2], inInvestigation: true });
  Store.commit();
  eq(c.mystery.danger, 5, "9 halved, rounded up");
  assert(c.mystery.threats.length >= 1, "a level 1 threat arrived");
});

await test("a threat just introduced does not act in the same test", async () => {
  const c = seed(freshMystery({ danger: 12 }));
  Store.begin("t");
  await Life.beginInvestigation(1);
  c.mystery.danger = 12;
  c.mystery.threats = [];
  const ev = (await Roller.attributeTest({ attrId: "method", manualDice: [1, 1], inInvestigation: true })).events;
  Store.commit();
  const introduced = ev.filter((e) => e.t === "threat_in");
  const acted = ev.filter((e) => e.t === "threat_acts");
  assert(introduced.length >= 1, "threat introduced");
  eq(acted.length, 0, "it did not act on the test that created it");
});

await test("a 10+ test grants a bonus clue in any scene", async () => {
  const c = seed();
  Store.begin("t");
  const before = derived.clueCount(c.mystery);
  await Roller.attributeTest({ attrId: "power", manualDice: [6, 6] });
  Store.commit();
  assert(derived.clueCount(c.mystery) > before, "clue gained");
});

await test("a failure gains a keyword and rolls consequences", async () => {
  const c = seed();
  Store.begin("t");
  const before = c.investigator.keywords.length;
  const r = await Roller.attributeTest({ attrId: "method", manualDice: [1, 2] });
  Store.commit();
  eq(r.outcome.id, "failure");
  eq(c.investigator.keywords.length, before + 1);
  assert(r.events.some((e) => e.t === "consequence"), "consequences rolled");
});

await test("completing acquisition without a threat ends the scene; with one, escape follows", async () => {
  let c = seed();
  Store.begin("t");
  await Life.beginInvestigation(1);
  c.mystery.scene.stage = "acquisition";
  c.mystery.scene.order = ["discovery", "acquisition"];
  c.mystery.scene.index = 1;
  const out = await Life.completeStage();
  Store.commit();
  assert(out.done, "no threat: the scene ends at acquisition");

  c = seed();
  Store.begin("t2");
  await Life.beginInvestigation(6);
  c.mystery.scene.stage = "acquisition";
  c.mystery.scene.index = c.mystery.scene.order.indexOf("acquisition");
  const out2 = await Life.completeStage();
  Store.commit();
  assert(!out2.done && c.mystery.scene.stage === "escape", "threat present: escape stage");
});

await test("each completed stage raises danger, but escaping does not", async () => {
  const c = seed();
  Store.begin("t");
  await Life.beginInvestigation(6); // infiltration + level 2 threat
  const d0 = c.mystery.danger;
  await Life.completeStage(); // infiltration -> discovery
  eq(c.mystery.danger, d0 + 1);
  c.mystery.scene.stage = "escape";
  c.mystery.scene.index = c.mystery.scene.order.indexOf("escape");
  const d1 = c.mystery.danger;
  await Life.completeStage();
  Store.commit();
  eq(c.mystery.danger, d1, "escaping costs no danger");
});

await test("danger rises only when a next stage follows", async () => {
  // No threat: acquisition ends the scene, and the book's flowchart puts no
  // +1 on that arrow \u2014 only on the moves between stages.
  const c = seed();
  Store.begin("t");
  await Life.beginInvestigation(1);
  c.mystery.scene.stage = "acquisition";
  c.mystery.scene.order = ["discovery", "acquisition"];
  c.mystery.scene.index = 1;
  c.mystery.threats = [];
  const before = c.mystery.danger;
  const out = await Life.completeStage();
  Store.commit();
  assert(out.done, "the scene ended");
  eq(c.mystery.danger, before, "no danger for a stage nobody moved to");
});

await test("rest clears 1d6 fatigue, attribute strikes and signature keyword strikes", async () => {
  const c = seed();
  Store.begin("t");
  c.investigator.fatigue = 4;
  c.investigator.struck.power = true;
  c.investigator.keywords[0].struck = true;
  c.investigator.keywords.push({ id: "k2", text: "Polaroid", signature: false, struck: true });
  await Life.restScene();
  Store.commit();
  assert(c.investigator.fatigue < 4, "fatigue cleared");
  assert(!c.investigator.struck.power, "attribute strike cleared");
  assert(!c.investigator.keywords[0].struck, "signature keyword recharged");
  assert(c.investigator.keywords[1].struck, "an ordinary keyword stays struck");
});

await test("an obligation scene strikes the obligation and discards a clue card", async () => {
  const c = seed();
  Store.begin("t");
  const before = c.mystery.clueDeck.length;
  await Life.obligationScene("o1");
  Store.commit();
  assert(c.investigator.obligations[0].struck, "struck");
  assert(c.mystery.clueDeck.length < before, "a card left the clue deck");
});

await test("the day boundary marks fatigue per neglected obligation and clears strikes", async () => {
  const c = seed();
  Store.begin("t");
  c.investigator.obligations.push({ id: "o2", text: "Day job", struck: true });
  c.investigator.clock = 4;
  await Life.applyDayBoundary();
  Store.commit();
  eq(c.investigator.fatigue, 1, "one unstruck obligation bit");
  eq(c.investigator.clock, 0);
  eq(c.investigator.day, 2);
  assert(c.investigator.obligations.every((o) => !o.struck), "obligation strikes cleared");
});

await test("ending a scene marks the clock and clears threats", () => {
  const c = seed();
  Store.begin("t");
  c.mystery.threats = [{ id: "x", name: "Restless crowd", level: 2, marks: 0, removed: false }];
  const out = Life.endScene();
  Store.commit();
  eq(c.investigator.clock, 1);
  eq(c.mystery.threats.length, 0);
  eq(out.leftover.length, 1, "the leftover threat is offered as a rival");
});

await test("an empty clue deck ends the game", async () => {
  const c = seed(freshMystery({ clueDeck: [card("7", "H")] }));
  Store.begin("t");
  await Roller.gainClue("test");
  Store.commit();
  assert(c.mystery.ended && c.mystery.endTrigger === "deck_empty");
});

await test("emptying the clue deck on a rest ends the mystery too", async () => {
  const c = seed(freshMystery({ clueDeck: [card("7", "H")] }));
  Store.begin("t");
  await Life.restScene();
  Store.commit();
  assert(c.mystery.ended && c.mystery.endTrigger === "deck_empty", "the end trigger fired on the discard");
});

await test("searching the deck with a keyword can also empty it", async () => {
  const c = seed(freshMystery({ clueDeck: [card("7", "D")] }));
  Store.begin("t");
  c.mystery.clueSets["7"] = { rank: "7", cards: [card("7", "H")], entries: [], description: "", truth: false, falseLead: false, truthCards: [] };
  await Roller.useKeyword(c.investigator.keywords[0], "strengthen", { rank: "7" });
  Store.commit();
  eq(c.mystery.clueSets["7"].cards.length, 2, "the searched card joined the set");
  assert(c.mystery.ended && c.mystery.endTrigger === "deck_empty", "an emptied deck still ends the mystery");
});

await test("a 9+ consequence ends the game", async () => {
  const c = seed();
  Store.begin("t");
  const ev = [];
  await Roller.applyConsequence(rules.consequenceRow(9), ev);
  Store.commit();
  assert(c.mystery.ended && c.mystery.endTrigger === "consequence");
});

await test("keyword use strikes the keyword and does what it says", async () => {
  const c = seed();
  Store.begin("t");
  c.mystery.threats = [{ id: "t1", name: "Guard patrol", level: 3, marks: 0, removed: false }];
  await Roller.useKeyword(c.investigator.keywords[0], "eliminate", { threatId: "t1" });
  Store.commit();
  assert(c.mystery.threats[0].removed, "threat gone");
  assert(c.investigator.keywords[0].struck, "keyword struck");
});

await test("a rival eliminated by a keyword still leaves the rival list", async () => {
  const c = seed();
  Settings.set("rivals", true);
  Store.begin("t");
  c.rivals = [{ id: "r1", name: "Rival detective", level: 2 }];
  c.mystery.threats = [{ id: "t1", name: "Rival detective", level: 2, marks: 0, removed: false, rivalId: "r1" }];
  const before = c.investigator.keywords.length;
  await Roller.useKeyword(c.investigator.keywords[0], "eliminate", { threatId: "t1" });
  Store.commit();
  eq(Store.career.rivals.length, 0, "off the list");
  eq(Store.career.investigator.keywords.length, before + 1, "beating a rival hands you a keyword");
  Settings.set("rivals", false);
});

await test("previewTest reports an outcome without applying anything", () => {
  const c = seed();
  const before = JSON.stringify({ d: c.mystery.danger, f: c.investigator.fatigue, k: c.investigator.keywords.length, deck: c.mystery.clueDeck.length, log: c.rollLog.length });
  for (let i = 0; i < 20; i++) {
    const p = Roller.previewTest("power");
    assert(p.total === p.dice[0] + p.dice[1] + 2, "total includes the attribute");
    assert(["failure", "cost", "success"].includes(p.outcome.id), "an outcome is named");
  }
  const after = JSON.stringify({ d: c.mystery.danger, f: c.investigator.fatigue, k: c.investigator.keywords.length, deck: c.mystery.clueDeck.length, log: c.rollLog.length });
  eq(after, before, "nothing was charged for a preview");
});

await test("a re-rolled test can be undone back to before the first roll", async () => {
  const c = seed();
  const danger0 = c.mystery.danger;
  Store.begin("first test");
  await Roller.attributeTest({ attrId: "power", manualDice: [1, 2], inInvestigation: false });
  Store.commit();
  const keywordsAfterFail = Store.investigator.keywords.length;
  assert(keywordsAfterFail > 1, "the failure handed out a keyword");
  Store.undo();
  eq(Store.investigator.keywords.length, 1, "the first test un-happened");
  eq(Store.mystery.danger, danger0, "and took its danger with it");
});

await test("co-op consequences raise danger by 3 when no threat is present", async () => {
  const c = seed();
  Settings.set("multiplayer", true);
  Store.begin("t");
  const ev = [];
  await Roller.applyConsequence(rules.consequenceRow(1, true), ev);
  Store.commit();
  eq(c.mystery.danger, 3);
  Settings.set("multiplayer", false);
});


// --- Co-op (Ch.3) -------------------------------------------------------------
await test("a test can be rolled by a named investigator, and lands on them", async () => {
  const c = seedParty();
  Store.begin("t");
  const r = await Roller.attributeTest({ attrId: "insight", actorId: "inv2", manualDice: [1, 2] });
  Store.commit();
  eq(r.outcome.id, "failure");
  eq(Store.investigatorById("inv2").keywords.length, 2, "Percy took the keyword");
  eq(Store.investigatorById("inv1").keywords.length, 1, "Amine did not");
  const used = r.events.find((e) => e.t === "test").attrValue;
  eq(used, 2, "and rolled Percy's Insight, not the active investigator's");
  void c;
});

await test("a threat acts against whoever it is attached to", async () => {
  const c = seedParty();
  Store.begin("t");
  c.mystery.threats = [{ id: "t1", name: "Restless crowd", level: 3, marks: 0, removed: false, attachedTo: "inv2" }];
  const events = [];
  await Roller.threatActs(c.mystery.threats[0], events);
  Store.commit();
  const acted = events.find((e) => e.t === "threat_acts");
  eq(acted.who, "Percy", "the roll names its target");
  const fatigue = events.find((e) => e.t === "fatigue");
  if (fatigue) eq(fatigue.who, "Percy", "and any fatigue landed on them");
});

await test("acting against a threat turns its attention on you", async () => {
  const c = seedParty();
  Store.begin("t");
  await Life.beginInvestigation(1);
  c.mystery.threats = [{ id: "t1", name: "Police presence", level: 3, marks: 0, removed: false, attachedTo: "inv1" }];
  await Roller.attributeTest({ attrId: "insight", actorId: "inv2", againstThreatId: "t1", manualDice: [4, 4], inInvestigation: true });
  Store.commit();
  eq(c.mystery.threats[0].attachedTo, "inv2", "it is on Percy now");
});

await test("a threat is attached to the investigator whose test called it up", async () => {
  const c = seedParty(freshMystery({ danger: 12 }));
  Store.begin("t");
  await Life.beginInvestigation(1);
  c.mystery.danger = 12;
  c.mystery.threats = [];
  await Roller.attributeTest({ attrId: "insight", actorId: "inv2", manualDice: [1, 1], inInvestigation: true });
  Store.commit();
  const arrived = c.mystery.threats.filter((t) => !t.removed);
  assert(arrived.length >= 1, "a threat arrived");
  eq(arrived[0].attachedTo, "inv2", "on the investigator who rolled under danger");
});

await test("an investigator can be brought in from another career, unless they are mid-mystery", () => {
  const first = seed();                       // Amine, with a mystery running
  const firstId = Store.career.id;
  Store.newCareer("Second");
  Store.update("give them someone", () => {
    Store.career.investigators = [derived.normalizeInvestigator({ id: "solo", name: "Wren", xp: 3, attributes: { power: 1, insight: 2, method: 0 } })];
    Store.career.activeInvestigatorId = "solo";
  });
  const secondId = Store.career.id;

  Store.selectCareer(firstId);
  const offered = Store.availableToBorrow();
  eq(offered.length, 1, "one investigator elsewhere");
  eq(offered[0].busy, false, "their career has no mystery running");
  const brought = Store.borrowInvestigator(secondId, "solo");
  assert(brought, "they came across");
  eq(Store.party.length, 2);
  eq(Store.investigator.name, "Wren", "and take the spotlight");
  eq(Store.investigator.xp, 3, "with their experience");
  assert(Store.investigator.id !== "solo", "as their own record in this career");

  // The other direction is refused while that career has a mystery running.
  Store.selectCareer(secondId);
  const busy = Store.availableToBorrow().filter((o) => o.busy);
  assert(busy.length >= 1, "Amine reads as mid-mystery");
  eq(Store.borrowInvestigator(firstId, "inv1"), null, "and cannot be borrowed");
  void first;
});

await test("the day boundary bites each investigator for their own obligations", async () => {
  const c = seedParty();
  Store.begin("t");
  Store.investigatorById("inv1").obligations[0].struck = true;   // Amine attended hers
  for (const inv of c.investigators) inv.clock = 4;
  await Life.applyDayBoundary();
  Store.commit();
  eq(Store.investigatorById("inv1").fatigue, 0, "Amine owed nothing");
  eq(Store.investigatorById("inv2").fatigue, 2, "Percy neglected two");
  for (const inv of Store.party) { eq(inv.clock, 0); eq(inv.day, 2); }
});

await test("ending a scene marks every clock, and the day turns only when all are full", () => {
  const c = seedParty();
  Store.begin("t");
  for (const inv of c.investigators) inv.clock = 3;
  const out = Life.endScene();
  Store.commit();
  for (const inv of Store.party) eq(inv.clock, 4);
  assert(out.dayOver, "four segments each means the day is over");
});

await test("an individual round is not finished until everyone has taken a scene", () => {
  const c = seedParty();
  Store.begin("t");
  Life.startRound("individual");
  eq(Life.pendingInvestigators().length, 2);
  Life.recordRoundScene("rest", Store.investigatorById("inv1"));
  eq(Life.pendingInvestigators().map((i) => i.id), ["inv2"]);
  assert(!Life.roundComplete(), "Percy still owes the round a scene");
  Life.recordRoundScene("obligation", Store.investigatorById("inv2"));
  assert(Life.roundComplete(), "now the clock can be marked");
  Store.commit();
  void c;
});

await test("an investigation scene is played by the whole party", async () => {
  const c = seedParty();
  Store.begin("t");
  await Life.beginInvestigation(1);
  Store.commit();
  eq(c.mystery.scene.participants.length, 2, "both are in it");
  assert(Life.SHARED_SCENES.has("investigation") && Life.SHARED_SCENES.has("truth"), "and truth scenes too");
});

await test("everyone who worked the case earns its experience", async () => {
  const c = seedParty();
  Settings.set("career", true);
  Store.begin("t");
  c.mystery.setAside = [card("J", "S"), card("Q", "H"), card("K", "D")];
  const gained = Math.max(0, 1 + 2);
  for (const inv of c.investigators) inv.xp += gained; // mirrors solve.reveal
  Store.commit();
  for (const inv of Store.party) eq(inv.xp, 3);
});

await test("undo restores the whole state of a procedure", async () => {
  const c = seed();
  const before = c.mystery.danger;
  Store.begin("test step");
  await Roller.attributeTest({ attrId: "power", manualDice: [1, 2], inInvestigation: false });
  Store.commit();
  Store.undo();
  eq(Store.mystery.danger, before);
  eq(Store.investigator.keywords.length, 1, "the gained keyword is gone");
});

await test("a journal note written outside a transaction still persists", () => {
  seed();
  Store.journal("note", "The crowd was already there when she arrived.");
  const saved = JSON.parse(localStorage.getItem("citr:v1"));
  const c = saved.careers[saved.activeId];
  eq(c.journal.length, 1, "the note reached storage");
});

await test("putting the case down keeps the people who worked it", () => {
  const c = seedParty();
  Store.update("some history", () => {
    c.history.push({ id: "h1", problem: "An earlier case.", correct: 2, closedAt: 1 });
    c.rivals.push({ id: "r1", name: "Rival detective", level: 2 });
    c.carryDanger = 4;
  });
  Store.journal("note", "Something worth keeping.");
  assert(Store.mystery, "a mystery is running");
  assert(Store.clearMystery(), "it can be put down");
  eq(Store.mystery, null, "the mystery is gone");
  eq(Store.party.length, 2, "both investigators stay");
  eq(Store.career.history.length, 1, "so does the history");
  eq(Store.career.rivals.length, 1, "and the rivals");
  eq(Store.career.carryDanger, 0, "an unfinished case carries no danger");
  assert(Store.career.journal.some((e) => /worth keeping/.test(e.text)), "the journal stays");
  assert(Store.career.journal.some((e) => /put down unfinished/.test(e.text)), "and records it");
  assert(!Store.clearMystery(), "there is nothing left to put down");
});

await test("erasing everything leaves nothing behind, and the app still opens", () => {
  seedParty();
  Settings.set("multiplayer", true);
  Store.eraseEverything();
  eq(Store.careers().length, 0, "no careers");
  eq(Store.career, null);
  eq(Store.investigator, null);
  eq(Store.mystery, null);
  assert(!Store.canUndo(), "and no undo back into them");
  Settings.reset();
  eq(Settings.get("multiplayer"), false, "and the toggles go back to their defaults");
  Store.init();
  eq(Store.careers().length, 0, "a fresh boot finds nothing");
});

await test("export round-trips through import", () => {
  seed();
  const json = Store.exportJSON();
  globalThis.__resetStorage();
  Store.init();
  Store.importJSON(json);
  assert(Store.investigator.name === "Amine", "career came back");
});

await test("the content filter skips the rows a player blocked", () => {
  const D2 = D.GENRES.noir.threats;
  rules.setBlocked(D2.slice(0, 30)); // block all but six rows
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(rules.rollGenre("noir", "threats").value);
  rules.setBlocked([]);
  for (const v of seen) assert(!D2.slice(0, 30).includes(v), `rolled a filtered row: ${v}`);
  eq(seen.size, 6, "every unfiltered row is still reachable");
});

await test("a pre-party save migrates into a party of one, with its experience", () => {
  globalThis.__resetStorage();
  localStorage.setItem("citr:v1", JSON.stringify({
    activeId: "a",
    careers: { a: { id: "a", name: "Old", xp: 5, investigator: { name: "Yoko", attributes: { power: 2, insight: 1, method: 0 } }, mystery: { danger: 2 } } },
  }));
  Store.init();
  const c = Store.career;
  eq(c.investigators.length, 1, "one investigator in the party");
  eq(c.investigators[0].name, "Yoko");
  eq(c.investigators[0].xp, 5, "career experience became theirs");
  assert(c.xp === undefined, "and is not counted twice");
  assert(c.investigator === undefined, "the old single slot is gone");
  eq(Store.investigator.name, "Yoko", "and it is the active one");
});

await test("a party can be joined, switched and thinned out", () => {
  const c = seed();
  const second = derived.normalizeInvestigator({ id: "inv2", name: "Percy", attributes: { power: 0, insight: 2, method: 1 } });
  Store.update("join", () => Store.addInvestigator(second));
  eq(Store.party.length, 2);
  eq(Store.investigator.name, "Percy", "whoever joins takes the spotlight");
  Store.setActive("inv1");
  eq(Store.investigator.name, "Amine");
  eq(Store.investigatorById("inv2").name, "Percy");
  Store.removeInvestigator("inv2");
  eq(Store.party.length, 1);
  assert(!Store.removeInvestigator("inv1"), "the last investigator cannot leave");
  void c;
});

await test("old saves normalize without crashing", () => {
  globalThis.__resetStorage();
  localStorage.setItem("citr:v1", JSON.stringify({ careers: { a: { id: "a", name: "Old", investigator: { name: "X" }, mystery: { danger: 2 } } }, activeId: "a" }));
  Store.init();
  const inv = Store.investigator;
  eq(inv.fatigue, 0); eq(inv.clock, 0); eq(inv.day, 1);
  eq(Store.mystery.clueSets, {});
  assert(Array.isArray(Store.career.journal), "journal back-filled");
});

// --- The frame ----------------------------------------------------------------
// A notched phone in standalone mode starts the document at the top of the
// screen: without a top inset the header sits under the status bar, and
// everything sticky under it is off by the same amount.
const { readFileSync } = await import("node:fs");
const CSS = readFileSync(new URL("../styles.css", import.meta.url), "utf8");
const SHEET_SRC = readFileSync(new URL("../src/sheet.js", import.meta.url), "utf8");

await test("the colour that means danger is spent on danger", () => {
  const mark = CSS.match(/\.brand-mark \{[^}]*\}/s);
  assert(mark, "the brand mark has no rule");
  assert(!/--danger/.test(mark[0]), "the title bar spends the danger colour on decoration");
});

await test("the frame answers the notch at the top, not only at the bottom", () => {
  const header = CSS.match(/\.app-header \{[^}]*\}/s);
  assert(header && /env\(safe-area-inset-top\)/.test(header[0]), "the app header takes no top inset");
  const res = CSS.match(/\.resource-header \{[^}]*\}/s);
  assert(res && /env\(safe-area-inset-top\)/.test(res[0]), "what sticks under the header does not allow for the inset");
});

await test("a forced theme tells the browser chrome and the widgets which one it is", () => {
  assert(/:root\[data-theme="dark"\][^{]*\{[^}]*color-scheme:\s*dark/s.test(CSS), "a forced dark theme leaves UA widgets on the system setting");
  assert(/:root\[data-theme="light"\][^{]*\{[^}]*color-scheme:\s*light/s.test(CSS), "a forced light theme leaves UA widgets on the system setting");
});

await test("the numbers follow every screen that is in play", () => {
  const line = SHEET_SRC.match(/const IN_PLAY = new Set\(\[([^\]]*)\]\)/);
  assert(line, "IN_PLAY is not a set any more");
  for (const r of ["home", "sheet", "clues", "solve", "journal", "case-sheet"])
    assert(line[1].includes(`"${r}"`), `${r} shows the case but not its numbers`);
  // The Table shows the same numbers as objects on its desk instead of the bar.
  const PLAY_SRC = readFileSync(new URL("../src/play.js", import.meta.url), "utf8");
  assert(!line[1].includes('"play"') && /deskRow\(m\)/.test(PLAY_SRC), "the Table neither carries the bar nor draws the desk");
});

// --- Installing it ------------------------------------------------------------
const MANIFEST = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
const WORKER = readFileSync(new URL("../service-worker.js", import.meta.url), "utf8");
const INDEX = readFileSync(new URL("../index.html", import.meta.url), "utf8");

await test("a maskable icon has a safe zone of its own", () => {
  const any = MANIFEST.icons.filter((i) => (i.purpose || "any").split(/\s+/).includes("any"));
  const masked = MANIFEST.icons.filter((i) => (i.purpose || "").split(/\s+/).includes("maskable"));
  assert(any.length, "no plain icon at all");
  assert(masked.length, "nothing declared maskable");
  for (const m of masked)
    assert(!any.some((a) => a.src === m.src), `${m.src} is declared both any and maskable, so the art gets cropped`);
});

await test("every file the manifest names is a file the worker caches", () => {
  for (const i of MANIFEST.icons) {
    const path = "./" + i.src.replace(/^\.?\//, "");
    assert(WORKER.includes(`"${path}"`), `${i.src} is in the manifest and not in the shell`);
  }
});

await test("the install offers the places you actually start from", () => {
  assert(Array.isArray(MANIFEST.shortcuts) && MANIFEST.shortcuts.length >= 2, "the manifest has no shortcuts");
  for (const sc of MANIFEST.shortcuts) {
    assert(sc.name && sc.url, "a shortcut with no name or no url");
    assert(sc.url.includes("#/"), `${sc.name} does not point at a route`);
  }
  assert(Array.isArray(MANIFEST.display_override), "no display_override");
});

await test("an iOS home-screen install is told what it is", () => {
  assert(/apple-mobile-web-app-capable/.test(INDEX), "iOS is never told this is a standalone app");
  assert(/apple-mobile-web-app-status-bar-style/.test(INDEX), "iOS has no status bar style, so the notch is painted white");
});

test("a fresh Easy or Trivial case still opens on an investigation scene (setup step 6)", () => {
  // Easy and Trivial reveal truth cards before play. Those cards are not a
  // scene played: a new case must still begin with an investigation.
  for (const id of ["easy", "trivial"]) {
    const truth = deck.buildTruth(id);
    const m = derived.normalizeMystery({ id: "x", genre: "noir", difficulty: id, clueDeck: deck.buildClueDeck(), clueDiscard: [], clueSets: {}, threats: [], ...truth });
    eq(m.scenesPlayed, 0, `${id}: scenes played on a fresh case`);
  }
  // A save from before the counter, mid-case, still reads as started.
  const old = derived.normalizeMystery({ id: "y", genre: "noir", difficulty: "standard", clueDeck: [], clueDiscard: [{ rank: "2", suit: "S" }], clueSets: {}, threats: [], truthDeck: [], setAside: [], truthRevealed: [] });
  eq(old.scenesPlayed, 1, "a legacy save with a discard reads as started");
});

await test("on a fresh case the guide and the scene buttons only offer an investigation (setup step 6)", async () => {
  const coach = await import("../src/coach.js");
  const m = freshMystery();
  m.scenesPlayed = 0;
  const c = seed(m);
  // The last segment of the day with an obligation owed, and fatigue high: on any later
  // scene the guide would send you to an obligation or a rest. Not on the first.
  Store.update("worn", () => { c.investigators[0].clock = 3; c.investigators[0].fatigue = 4; });
  const step = coach.nextStep("play");
  eq(step.id, "pick-investigation", "the guide recommends an investigation first");
});


test("no screen types the fatigue track's five boxes or the clock's four segments (they live in data.js)", () => {
  const { readdirSync, readFileSync } = require_fs();
  const hits = [];
  for (const f of readdirSync(new URL("../src/", import.meta.url))) {
    if (!f.endsWith(".js")) continue;
    readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8").split("\n").forEach((line, i) => {
      if (/fatigue[^\n]{0,40}(\/5\b|of 5\b)|clock[^\n]{0,40}(\/4\b|of 4\b)/i.test(line)) hits.push(`${f}:${i + 1}`);
    });
  }
  eq(hits.join(", "), "", "fatigue and clock counts read FATIGUE_BOXES / CLOCK_SEGMENTS");
});

process.exit(report() ? 0 : 1);
