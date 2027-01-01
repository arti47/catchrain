// The play screen: choosing a scene, running the investigation stages, and the
// boundaries between them. Controls are ordered by the book's sequence of play.

import { el, add } from "./core.js";
import { SCENE_TYPES, CLOCK_SEGMENTS, FATIGUE_BOXES, END_TRIGGERS, ATTRIBUTE_MAX, ATTRIBUTES } from "../data.js";
const DATA_ATTR = (id) => ATTRIBUTES.find((a) => a.id === id);
import * as R from "./rules.js";
import * as D from "./derived.js";
import { Store } from "./store.js";
import { Settings } from "./settings.js";
import * as Roller from "./roller.js";
import * as Life from "./lifecycle.js";
import { eventList } from "./prompts.js";
import { useKeywordFlow, ruleSheet, clockTrack, switchInvestigator } from "./sheet.js";
import { rankName } from "./deck.js";
import { nextStep } from "./coach.js";
import * as Story from "./story.js";
import { renderIntro } from "./screens.js";
import { go } from "./router.js";
import { botTag, liveHost, section, row, btn, pill, explain, modal, chooseModal, confirmModal, promptModal, showToast, actionBar, emptyState, dieFace, pickDice, cardFace } from "./ui.js";

import { illustration, glyph, stagePath, markBoxes, levelBars, testScale, dangerGauge, investigationScale, diceArt, clearingTrack, flatDie, outcomeStamp, oddsStrip, attrPips, fatigueMini, deckStack } from "./art.js";
const rerender = () => import("./router.js").then((m) => m.render());

/** The slot a returning rival holds, which is the die face it comes back on. */
const rivalSlot = (rivalId) => {
  const i = (Store.career.rivals || []).findIndex((r) => r.id === rivalId);
  return i < 0 ? 0 : i + 1;
};

// --- Live cards ------------------------------------------------------------------
/**
 * A card at the live end of the story that shows what just happened. While it
 * is up, the beats it shows are held back from the story above it, so nothing
 * is told twice; closing it lets them into the story, where they stay.
 */
function beatCard(at, opts) {
  Story.hold(at);
  const onClose = opts.onClose;
  modal({ ...opts, onClose: () => { Story.release(); if (onClose) onClose(); rerender(); } });
}

// --- Result presentation ------------------------------------------------------
function diceRow(dice, attrValue, total, doubles) {
  const wrap = el("div", { class: "dice" });
  for (const d of dice) add(wrap, dieFace(d, doubles ? "doubles" : ""));
  add(wrap, el("span", { class: "math", text: `${dice.join(" + ")}${attrValue ? ` + ${attrValue}` : ""} = ${total}` }));
  return wrap;
}

function showResult(title, res, extraEvents = [], onReroll, onAgain, at = null) {
  const body = el("div", {});
  const all = [...(res.events || []), ...extraEvents];
  botTag(body, "test-result", { dice: res.dice.join(","), attr: res.attrValue || 0, total: res.total, outcome: res.outcome.id,
    danger: res.dangerAtRoll === undefined ? null : res.dangerAtRoll, doubles: res.doubles ? 1 : 0, label: title });
  add(body,
    diceRow(res.dice, res.attrValue || 0, res.total, res.doubles),
    testScale(res.total, res.dangerAtRoll === undefined ? null : res.dangerAtRoll),
    // The outcome in one big word, stamped; the sentence under it, smaller.
    el("div", { class: `outcome-row ${res.outcome.id}` }, outcomeStamp(res.outcome.id),
      el("p", { class: `outcome ${res.outcome.id}` },
        el("span", { class: "outcome-big", text: res.outcome.name }), el("span", { class: "vh", text: " — " }),
        el("span", { class: "outcome-text", text: res.outcome.text }))),
    // Each consequence's strip rides under its own line in the list, so the 9
    // that ends the case is seen beside the roll that came near it.
    eventList(all));
  const actions = [{ label: "Continue" }];
  // A failed stage test is the one roll a player makes over and over, at the
  // same stage with the same approach. This is that, without walking back
  // through the actor and attribute choosers to say the same two things again.
  if (onAgain) actions.push({ label: "Try it again", kind: "ghost", onClick: () => { setTimeout(onAgain, 40); } });
  if (onReroll) actions.push({ label: "Re-roll with a keyword", kind: "ghost", onClick: () => { setTimeout(onReroll, 40); } });
  if (at === null) modal({ title, body, actions });
  else beatCard(at, { title, body, actions });
}

// --- Dice input ---------------------------------------------------------------
const manualDicePair = (label) => pickDice(label, 2);
const manualDie = (label) => pickDice(label, 1);

// --- Choosing an attribute ----------------------------------------------------
async function chooseAttribute(purpose, who) {
  const inv = who || Store.investigator;
  const usable = D.usableAttributes(inv);
  if (!usable.length) {
    // Ruling A22: with every attribute struck there is no test left to make,
    // and the book gives no way out of a scene except a successful test. The
    // rest it asks for is itself a scene, so without a door here the session
    // has nowhere to go. They leave empty-handed instead.
    const m = Store.mystery;
    const stuck = m && m.scene && !m.scene.done;
    modal({
      title: "Nothing left to try",
      body: el("div", {},
        el("p", { text: `Every one of ${inv.name}'s attributes is struck. They need to rest before testing anything else.` }),
        stuck ? el("p", { class: "small muted", text: "There is no test left to make here, so the only thing left is to get out. The scene ends where it stands: no clue, no stage cleared — then rest." }) : null),
      actions: stuck
        ? [{ label: "Leave the scene", onClick: () => { setTimeout(leaveSceneSpent, 40); } }, { label: "Back", kind: "ghost" }]
        : [{ label: "Back" }],
    });
    return null;
  }
  const struck = D.unstruck(inv).length < 3
    ? "A struck attribute is missing from this list: your investigator must find another approach."
    : null;
  return await chooseModal({
    title: purpose,
    message: struck || "Which approach fits what your investigator is doing?",
    // Each approach drawn as its pips and the odds it gives against this danger.
    options: usable.map((a) => ({ value: a.id, label: `${a.name} ${a.value}`, note: a.text,
      art: el("span", { class: "approach-art" }, attrPips(a.value, ATTRIBUTE_MAX), oddsStrip(a.value, (Store.mystery && Store.mystery.danger) || 0)) })),
  });
}

/** The way out of a scene nobody can test their way out of (ruling A22). */
async function leaveSceneSpent() {
  const m = Store.mystery;
  if (!m || !m.scene || m.scene.done) return;
  const type = R.sceneType(m.scene.type).name.toLowerCase();
  Store.update("leave the scene spent", () => { m.scene.done = true; });
  Store.journal("scene", `${Store.investigator.name} is spent \u2014 every attribute struck \u2014 and leaves the ${type} scene empty-handed.`);
  showToast("You are out. Rest before the next one.");
  await rerender();
}

// --- Running a test -----------------------------------------------------------
async function runTest({ label, purpose, againstThreatId, stageTest }) {
  const actor = await chooseActor(label);
  if (!actor) return;
  const attrId = await chooseAttribute(purpose || label, actor);
  if (!attrId) return;
  let manual = null;
  if (Settings.get("manualDice")) {
    manual = await manualDicePair(`${label}${Store.party.length > 1 ? ` \u2014 ${actor.name}` : ""}`);
    if (!manual) return;
  }
  await applyTest({ attrId, label, manual, againstThreatId, stageTest, undoLabel: label, actorId: actor.id });
}

/**
 * Who makes this test. In co-op the spotlight is meant to move around, so the
 * chooser says who has and has not acted in this scene (Ch.3, Sharing the narration).
 */
async function chooseActor(label) {
  const party = Store.party;
  if (party.length < 2) return Store.investigator;
  const scene = Store.mystery.scene;
  const rolls = (scene && scene.rolls) || {};
  const id = await chooseModal({
    title: "Who acts?",
    message: "Everyone should get their hands on the scene at least once.",
    options: party.map((i) => ({
      value: i.id,
      label: i.name,
      note: `${rolls[i.id] ? `${rolls[i.id]} test(s) this scene` : "has not acted yet"} \u00b7 ${D.usableAttributes(i).map((a) => `${a.name[0]}${a.value}`).join(" ")}`,
    })),
  });
  if (!id) return null;
  Store.setActive(id);
  return Store.investigatorById(id);
}

/** Rolls (or replays) one test, applies it, and offers the re-roll keyword. */
async function applyTest({ attrId, label, manual, againstThreatId, stageTest, undoLabel, actorId }) {
  const m = Store.mystery;
  const actor = (actorId && Store.investigatorById(actorId)) || Store.investigator;
  const at = Story.mark();
  Store.begin(undoLabel);
  if (m.scene) {
    m.scene.rolls = m.scene.rolls || {};
    m.scene.rolls[actor.id] = (m.scene.rolls[actor.id] || 0) + 1;
  }
  const res = await Roller.attributeTest({
    attrId, label, manualDice: manual, againstThreatId, actorId: actor.id,
    inInvestigation: !!(m.scene && m.scene.type === "investigation" && !m.scene.done),
  });
  const extra = [];
  if (stageTest && res.outcome.id !== "failure" && !m.ended) {
    const out = await Life.completeStage();
    extra.push(...out.events);
  }
  const attr = DATA_ATTR(attrId);
  const told = Store.journal("test", `${actor.name} \u2014 ${label}: ${res.dice.join("+")}${res.attrValue ? `+${res.attrValue}` : ""} = ${res.total} (${res.outcome.name}).`, {
    outcome: res.outcome.id,
    prose: Story.testProse(actor.name, label, res.outcome.id, `${Date.now()}${label}`),
    chip: { dice: res.dice, attrName: attr ? attr.name : null, attrValue: res.attrValue || 0, plus: 0, total: res.total, what: label },
    prompt: Story.promptWords(), major: true,
  });
  Story.tell([...(res.events || []), ...extra], actor);
  Store.commit();
  const spare = spendableOnReroll(actor);
  const onReroll = spare.length && !Store.mystery.ended
    ? () => rerollFlow({ attrId, label, againstThreatId, stageTest, actorId: actor.id, first: { dice: res.dice, total: res.total, outcome: res.outcome, attrValue: res.attrValue } })
    : null;
  // Only after a failure: the stage did not move, so the same test is still the
  // one in front of you. After a success the label would name a stage you have
  // already left, which is a different roll wearing the same words.
  const m2 = Store.mystery;
  const onAgain = stageTest && res.outcome.id === "failure" && !m2.ended && m2.scene && !m2.scene.done
    ? () => applyTest({ attrId, label, againstThreatId, stageTest, undoLabel: label, actorId: actor.id })
    : null;
  showResult(Store.party.length > 1 ? `${actor.name} \u2014 ${label}` : label, res, extra, onReroll, onAgain, told ? at : null);
  await rerender();
}

/**
 * What can pay for a re-roll: only the keywords the actor already held when the
 * test was made. A failure hands one over, and the re-roll undoes the test,
 * which takes it straight back — so it was never in hand to spend, and offering
 * it threw and swallowed the whole test.
 */
function spendableOnReroll(actor) {
  const inHand = D.usableKeywords(actor);
  const before = Store.peekUndo();
  const career = before && before.activeId ? before.careers[before.activeId] : null;
  const was = career && (career.investigators || []).find((i) => i.id === actor.id);
  if (!was) return inHand;
  const had = new Set((was.keywords || []).filter((k) => !k.struck).map((k) => k.id));
  return inHand.filter((k) => had.has(k.id));
}

/**
 * The re-roll keyword: the test un-happens, the keyword is struck, the dice are
 * thrown again, and whichever of the two outcomes the player keeps is applied.
 */
async function rerollFlow({ attrId, label, againstThreatId, stageTest, first, actorId }) {
  const actor = (actorId && Store.investigatorById(actorId)) || Store.investigator;
  const spare = spendableOnReroll(actor);
  if (!spare.length) { showToast("No keyword left to spend."); return; }
  const id = await chooseModal({
    title: `Spend which of ${actor.name}'s keywords?`,
    message: "Striking it buys one re-roll of this test. You will see both outcomes and keep either.",
    options: spare.map((k) => ({ value: k.id, label: k.text, note: k.signature ? "Signature — comes back when you rest" : "One use" })),
  });
  if (!id) return;

  Store.undo();
  const keyword = (Store.investigatorById(actor.id) || Store.investigator).keywords.find((k) => k.id === id);
  if (!keyword) { showToast("That keyword is no longer in hand."); await rerender(); return; }
  let manual = null;
  if (Settings.get("manualDice")) {
    manual = await manualDicePair(`${label} (re-roll)`);
    if (!manual) { await rerender(); return; }
  }
  const second = Roller.previewTest(attrId, manual, actor);
  const keep = await chooseModal({
    title: "Which outcome stands?",
    allowCancel: false,
    options: [
      { value: "second", art: diceArt(second.dice), label: `New: ${second.dice.join(" + ")}${second.attrValue ? ` + ${second.attrValue}` : ""} = ${second.total}`, note: second.outcome.name },
      { value: "first", art: diceArt(first.dice), label: `First: ${first.dice.join(" + ")}${first.attrValue ? ` + ${first.attrValue}` : ""} = ${first.total}`, note: first.outcome.name },
    ],
  });
  const dice = keep === "first" ? first.dice : second.dice;
  Store.begin("spend a keyword on a re-roll");
  await Roller.useKeyword(keyword, "reroll");
  Store.journal("keyword", `Spent "${keyword.text}" to re-roll ${label}; kept the ${keep === "first" ? "first" : "new"} outcome.`);
  Store.commit();
  await applyTest({ attrId, label, manual: dice, againstThreatId, stageTest, undoLabel: `${label} (re-rolled)`, actorId: actor.id });
}

// --- Scene starters -----------------------------------------------------------
/** One scene each per segment of the clock (Ch.3, Game turns). */
function canTakeScene(who) {
  const m = Store.mystery;
  if (Store.party.length < 2 || !m.round) return true;
  if (!m.round.scenes[who.id]) return true;
  showToast(`${who.name} has already had a scene this round.`);
  return false;
}

async function startInvestigation() {
  let die = null;
  if (Settings.get("manualDice")) { die = await manualDie("Investigation roll"); if (!die) return; }
  // A threat that nobody called up is attached by the players (Ch.3, Threats).
  let threatOn = Store.investigator;
  if (Store.party.length > 1) {
    const id = await chooseModal({
      title: "If something is waiting for you",
      message: "An investigation roll can put a threat in your way before anyone has acted. Whose way is it in?",
      options: Store.party.map((i) => ({ value: i.id, label: i.name, note: `Fatigue ${i.fatigue}/${FATIGUE_BOXES}` })),
    });
    if (!id) return;
    threatOn = Store.investigatorById(id);
  }
  const at = Story.mark();
  Store.begin("start investigation");
  Life.startRound("shared");
  const out = await Life.beginInvestigation(die, { threatOn });
  Store.journal("scene", `Investigation scene: rolled ${out.die} + ${out.danger} danger = ${out.total}.`, { start: "investigation" });
  Story.tell(out.events, threatOn);
  Store.commit();
  beatCard(at, {
    title: "Investigation", art: glyph("investigation", 64),
    body: el("div", {},
      el("div", { class: "dice" }, dieFace(out.die),
        el("span", { class: "math", text: `1d6 ${out.die} + danger ${out.danger} = ${out.total}` })),
      investigationScale(out.total),
      // The roll's sentence is the first line of the list below; said once, not twice.
      eventList(out.events)),
    actions: [{ label: "Set the scene" }],
  });
  await rerender();
}

/** A scene the rules do not allow right now says why instead of starting. */
function refused(type) {
  const barred = sceneBlocked(type);
  if (barred) showToast(barred.why);
  return !!barred;
}

async function startRest() {
  if (refused("rest")) return;
  const who = Store.investigator;
  if (!canTakeScene(who)) return;
  const at = Story.mark();
  Store.begin("rest scene");
  Life.startScene("rest", who);
  const events = await Life.restScene(null, who);
  Store.mystery.scene.done = true;
  Life.recordRoundScene("rest", who);
  Store.journal("scene", `${who.name} rests.`, { start: "rest" });
  Story.tell(events, who);
  Store.commit();
  beatCard(at, {
    title: "Rest", art: glyph("rest", 64),
    body: el("div", {}, restFigure(events), eventList(events)),
    actions: [{ label: "Done" }],
  });
  await afterIndividualScene();
}

/** The rest's die and the boxes it empties, right to left. */
function restFigure(events) {
  const r = events.find((e) => e.t === "rest");
  if (!r) return null;
  return el("div", { class: "rest-figure" }, dieFace(r.die), clearingTrack(r.fatigue, r.cleared));
}

async function startObligation() {
  if (refused("obligation")) return;
  const inv = Store.investigator;
  if (!canTakeScene(inv)) return;
  const open = D.openObligations(inv);
  if (!open.length) { showToast(`${inv.name} has attended every obligation today.`); return; }
  const id = await chooseModal({ title: "Which obligation?", options: open.map((o) => ({ value: o.id, label: o.text })) });
  if (!id) return;
  const at = Story.mark();
  Store.begin("obligation scene");
  Life.startScene("obligation", inv);
  const out = await Life.obligationScene(id, inv);
  Store.mystery.scene.done = true;
  Life.recordRoundScene("obligation", inv);
  Store.journal("scene", `${inv.name} attends: ${out.obligation.text}.`, { start: "obligation" });
  Story.tell(out.events, inv);
  Store.commit();
  beatCard(at, {
    title: "Obligation", art: glyph("obligation", 64),
    body: el("div", {},
      el("p", { class: "mono", text: out.words.join("  ·  ") }),
      eventList(out.events)),
    actions: [{ label: "Done" }],
  });
  await afterIndividualScene();
}

/**
 * In co-op, one segment of the clock covers a scene for everybody. When an
 * individual scene ends, the spotlight moves to whoever still owes one.
 */
async function afterIndividualScene() {
  const waiting = Life.pendingInvestigators();
  if (waiting.length) {
    const next = waiting[0];
    Store.setActive(next.id);
    showToast(`${next.name} takes a scene next.`);
  }
  await rerender();
}

/** Also reachable from the Clues tab, where a player is looking at the sets. */
export async function startTruth() {
  if (refused("truth")) return;
  const m = Store.mystery;
  const open = D.openSets(m).filter((s) => s.cards.length > 0);
  if (!open.length) { showToast("You need a clue set that is not a false lead."); return; }
  if (!m.truthDeck.length) { showToast("The truth deck is empty — every card is already known."); return; }
  const rank = await chooseModal({
    title: "Establish a truth",
    message: "Turn a clue set sideways and reveal that many truth cards. The set can never become a false lead afterwards.",
    options: open.map((s) => ({ value: s.rank, label: `The ${rankName(s.rank)} — ${s.cards.length} card(s)`, note: s.description || "no description yet" })),
  });
  if (!rank) return;
  Store.begin("truth scene");
  Life.startRound("shared");
  Life.startScene("truth");
  Store.mystery.scene.participants = Store.party.map((i) => i.id); // everyone works it out together
  const deckBefore = Store.mystery.truthDeck.length;
  const out = Life.truthScene(rank);
  Store.mystery.scene.done = true;
  const turned = el("div", { class: "reveal-row", "data-bot": "truth-reveal", "data-bot-count": String(out.drawn.length), "data-bot-setsize": String(out.set.cards.length), "data-bot-deckbefore": String(deckBefore) });
  out.drawn.forEach((card, i) => {
    const face = cardFace(card, { flip: true });
    face.style.setProperty("--turn", `${i * 220}ms`);
    add(turned, face);
  });
  const text = await promptModal({
    title: "What connection does your investigator make?",
    figure: out.drawn.length ? turned : null,
    message: `Revealed: ${out.drawn.map((c) => `${c.rank}${c.suit}`).join(", ") || "nothing left to reveal"}. Add it to the clue description.`,
    multiline: true,
  });
  if (text) { out.set.entries.push(text); out.set.description = out.set.entries.join(" — "); }
  Store.journal("scene", `Truth scene: established the ${rankName(rank)}, removing ${out.drawn.length} truth card(s).`, { start: "truth" });
  if (text) Store.journal("note", text);
  Store.commit();
  await rerender();
}

// --- Boundaries ---------------------------------------------------------------
async function endSceneFlow() {
  const inv = Store.investigator, m = Store.mystery;
  // In co-op the clock is only marked once everybody has had a scene (Ch.3).
  const waiting = Life.pendingInvestigators();
  if (waiting.length && Store.party.length > 1) {
    modal({
      title: "Not everyone has had a scene",
      body: el("p", { text: `The clock is marked once per round, for all of you. Still to take a scene: ${waiting.map((i) => i.name).join(", ")}.` }),
      actions: [
        { label: `Switch to ${waiting[0].name}`, onClick: () => { Store.setActive(waiting[0].id); rerender(); } },
        { label: "Back", kind: "ghost" },
      ],
    });
    return;
  }
  const at = Story.mark();
  Store.begin("end scene");
  const out = Life.endScene();
  Store.journal("scene", out.dayOver ? "Scene ended; the day turned over." : "Scene ended.");
  Story.tell(out.events);
  Store.commit();

  if (Settings.get("rivals") && out.leftover.length) {
    const pick = await chooseModal({
      title: "A threat follows you out",
      message: "A threat left standing can come back as a rival in a later scene.",
      options: [...out.leftover.map((t) => ({ value: t, label: t.name, note: `Level ${t.level} → rival at level ${Math.max(2, t.level)}` })), { value: null, label: "Let them go", note: "Add no rival." }],
    });
    if (pick) {
      Store.begin("add rival");
      const res = Life.addRival(pick);
      if (res && res.full) {
        // The book lets a full list be replaced by a rival of matching level.
        const matching = Store.career.rivals.map((r, i) => ({ r, i })).filter(({ r }) => r.level === res.rival.level);
        const pool = matching.length ? matching : Store.career.rivals.map((r, i) => ({ r, i }));
        const slot = await chooseModal({
          title: "Your rival list is full",
          message: matching.length
            ? "Replace a rival of the same threat level, or let this one go."
            : "No rival shares this one's level, so by the book it cannot be added. Drop one anyway, or let it go.",
          options: [...pool.map(({ r, i }) => ({ value: i, label: `${i + 1}. ${r.name}`, note: `Level ${r.level}` })),
                    { value: null, label: "Let this one go", note: "The list stays as it is." }],
        });
        if (slot !== null && slot !== undefined) Life.replaceRival(slot, res.rival);
      }
      Store.commit();
    }
  }

  const events = [...out.events];
  if (out.dayOver) {
    const pending = Life.dayBoundary();
    events.push(...pending.events);
    Store.begin("day boundary");
    const applied = await Life.applyDayBoundary();
    events.push(...applied.events);
    Story.tell([...pending.events, ...applied.events]);
    Store.commit();
    Store.journal("oracle", `The new day opens: ${applied.words.join(" · ")}`);
    beatCard(at, {
      title: `Day ${Store.investigator.day - 1} is over`,
      tone: "dawn", art: glyph("dawn", 72),
      body: el("div", {},
        el("p", { class: "muted", text: "The clock filled. Neglected obligations cost fatigue, strikes clear, and a random event opens the new day — resolve it with a test." }),
        eventList(events),
        el("p", { class: "mono", text: applied.words.join("  ·  ") })),
      actions: [
        { label: "Resolve it with a test", onClick: () => { setTimeout(() => runTest({ label: "Random event", purpose: "How does your investigator deal with the event?" }), 60); } },
        { label: "Later", kind: "ghost" },
      ],
    });
  } else {
    beatCard(at, { title: "Scene over", body: el("div", {}, eventList(events), el("p", { class: "small muted", text: "Choose the next scene, or resolve the mystery now." })), actions: [{ label: "Continue" }] });
  }
  await rerender();
}

// --- Screen -------------------------------------------------------------------
/** How much of this case the page has already told, so only what is new arrives. */
let told = { caseId: null, count: 0 };

export function renderPlay(host) {
  const c = Store.career;
  // A blank app opens here, on the three panels that deal you in.
  if (!c || !Store.investigator.name) return renderIntro(host);
  const m = c.mystery;
  if (!m) {
    add(host, el("h1", { text: "Play" }), explain("Each scene is a choice: investigate for clues, establish a truth, rest, or attend an obligation. Four scenes make a day. You need a mystery to start."));
    add(host, emptyState("No mystery in progress.", "Set up a mystery", () => go("mystery"), illustration("mystery")));
    return {};
  }

  const scene = m.scene;
  const inScene = scene && !scene.done && !m.ended;
  add(host, el("h1", {}, inScene ? glyph(scene.type, 24, "heading-glyph") : null,
    m.ended ? "It ends here" : inScene ? R.sceneType(scene.type).name : "Next scene"),
    explain(m.ended
      ? "The mystery is over: either you chose to stop, the clue deck ran dry, or a consequence forced your investigator out. All that is left is to name the truth."
      : "This is the case as a story. Every roll and what came of it is written here as it happens; write your own line under any beat, or ask the oracle at the foot. The scene is played at the bottom."));

  // The desk rides at the top, slim; the case opens the story.
  add(host, deskRow(m), caseStrip(m));

  // The story so far, with what a live card is still showing held back.
  const entries = Story.caseEntries(c, m);
  const seen = told.caseId === m.id ? told.count : entries.length;
  const grew = told.caseId === m.id && entries.length !== told.count;
  told = { caseId: m.id, count: Story.held() === null ? entries.length : Math.min(entries.length, Story.held()) };
  add(host, Story.storyColumn(entries, { hideFrom: Story.held(), seen, skipPremise: true, recent: true }));
  const follow = grew || document.querySelector("#live > *") ? "grew" : true;

  const now = el("div", { class: "now" });
  add(host, now);
  const out = renderNow(now, m, scene, inScene) || {};
  add(host, Story.pen(), liveHost());
  return { ...out, follow };
}

/** The foot of the story: what you can do next, where you do it. */
function renderNow(host, m, scene, inScene) {
  if (m.ended) {
    add(host, section("How it ended", el("p", { class: "premise", text: R.problemText(m) }),
      row("Trigger", (END_TRIGGERS.find((t) => t.id === m.endTrigger) || END_TRIGGERS[0]).text)));
    return { action: actionBar("Resolve the mystery", () => go("solve"), "Name the three truth cards") };
  }
  // A scene opens on the book's two questions, until they are answered.
  if (inScene && scene.type === "investigation") return renderInvestigation(host, m, scene);
  if (scene) add(host, Story.framingBeat(scene, Store.investigator.name));

  const party = Store.party;
  const waiting = Life.pendingInvestigators();
  const individualRound = m.round && m.round.mode === "individual";

  if (party.length > 1) add(host, roundPanel(m, waiting));

  if (scene && scene.done && (!waiting.length || party.length === 1)) {
    add(host, section("This scene is finished",
      el("p", { class: "muted small", text: "Mark the clock, then choose again — or resolve the mystery now." }),
      el("div", { class: "btn-row" }, botTag(btn("Resolve the mystery instead", () => confirmEnd(), "danger"), "resolve"))));
    return { action: actionBar("End the scene", endSceneFlow, party.length > 1 ? "Everyone marks the clock" : `Clock ${Store.investigator.clock}/${CLOCK_SEGMENTS}`) };
  }

  const mine = m.round && m.round.scenes[Store.investigator.id];
  if (mine && waiting.length && party.length > 1) {
    const next = waiting[0];
    add(host, section("Your scene is done",
      el("p", { text: `${Store.investigator.name} has had a scene this round. ${next.name} still owes one, and the clock only moves when everybody has had theirs.` })));
    return { action: actionBar(`Play as ${next.name}`, () => { Store.setActive(next.id); rerender(); }, `${waiting.length} still to go`) };
  }

  // Scene picker, in the book's own order. A scene the rules do not allow right
  // now says why before you tap it, and tapping still explains the rule.
  // Four tiles, two to a row; the one the guide recommends says why, the rest
  // keep their words for when they are refused.
  const advised = { "pick-rest": "rest", "pick-obligation": "obligation", "pick-truth": "truth", "pick-truth-pressure": "truth" }[nextStep("play").id] || "investigation";
  const list = el("div", { class: "choice-list tiles" });
  for (const t of SCENE_TYPES) {
    const handler = { investigation: startInvestigation, truth: startTruth, rest: startRest, obligation: startObligation }[t.id];
    const shared = Life.SHARED_SCENES.has(t.id);
    const barred = individualRound && shared && party.length > 1
      ? { why: "Not this round: the party is taking separate scenes.",
          rule: "An investigation or truth scene is played by everybody. Once the round is one of separate scenes, the investigators still owing one take a scene of their own (Ch.3, Game turns)." }
      : sceneBlocked(t.id, m);
    const note = party.length > 1
      ? `${shared ? "The whole party plays this one." : "Each investigator takes their own."} ${t.text}`
      : t.text;
    add(list, el("button", {
      class: `choice with-glyph ${t.id === advised && !barred ? "recommended" : ""}`.trim(), type: "button",
      "data-bot": "scene-pick", "data-bot-type": t.id, "data-bot-barred": barred ? "1" : null, "data-bot-advised": t.id === advised && !barred ? "1" : null,
      onclick: barred
        ? () => {
          // Say why, and offer the scene that is open rather than only a way back.
          const open = t.id !== "investigation" && !sceneBlocked("investigation", m) && !(individualRound && party.length > 1);
          modal({ title: t.name, overlay: true, body: el("div", {}, el("p", { text: barred.why }), el("p", { class: "small muted", text: barred.rule })),
            actions: open ? [{ label: "Play an investigation scene", onClick: () => startInvestigation() }, { label: "Back", kind: "ghost" }] : [{ label: "Back" }] });
        }
        : handler,
      "aria-disabled": barred ? "true" : null,
    }, glyph(t.id, 26, "choice-glyph"),
       el("span", { class: "choice-text" },
         el("span", { class: "choice-label", text: t.name }),
         el("span", { class: "choice-note", text: barred ? barred.why : note }))));
  }
  add(host, section(party.length > 1 ? `What next — ${Store.investigator.name}?` : "What next?", list));
  add(host, section("Or stop here",
    el("p", { class: "small muted", text: "You may resolve the mystery at the end of any scene. The fewer truth cards you have revealed, the wilder the guess." }),
    botTag(btn("Resolve the mystery", () => confirmEnd(), "danger"), "resolve")));
  if (individualRound && party.length > 1) {
    return { action: actionBar("Rest scene", startRest, `${Store.investigator.name} takes a scene`) };
  }
  // One recommendation, not two: the bar offers the scene the guide names.
  if (advised === "truth") return { action: actionBar("Truth scene", startTruth, "Turn a clue set over") };
  if (advised === "rest") return { action: actionBar("Rest scene", startRest, "Clear a die's worth of fatigue and every strike") };
  if (advised === "obligation") return { action: actionBar("Obligation scene", startObligation, "Attend it before the day turns") };
  return { action: actionBar("Investigation scene", startInvestigation, `Roll a die + ${m.danger} danger`) };
}

/** The case on its strip: the genre's mark, the number, the sentence. Opens the sheet. */
function caseStrip(m) {
  const caseNo = ((Store.career && Store.career.history) || []).length + 1;
  return el("a", { class: "case-strip", href: "#/case-sheet", "aria-label": `Case ${caseNo}: ${R.problemText(m)}. Open the mystery sheet` },
    el("span", { class: "genre-art" }, glyph(m.genre, 30)),
    el("span", { class: "case-strip-text" },
      el("span", { class: "case-no", text: `Case \u2116 ${caseNo}` }),
      el("span", { class: "premise", text: R.problemText(m) })));
}

/** The desk: who you are, what you hold, what time it is, how hot it is. */
function deskRow(m) {
  const inv = Store.investigator;
  const label = (t) => el("span", { class: "desk-label", text: t });
  // With a party, who is playing (and the switch) leads the desk.
  const who = Store.party.length > 1
    ? el("button", { class: "desk-who", type: "button", onclick: () => switchInvestigator() },
        glyph("chairs", 16), el("span", { text: `Playing as ${inv.name}` }), el("span", { class: "desk-who-switch", text: "Switch" }))
    : null;
  const desk = el("div", { class: "desk", role: "group", "aria-label": "On the table" },
    el("a", { class: "desk-item", href: "#/sheet", "aria-label": `${inv.name}, fatigue ${inv.fatigue} of ${FATIGUE_BOXES}. Open the investigator` },
      el("span", { class: "desk-art inv-mini" }, el("b", { text: (inv.name || "?").trim()[0] }), fatigueMini(inv.fatigue)),
      label((inv.name || "").split(" ")[0])),
    el("a", { class: "desk-item", href: "#/clues", "aria-label": `${m.clueDeck.length} clue cards left, ${D.clueSetList(m).length} clue sets. Open the clues` },
      el("span", { class: "desk-art" }, deckStack(m.clueDeck.length, "Clue deck")),
      label(`${m.clueDeck.length} left`)),
    el("button", { class: "desk-item", type: "button", "aria-label": `Day ${inv.day}, clock ${inv.clock} of ${CLOCK_SEGMENTS}. What this means`, onclick: () => ruleSheet("clock") },
      el("span", { class: "desk-art" }, clockTrack(inv, 34)),
      label(`Day ${inv.day}`)),
    el("button", { class: "desk-item", type: "button", "aria-label": `Danger ${m.danger}. What this means`, onclick: () => ruleSheet("danger") },
      el("span", { class: "desk-art danger-art" }, el("b", { text: String(m.danger) }), dangerGauge(m.danger)),
      label("Danger")));
  // What the desk shows, as readings for the play bots.
  botTag(desk, "table", {
    who: inv.name, invid: inv.id, party: Store.party.length, fatigue: inv.fatigue, clock: inv.clock, day: inv.day,
    danger: m.danger, deck: m.clueDeck.length, truthdeck: m.truthDeck.length, sets: D.clueSetList(m).length,
    power: D.attrValue(inv, "power"), insight: D.attrValue(inv, "insight"), method: D.attrValue(inv, "method"),
    struck: Object.keys(inv.struck || {}).filter((k) => inv.struck[k]).join(","),
    obligations: D.openObligations(inv).length, keywords: D.usableKeywords(inv).length,
    threats: D.activeThreats(m).length, scene: m.scene ? m.scene.type : "", done: m.scene && m.scene.done ? 1 : 0,
    played: m.scenesPlayed || 0,
  });
  return who ? el("div", { class: "desk-wrap" }, who, desk) : desk;
}

/** Why a scene type cannot be taken right now, or null when it can. */
export function sceneBlocked(type, mystery) {
  const m = mystery || Store.mystery;
  if (!m) return null;
  // "Begin play with an investigation scene" (Ch.1, Game setup, step 6).
  if (type !== "investigation" && !(m.scenesPlayed || 0)) {
    return { why: "The first scene of a mystery is an investigation.",
             rule: "Setup ends with \u201cBegin play with an investigation scene\u201d: you need a clue before resting, attending or turning anything over (Ch.1, Game setup)." };
  }
  if (type === "truth") {
    if (!D.openSets(m).filter((s) => s.cards.length).length) {
      return { why: "No clue set to turn over yet.",
               rule: "A truth scene establishes a clue set you already hold. Take a clue in an investigation scene first (Ch.2, Truth scenes)." };
    }
    if (!m.truthDeck.length) {
      return { why: "Every truth card is already known.",
               rule: "A truth scene reveals cards from the truth deck. With the deck empty there is nothing left to rule out (Ch.2, Truth scenes)." };
    }
  }
  if (type === "obligation" && !D.openObligations(Store.investigator).length) {
    return { why: "Every obligation is attended for today.",
             rule: "An obligation scene strikes one obligation. They come back when the day turns (Ch.2, The clock)." };
  }
  return null;
}

/** Where the round stands: who has taken a scene this segment, and who has not. */
function roundPanel(m, waiting) {
  const mode = m.round ? (m.round.mode === "shared" ? "everyone is in this one" : "separate scenes") : "nothing chosen yet";
  const rows = Store.party.map((i) => {
    const taken = m.round && m.round.scenes[i.id];
    const shared = m.round && m.round.mode === "shared";
    return row(i.name, el("span", {},
      shared ? pill("in the scene", "truth") : taken ? pill(R.sceneType(taken.type).name, "ok") : pill("waiting", "loss"),
      " ", pill(`clock ${i.clock}/${CLOCK_SEGMENTS}`), " ",
      i.id === Store.investigator.id ? pill("you", "truth") : btn("Play as", () => { Store.setActive(i.id); rerender(); })));
  });
  return section(`The round — ${mode}`, ...rows,
    Life.roundComplete()
      ? el("p", { class: "small muted", text: "Everyone has had a scene. Mark the clock to move on." })
      : el("p", { class: "small muted", text: `Still to take a scene: ${waiting.map((i) => i.name).join(", ") || "nobody"}.` }));
}

async function confirmEnd() {
  const ok = await confirmModal({
    title: "Resolve the mystery?",
    message: "This ends the mystery for good: no more clues, no more truth scenes. You will guess the three cards set aside at the start.",
    confirmLabel: "End it", danger: true, overlay: true,
  });
  if (!ok) return;
  Store.update("resolve mystery", (s) => { const m = Store.mystery; m.ended = true; m.endTrigger = "chosen"; });
  go("solve");
}

function renderInvestigation(host, m, scene) {
  // The book's own diagram (p.26): four stages on a line, the one you are in
  // named. It sits where the scene is played, at the foot of the story.
  const stages = section("Stages", botTag(stagePath(scene), "stage", { stage: scene.stage, force: scene.forceEscape ? 1 : 0 }),
    el("p", { class: "small muted", text: R.stage(scene.stage).note }),
    // Said where the stages are: moving on is what costs danger (ruling A14; lifecycle.completeStage).
    el("p", { class: "small muted", text: "Each time you clear a stage and move on to the next, danger rises by 1. Clearing the last one ends the scene at no cost." }),
    scene.forceEscape ? el("p", { class: "small", text: "The track filled — you are running for the door." }) : null);
  // Where you are in the scene first; then, until it is set, the scene's opening beat.
  add(host, stages, Story.framingBeat(scene, Store.investigator.name));

  const threats = D.activeThreats(m);
  const tl = el("div", {});
  for (const t of threats) {
    add(tl, el("div", { class: "threat", "data-bot": "threat", "data-bot-id": t.id, "data-bot-name": t.name, "data-bot-level": String(t.level), "data-bot-marks": String(t.marks || 0) },
      el("div", { class: "threat-head" },
        el("strong", { class: "threat-name" }, glyph("threat", 16),
          t.rivalId && rivalSlot(t.rivalId) ? flatDie(rivalSlot(t.rivalId), "rival") : null, el("span", { text: t.name })),
        el("span", { class: "threat-meters" },
          el("span", { class: "pill loss", title: R.threatLevelText(t.level), "aria-label": `Level ${t.level}: ${R.threatLevelText(t.level)}` }, levelBars(t.level), `Level ${t.level}`), " ",
          el("span", { class: "pill" }, markBoxes(t.marks || 0, t.level), `${t.marks || 0}/${t.level} marks`))),
      Store.party.length > 1
        ? el("p", { class: "small", text: `On ${Roller.attachedTo(t).name} — its rolls land on them until someone else acts against it.` })
        : null,
      el("div", { class: "btn-row" },
        botTag(btn("Act against it", () => runTest({ label: `Act against ${t.name}`, purpose: `How do they deal with ${t.name}?`, againstThreatId: t.id })), "act-against", { threat: t.id }))));
  }
  add(host, section(`Threats (${threats.length})`,
    threats.length ? tl : el("p", { class: "muted small", text: "Nothing is in your way. The scene ends when you take the clue." })));

  const ready = D.usableKeywords(Store.investigator);
  if (ready.length) {
    const chips = el("div", { class: "chip-list" });
    for (const k of ready) {
      add(chips, el("button", { class: `chip tag ${k.signature ? "signature" : ""}`, type: "button", "data-bot": "keyword", "data-bot-id": k.id, "data-bot-signature": k.signature ? "1" : "0", onclick: () => useKeywordFlow(k).then(rerender) },
        glyph(k.signature ? "seal" : "tag", 16), k.signature ? el("span", { class: "vh", text: "Signature: " }) : null, k.text));
    }
    add(host, section(`Keywords ready (${ready.length})`, chips,
      el("p", { class: "small muted", text: "Spend one to re-roll a test, strengthen a clue, or remove a threat outright." })));
  }

  const label = R.stage(scene.stage).action;
  return { action: actionBar(label, () => runTest({ label, purpose: `${label} — which approach?`, stageTest: true }), `${R.stage(scene.stage).name} stage · danger ${m.danger}`) };
}
