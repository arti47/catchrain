/* Caught in the Rain — the rules referee.
   Written from the rulebook (docs/rules/, CLAUDE.md §2), never from the app's code: every
   function takes what the screen shows (the data-bot readings) and works out what the book
   says should have happened. Each returns findings: [] when the app agrees.
   Bands are the book's tables, typed here on purpose — a referee that imported data.js would
   agree with any bug in it. */

const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));
const list = (v) => (v ? String(v).split(",").filter(Boolean) : []);
const sum = (a) => a.reduce((x, y) => x + y, 0);
const bad = (message, detail) => ({ type: "rules", message, detail });

// Ch.2, Attribute tests: 1–6 failure, 7–9 success at a cost, 10+ success.
const outcomeFor = (t) => (t <= 6 ? "failure" : t <= 9 ? "cost" : "success");
// Ch.2, Consequences: 1–3 a threat rises (or danger), 4 discard, 5–6 one fatigue, 7–8 two, 9+ the end.
const consequenceFor = (t) => (t <= 3 ? "threat_up" : t === 4 ? "discard" : t <= 6 ? "fatigue1" : t <= 8 ? "fatigue2" : "end");
// Ch.2, Investigation roll: 1–3 quiet (discovery, no threat), 4–5 a level 1 threat, 6+ a level 2 threat.
const investigationFor = (t) => (t <= 3 ? { stage: "discovery", level: 0 } : t <= 5 ? { stage: "infiltration", level: 1 } : { stage: "infiltration", level: 2 });
// Ch.3, Difficulty: experience bonus per correct guess total.
const XP_BONUS = { hard: 3, standard: 2, easy: 0, trivial: -1 };
const FATIGUE_BOXES = 5;
const CLOCK_SEGMENTS = 4;
const halveUp = (n) => Math.ceil(n / 2);

/** The events of one card, in the order the app dealt them. */
const ordered = (events) => events.slice().sort((a, b) => num(a.n) - num(b.n));

/**
 * One attribute test, from its result card. `before` is the table as it stood before the
 * player pressed anything; `chosen` the approach the bot picked (its printed value);
 * `against` whether the test was made against a threat; `coop` the co-op table.
 * Returns { ruleId: findings[] } for every rule this test exercised.
 */
function test(res, events, { before, chosen, against, coop }) {
  const out = {};
  const dice = list(res.dice).map(Number);
  const attr = num(res.attr), total = num(res.total);
  const ev = ordered(events);
  const has = (t) => ev.some((e) => e.t === t);

  out["dice-d6"] = dice.length === 2 && dice.every((d) => d >= 1 && d <= 6) ? [] : [bad(`A 2d6 test showed dice ${res.dice}`)];
  out["test-sum"] = sum(dice) + attr === total ? [] : [bad(`${res.dice} + ${attr} is ${sum(dice) + attr}, the card says ${total}`)];
  if (chosen !== null && chosen !== undefined) {
    out["test-attribute"] = attr === chosen ? [] : [bad(`The approach chosen was worth ${chosen}; the test added ${attr}`)];
  }
  const want = outcomeFor(total);
  out["test-bands"] = res.outcome === want ? [] : [bad(`A total of ${total} is ${want} by the book; the app says ${res.outcome}`)];
  const ended = ev.findIndex((e) => e.t === "game_over");

  // Failure and success at a cost roll a consequence for the one who tested; a success does not.
  const own = ev.filter((e) => e.t === "consequence");
  if (res.outcome === "success") out["test-consequences"] = own.length ? [bad("A success rolled a consequence")] : [];
  else out["test-consequences"] = own.length >= 1 ? [] : [bad(`A ${res.outcome} rolled no consequence`)];
  // A failure gains a keyword.
  if (res.outcome === "failure") out["failure-keyword"] = has("keyword_gained") ? [] : [bad("A failure handed over no keyword")];
  else if (!against) out["failure-keyword"] = has("keyword_gained") ? [bad(`A ${res.outcome} handed over a keyword`)] : [];

  // Doubles add a random event (unless the test already ended the case).
  if (ended < 0) {
    const doubles = dice.length === 2 && dice[0] === dice[1];
    out["doubles-event"] = doubles === has("random_event") ? [] : [bad(doubles ? `Doubles (${res.dice}) and no random event` : `A random event without doubles (${res.dice})`)];
  }

  // A total below the danger it faced adds a level 1 threat and halves danger, rounded up.
  const dangerAt = num(res.danger);
  if (dangerAt !== null && ended < 0) {
    const below = total < dangerAt;
    const halved = ev.find((e) => e.t === "danger" && e.note === "halved");
    const added = ev.some((e) => (e.t === "threat_in" && /danger/.test(e.cause || "")) || e.t === "rival_returns") || (below && ev.some((e) => e.t === "threat_in"));
    const f = [];
    if (below && !halved) f.push(bad(`Rolled ${total} under danger ${dangerAt}, and danger was not halved`));
    if (!below && halved) f.push(bad(`Danger was halved after ${total} against danger ${dangerAt}`));
    if (below && !added) f.push(bad(`Rolled ${total} under danger ${dangerAt}, and no threat came in`));
    out["below-danger"] = f;
  }

  // Threats not acted against each act (a threat this test brought in does not).
  if (before && num(before.threats) !== null && dangerAt !== null) {
    const expected = Math.max(0, num(before.threats) - (against ? 1 : 0));
    const acted = ev.filter((e) => e.t === "threat_acts").length;
    if (ended < 0) out["threats-act"] = acted === expected ? [] : [bad(`${expected} threat(s) should have acted after the test; ${acted} did`)];
    else out["threats-act"] = acted <= expected ? [] : [bad(`${acted} threats acted; only ${expected} could`)];
  }

  // Acting against a threat: 7–9 marks it once, 10+ twice; marks equal to its level remove it.
  if (against && against.level) {
    const marked = ev.find((e) => e.t === "threat_marked");
    const f = [];
    if (res.outcome === "failure") { if (marked) f.push(bad("A failed test against a threat marked it")); }
    else if (!marked) f.push(bad(`A ${res.outcome} against ${against.name} marked nothing`));
    else {
      const wantMarks = num(against.marks) + (res.outcome === "success" ? 2 : 1);
      if (num(marked.marks) !== wantMarks) f.push(bad(`${against.name} had ${against.marks} mark(s); a ${res.outcome} should make ${wantMarks}, the app says ${marked.marks}`));
      const gone = ev.some((e) => e.t === "threat_removed");
      if ((wantMarks >= num(against.level)) !== gone) f.push(bad(`${against.name} at level ${against.level} with ${wantMarks} mark(s) should ${wantMarks >= num(against.level) ? "" : "not "}be removed`));
    }
    out["threat-marks"] = f;
  }
  Object.assign(out, consequences(ev, { coop }));
  return out;
}

/**
 * Every consequence on a card — the tester's own and each acting threat's — checked for its
 * sum and for the effect its band names, read from the events that follow it.
 */
function consequences(ev, { coop }) {
  const out = {};
  const sums = [], effects = [], ends = [];
  ev.forEach((e, i) => {
    if (e.t !== "consequence" && e.t !== "threat_acts") return;
    const die = num(e.die), total = num(e.total);
    if (die < 1 || die > 6) sums.push(bad(`A consequence die showed ${e.die}`));
    if (e.t === "consequence") { if (die + num(e.bonus || 0) !== total) sums.push(bad(`Consequence ${e.die} + ${e.bonus || 0} shows ${total}`)); }
    else if (die + num(e.level) !== total) sums.push(bad(`${e.name} acts: ${e.die} + level ${e.level} shows ${total}`));
    const band = consequenceFor(total);
    let j = i + 1; const after = [];
    while (j < ev.length && !["consequence", "threat_acts", "test", "random_event"].includes(ev[j].t)) after.push(ev[j++]);
    const has = (t) => after.some((x) => x.t === t);
    if (band === "threat_up" && !(has("threat_up") || has("threat_capped") || after.some((x) => x.t === "danger" && !x.note))) effects.push(bad(`Consequence ${total} should raise a threat or the danger; nothing rose`));
    if (band === "discard" && !(after.some((x) => /^discard|deck_empty|false_lead|joker/.test(x.t)))) effects.push(bad(`Consequence ${total} should discard a clue card${coop ? " (two in co-op)" : ""}; none went`));
    if ((band === "fatigue1" || band === "fatigue2") && !has("fatigue")) effects.push(bad(`Consequence ${total} should mark fatigue; none was marked`));
    // A discard can empty the clue deck, which ends the case on its own (trigger deck_empty).
    const endedHere = after.some((x) => x.t === "game_over" && x.trigger !== "deck_empty");
    if (band === "end") ends.push(endedHere ? [] : bad(`Consequence ${total} is 9+ and the investigation did not end`));
    else if (endedHere) ends.push(bad(`Consequence ${total} ended the investigation; only 9+ does`));
  });
  if (sums.length || ev.some((e) => e.t === "consequence" || e.t === "threat_acts")) out["consequence-sum"] = sums;
  if (ev.some((e) => e.t === "consequence" || e.t === "threat_acts")) out["consequence-bands"] = effects;
  if (ends.length) out["consequence-end"] = ends.flat();
  return out;
}

/**
 * Danger across one card, from the value the table showed before: +1 for each move to a new
 * stage, +1 (co-op +3) when a consequence raises danger with no threat present, halved
 * (rounded up) on a roll under it, doubled by a joker with no set to burn.
 */
function danger(ev, start, { coop, threatsBefore }) {
  const out = { "danger-stage": [], "danger-consequence": [], "danger-halve": [], "joker-double": [] };
  let d = num(start);
  if (d === null) return {};
  const used = new Set();
  let live = num(threatsBefore) || 0;
  for (const e of ordered(ev)) {
    if (e.t === "threat_in" || e.t === "rival_returns") live++;
    if (e.t === "threat_removed") live = Math.max(0, live - 1);
    if (e.t === "joker_no_sets") {
      used.add("joker-double");
      if (num(e.danger) !== d * 2) out["joker-double"].push(bad(`A joker with no set should double danger ${d} to ${d * 2}; the app says ${e.danger}`));
      d = num(e.danger);
    }
    if (e.t !== "danger") continue;
    const v = num(e.value);
    if (e.note === "moving on") { used.add("danger-stage"); if (v !== d + 1) out["danger-stage"].push(bad(`Moving to a new stage should raise danger ${d} by 1; the app says ${v}`)); }
    else if (e.note === "halved") { used.add("danger-halve"); if (v !== halveUp(d)) out["danger-halve"].push(bad(`Danger ${d} halved, rounded up, is ${halveUp(d)}; the app says ${v}`)); }
    else { used.add("danger-consequence"); const step = coop ? 3 : 1; if (v !== d + step) out["danger-consequence"].push(bad(`A consequence with no threat present raises danger ${d} by ${step}; the app says ${v}`)); }
    d = v;
  }
  // A stage moved (not forced, not the scene's end) costs one danger, and only then.
  // A forced skip to escape is still a move to a new stage, and is paid for like one.
  const moves = ordered(ev).filter((e) => e.t === "stage").length;
  const paid = ordered(ev).filter((e) => e.t === "danger" && e.note === "moving on").length;
  if (moves || paid) { used.add("danger-stage"); if (moves !== paid) out["danger-stage"].push(bad(`${moves} stage move(s) and ${paid} danger rise(s) for them`)); }
  const r = {};
  for (const k of used) r[k] = out[k];
  r._end = d;
  return r;
}

/**
 * Fatigue for one investigator across one card: each mark adds one; a full track (5) strikes
 * an attribute, clears and carries the excess (Ch.2, Fatigue). `marks` comes from the bands.
 */
function fatigue(ev, start, who) {
  const f = [];
  let x = num(start);
  if (x === null) return {};
  let used = false;
  const e2 = ordered(ev);
  e2.forEach((e, i) => {
    if (e.t !== "consequence" && e.t !== "threat_acts") return;
    if (e.who && who && e.who !== who) return;
    const band = consequenceFor(num(e.total));
    if (band !== "fatigue1" && band !== "fatigue2") return;
    const n = band === "fatigue1" ? 1 : 2;
    const mark = e2.slice(i + 1).find((z) => z.t === "fatigue");
    if (!mark) return;
    used = true;
    const full = x + n >= FATIGUE_BOXES;
    const want = full ? x + n - FATIGUE_BOXES : x + n;
    const trail = e2.map((z) => z.t + (z.value !== undefined ? "=" + z.value : z.total !== undefined ? ":" + z.total : "")).join(" ");
    if (num(mark.value) !== want) f.push(bad(`Fatigue ${x} + ${n} should read ${want}${full ? " (the track filled and carried over)" : ""}; the app says ${mark.value}`, trail));
    const struck = e2.slice(i + 1, e2.indexOf(mark)).some((z) => z.t === "attribute_struck" || z.t === "all_struck");
    if (full !== struck) f.push(bad(full ? `The fatigue track filled (${x} + ${n}) and no attribute was struck` : `An attribute was struck with fatigue at ${x} + ${n}`));
    x = num(mark.value);
  });
  return used ? { "fatigue-track": f } : {};
}

/** The investigation roll: 1d6 + danger, read against the book's three bands. */
function investigation(ev, before) {
  const r = ordered(ev).find((e) => e.t === "investigation_roll");
  if (!r) return {};
  const out = {};
  const die = num(r.die), d = num(r.danger), total = num(r.total);
  out["investigation-roll"] = [
    ...(die < 1 || die > 6 ? [bad(`The investigation die showed ${r.die}`)] : []),
    ...(die + d !== total ? [bad(`Investigation roll ${die} + danger ${d} shows ${total}`)] : []),
    ...(before && num(before.danger) !== d ? [bad(`The investigation roll used danger ${d}; the table showed ${before.danger}`)] : []),
  ];
  const band = investigationFor(total);
  const threat = ordered(ev).find((e) => e.t === "threat_in" || e.t === "rival_returns");
  const f = [];
  if (band.level && !threat) f.push(bad(`An investigation roll of ${total} should bring a level ${band.level} threat; none came`));
  if (!band.level && threat) f.push(bad(`An investigation roll of ${total} is quiet by the book; a threat came in`));
  if (band.level && threat && threat.t === "threat_in" && num(threat.level) !== band.level) f.push(bad(`An investigation roll of ${total} brings a level ${band.level} threat; this one is level ${threat.level}`));
  out["investigation-bands"] = f;
  out._stage = band.stage;
  return out;
}

/** A rest: clear 1d6 fatigue (no further than empty), every attribute strike, one clue card. */
function rest(ev, before, after) {
  const r = ordered(ev).find((e) => e.t === "rest");
  if (!r) return {};
  const fb = num(before.fatigue), die = num(r.die);
  const want = Math.min(die, fb);
  const out = { "rest-fatigue": [] };
  if (die < 1 || die > 6) out["rest-fatigue"].push(bad(`The rest die showed ${r.die}`));
  if (num(r.cleared) !== want || num(r.fatigue) !== fb - want) out["rest-fatigue"].push(bad(`Fatigue ${fb}, rest die ${die}: ${want} should clear, leaving ${fb - want}; the app cleared ${r.cleared}, leaving ${r.fatigue}`));
  if (after) {
    out["rest-strikes"] = after.struck ? [bad(`Attributes still struck after a rest: ${after.struck}`)] : [];
    const went = num(before.deck) - num(after.deck);
    out["scene-discard"] = num(before.deck) === 0 || went >= 1 ? [] : [bad(`A rest should discard a clue card; the deck went ${before.deck} → ${after.deck}`)];
  }
  return out;
}

/** An obligation scene: strike one obligation, discard one clue card. */
function obligation(ev, before, after) {
  if (!ordered(ev).some((e) => e.t === "obligation_attended") || !after) return {};
  return {
    "obligation-strike": num(after.obligations) === num(before.obligations) - 1 ? [] : [bad(`Attending an obligation should strike one: open obligations went ${before.obligations} → ${after.obligations}`)],
    "scene-discard": num(before.deck) === 0 || num(before.deck) - num(after.deck) >= 1 ? [] : [bad(`An obligation scene should discard a clue card; the deck went ${before.deck} → ${after.deck}`)],
  };
}

/**
 * The end of a scene (solo): one clock segment; four make a day, and the day boundary marks
 * a fatigue per obligation left unstruck, clears the clock and starts the next day.
 */
function sceneEnd(ev, before) {
  const out = {};
  const clock = ordered(ev).find((e) => e.t === "clock");
  if (clock && before) out["clock-mark"] = num(clock.value) === num(before.clock) + 1 ? [] : [bad(`Ending a scene at clock ${before.clock} should read ${num(before.clock) + 1}; the app says ${clock.value}`)];
  const dayEnd = ordered(ev).find((e) => e.t === "day_end");
  if (clock && before) {
    const full = num(clock.value) >= CLOCK_SEGMENTS;
    out["day-boundary"] = full === !!dayEnd ? [] : [bad(full ? `The clock filled (${clock.value}/${CLOCK_SEGMENTS}) and the day did not turn` : `The day turned at clock ${clock.value}/${CLOCK_SEGMENTS}`)];
  }
  if (dayEnd && before) {
    const n = num(dayEnd.neglected) || 0;
    const mark = ordered(ev).filter((e) => e.t === "fatigue" && (!e.who || e.who === before.who)).pop();
    const fb = num(before.fatigue);
    const want = (fb + n) % FATIGUE_BOXES;
    const f = [];
    if (n && !mark) f.push(bad(`${n} neglected obligation(s) and no fatigue marked at the day's end`));
    if (mark && fb + n < FATIGUE_BOXES && num(mark.value) !== want) f.push(bad(`Fatigue ${fb} + ${n} neglected obligation(s) should read ${want}; the app says ${mark.value}`));
    out["day-obligations"] = f;
    out._dayTurned = true;
  }
  return out;
}

/** A truth scene reveals cards equal to the set's size, or what remains of the truth deck. */
function truth(reveal) {
  const want = Math.min(num(reveal.setsize), num(reveal.deckbefore));
  return { "truth-reveal": num(reveal.count) === want ? [] : [bad(`A set of ${reveal.setsize} with ${reveal.deckbefore} truth card(s) left should reveal ${want}; ${reveal.count} were turned`)] };
}

/**
 * The solve: a guess is right when it names a set-aside card that appears only once across the
 * truth cards (twice = a red herring, wrong). Each correct guess earns 1 experience, plus the
 * difficulty's bonus (Ch.3).
 */
function solve(r) {
  const guesses = list(r.guesses), aside = list(r.setaside), all = list(r.truthcards);
  const remaining = aside.slice();
  const verdicts = guesses.map((g) => {
    if (all.filter((c) => c === g).length > 1) return "herring";
    const i = remaining.indexOf(g);
    if (i < 0) return "wrong";
    remaining.splice(i, 1);
    return "correct";
  });
  const correct = verdicts.filter((v) => v === "correct").length;
  const out = {};
  out["solve-score"] = num(r.correct) === correct ? [] : [bad(`Guesses ${guesses.join(" ")} against ${aside.join(" ")}: ${correct} correct by the book; the app says ${r.correct}`)];
  const shown = list(r.verdicts);
  out["red-herring"] = verdicts.every((v, i) => (v === "herring") === (shown[i] === "herring")) ? [] : [bad(`Red herrings by the book: ${verdicts.join(", ")}; the app says ${shown.join(", ")}`)];
  if (r.career === "1" && r.xp !== "" && XP_BONUS[r.difficulty] !== undefined) {
    const want = correct + XP_BONUS[r.difficulty];
    // The book does not say what a negative award means (trivial, no correct guesses): unchecked.
    if (want >= 0) out["xp-award"] = num(r.xp) === want ? [] : [bad(`${correct} correct on ${r.difficulty}: ${want} experience by the book; the app gave ${r.xp}`)];
  }
  return out;
}

module.exports = { test, consequences, danger, fatigue, investigation, rest, obligation, sceneEnd, truth, solve, outcomeFor, halveUp };
