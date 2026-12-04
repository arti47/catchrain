/* Caught in the Rain — how a player does each thing, through the app's data-bot tags only.
   One beat = one decision: answer the card in front of you, or take the next step at the
   table. The referee is called from here, at the moment a result is on screen. */
const R = require("./referee");

const num = (v) => (v === undefined || v === null || v === "" ? null : Number(v));
const pause = (c, ms = 120) => c.page.waitForTimeout(ms);

// --- Where we are ---------------------------------------------------------------
const route = (c) => c.page.evaluate(() => location.hash.replace(/^#\//, "").split("?")[0] || "play");
/** Go to a screen the way a player does with its link: by its address. */
async function go(c, name) {
  await c.page.evaluate((r) => { location.hash = "#/" + r; }, name);
  await pause(c, 260);
}
const table = (c) => c.screen.read("table");
const dialog = (c) => c.screen.read("dialog");
/** The newest roll in the story (the Table tells only the last few scenes, so this is an id, not a count). */
const lastTestBeat = async (c) => { const all = await c.page.$$eval("[data-bot=beat][data-bot-kind=test]", (els) => els.map((e) => e.dataset.beat)).catch(() => []); return all.length ? all[all.length - 1] : ""; };

/** The bot whose investigator is in context (co-op: whoever the app is asking). */
function actor(ctx, t) {
  const players = ctx.bots.filter((b) => b.role === "player");
  if (!t) return players[0];
  return players.find((b) => b.mem.invid === t.invid) || players[0];
}

// --- Verifying --------------------------------------------------------------------
/** Report every rule a referee function returned, through ctx.verify (rules coverage). */
async function verifyAll(c, bot, out) {
  for (const [id, findings] of Object.entries(out || {})) if (!id.startsWith("_")) await c.verify(bot, id, findings);
}
const coopOn = (c) => c.mode !== "solo" && c.mode !== "solo-manual";

/** Judge the card on screen, once. */
async function judge(c, bot, d) {
  const events = await c.screen.all("event");
  const before = c.mem.before || null;
  const coop = coopOn(c);
  const res = await c.screen.read("test-result");
  const after = { kind: null, before, events };
  if (res) {
    const against = c.mem.against || null;
    await verifyAll(c, bot, R.test(res, events, { before, chosen: c.mem.chosen ?? null, against, coop }));
    after.kind = "test";
    after.beats = c.mem.beatsBefore;
    c.mem.chosen = null;
    c.mem.stats.tests = (c.mem.stats.tests || 0) + 1;
  } else {
    await verifyAll(c, bot, R.consequences(events, { coop }));
  }
  if (!events.length) return after;
  // Danger across the card, from the table before the player acted (or the danger the roll faced).
  const start = res && res.danger !== undefined ? num(res.danger) : before ? num(before.danger) : null;
  const dg = R.danger(events, start, { coop, threatsBefore: before && before.threats });
  after.dangerEnd = dg._end;
  await verifyAll(c, bot, dg);
  if (!coop && before && before.party === "1") await verifyAll(c, bot, R.fatigue(events, before.fatigue, before.who));
  const inv = R.investigation(events, before);
  if (inv._stage) { after.kind = "investigation"; after.stage = inv._stage; }
  await verifyAll(c, bot, inv);
  if (events.some((e) => e.t === "rest")) { after.kind = "rest"; await verifyAll(c, bot, R.rest(events, before, null)); }
  if (events.some((e) => e.t === "obligation_attended")) after.kind = "obligation";
  if (!coop && events.some((e) => e.t === "clock")) { const se = R.sceneEnd(events, before); after.dayTurned = !!se._dayTurned; after.kind = after.kind || "scene-end"; await verifyAll(c, bot, se); }
  return after;
}

/** What could only be checked once the card had gone and the table showed the result. */
async function afterCard(c, bot) {
  const p = c.mem.pendingAfter;
  if (!p) return;
  c.mem.pendingAfter = null;
  const t = await table(c);
  if (!t || !p.before) return;
  if (p.kind === "test" && p.beats !== undefined && p.beats !== null) {
    const now = await lastTestBeat(c);
    await c.verify(bot, "story-roll", now && now !== p.beats ? [] : [{ type: "invariant", message: "A roll never reached the story" }]);
  }
  if (p.dangerEnd !== undefined && p.dangerEnd !== null && num(t.danger) !== p.dangerEnd && !c.mem.dangerMoved) {
    await c.find("consistency", `The card ended at danger ${p.dangerEnd}; the desk shows ${t.danger}`, "", bot);
  }
  if (p.kind === "rest" && p.before.party === "1") await verifyAll(c, bot, R.rest(p.events, p.before, t));
  if (p.kind === "obligation" && p.before.party === "1") await verifyAll(c, bot, R.obligation(p.events, p.before, t));
  if (p.kind === "investigation") {
    const s = await c.screen.read("stage");
    if (s) await c.verify(bot, "investigation-bands", s.stage === p.stage || s.force === "1" ? [] : [{ type: "rules", message: `The investigation roll's band starts at ${p.stage}; the scene opened at ${s.stage}` }]);
  }
  if (p.dayTurned) {
    await c.verify(bot, "day-boundary", num(t.clock) === 0 && num(t.day) === num(p.before.day) + 1 ? [] : [{ type: "rules", message: `After the day turned the clock reads ${t.clock} and the day ${t.day} (was ${p.before.day})` }]);
  }
}

// --- Answering what is in front of you ----------------------------------------------
const SENTENCES = [
  "Rain on the glass, and nobody looks up.", "A door that should be locked is not.", "Somebody here has been lying since breakfast.",
  "The light buzzes and goes out.", "It smells of wet coats and old paper.", "A name I have heard before.",
];
const line = (c, bot) => `${bot.name}: ${c.rng.pick(SENTENCES)}`;

/** Pick an approach the way this bot plays. Returns the option index and its printed value. */
function chooseApproach(c, bot, opts) {
  const parsed = opts.map((o, i) => ({ i, name: (o.label || "").split(" ")[0], value: num((o.label || "").split(" ").pop()) }));
  const style = bot.style;
  let pick = null;
  if (style === "chaos") pick = c.rng.pick(parsed);
  else if (style === "fighter") pick = parsed.find((p) => p.name === "Power") || null;
  else if (style === "caster") pick = parsed.find((p) => p.name === "Insight") || null;
  if (!pick) pick = parsed.slice().sort((a, b) => b.value - a.value)[0];
  return pick;
}

async function answerDialog(c, bot) {
  const d = await dialog(c);
  if (!d) return false;
  const title = d.title || "";
  // Manual dice: roll our own and tap the faces.
  const faces = await c.screen.all("die-face");
  if (faces.length) {
    const dice = [...new Set(faces.map((f) => f.die))];
    for (const die of dice) await c.need(bot, "die-face", { where: { die, face: String(c.rng.int(1, 6)) } }, "Manual dice offered");
    c.mem.stats.dice = (c.mem.stats.dice || 0) + dice.length;
    await pause(c);
    return true;
  }
  // A result on the table: judge it before it goes.
  if ((await c.screen.has("test-result")) || (await c.screen.has("event"))) {
    if (c.mem.judged !== d.title + "|" + c.stepNo()) {
      c.mem.judged = d.title + "|" + c.stepNo();
      const after = await judge(c, bot, d);
      c.mem.pendingAfter = { ...after, before: c.mem.before };
    }
  }
  const reveal = await c.screen.read("truth-reveal");
  if (reveal) await verifyAll(c, bot, R.truth(reveal));
  // A field to write in.
  if (await c.screen.has("prompt-input")) {
    await c.screen.type("prompt-input", line(c, bot));
    await c.need(bot, "dialog-action", { index: 0 }, `"${title}" offered`);
    return true;
  }
  // A choice.
  const options = await c.screen.all("choice");
  if (options.length) {
    let idx;
    if (/which approach|deal with|how does your investigator/i.test(title)) {
      const usable = options.filter((o) => !o.disabled);
      const p = chooseApproach(c, bot, usable);
      // The book: a struck attribute cannot be chosen. The table says which are struck.
      // In co-op the chooser belongs to whoever "Who acts?" named; the desk catches up a moment later.
      if (!coopOn(c)) {
        const t = await table(c);
        const struck = t && t.struck ? t.struck.split(",") : [];
        const offered = options.map((o) => (o.label || "").split(" ")[0].toLowerCase());
        await c.verify(bot, "struck-attribute", struck.filter((s) => offered.includes(s)).map((s) => ({ type: "rules", message: `The approach chooser offers ${s}, which is struck` })));
      }
      idx = p.i;
      c.mem.chosen = p.value;
    } else if (/which outcome stands/i.test(title)) {
      const scored = options.map((o, i) => ({ i, total: num(((o.label || "").match(/= (\d+)/) || [])[1]) }));
      idx = scored.sort((a, b) => b.total - a.total)[0].i;
    } else if (/who acts/i.test(title)) {
      const fresh = options.findIndex((o) => /not acted/.test(o.text || ""));
      idx = fresh >= 0 && !c.rng.chance(0.3) ? fresh : c.rng.int(0, options.length - 1);
    } else {
      idx = c.rng.int(0, options.length - 1);
    }
    await c.need(bot, "choice", { index: idx }, `"${title}" offered a choice`);
    return true;
  }
  // Actions only.
  const actions = await c.screen.all("dialog-action");
  if (!actions.length) { await c.find("stall", `A card "${title}" is open with nothing to press`, "", bot); return false; }
  const labels = actions.map((a) => a.label || a.text);
  let idx = 0;
  const again = labels.findIndex((l) => /try it again/i.test(l));
  const reroll = labels.findIndex((l) => /re-roll with a keyword/i.test(l));
  const style = c.style(bot) || {};
  if (reroll >= 0 && c.rng.chance((style.push || 0.2) * 0.35)) idx = reroll;
  else if (again >= 0 && c.rng.chance(0.5)) idx = again;
  else if (style.chaos && labels.length > 1 && c.rng.chance(style.chaos * 0.3) && !/resolve|close|turn them|end it|leave/i.test(labels[0])) idx = labels.length - 1;
  if (idx === again || /resolve it with a test/i.test(labels[idx])) {
    // A new roll from this card: the table as it stands now is the new "before".
    c.mem.before = await table(c);
    c.mem.beatsBefore = await lastTestBeat(c);
  }
  // A re-roll takes the test back first (Ch.2, Keywords): the table before the first roll
  // stays the "before", and the roll it replaces never reaches the story.
  await c.need(bot, "dialog-action", { index: idx }, `"${title}" offered`);
  await pause(c);
  return true;
}

// --- At the table --------------------------------------------------------------------
async function writeSomething(c, bot) {
  if (await c.screen.has("frame-input")) {
    if (c.rng.chance(0.5)) await c.screen.tap("frame-word", { index: 0 });
    await c.screen.type("frame-input", line(c, bot));
    if (await c.need(bot, "frame-set", null, "The scene's opening beat offered")) { c.mem.stats.framed = (c.mem.stats.framed || 0) + 1; return true; }
  }
  const r = c.rng.next();
  if (r < 0.12 && (await c.screen.has("beat-line"))) {
    const n = await c.screen.count("beat-line");
    await c.screen.type("beat-line", line(c, bot), { index: n - 1 });
    c.mem.stats.lines = (c.mem.stats.lines || 0) + 1;
    return false; // writing a line moves nothing on
  }
  if (r < 0.18 && (await c.screen.has("pen-input"))) {
    await c.screen.type("pen-input", line(c, bot));
    if (await c.need(bot, "pen-keep", null, "The pen offered")) { c.mem.stats.notes = (c.mem.stats.notes || 0) + 1; return true; }
  }
  if (r < 0.22 && (await c.screen.has("pen-oracle"))) {
    await c.need(bot, "pen-oracle", null, "The pen offered");
    c.mem.stats.oracles = (c.mem.stats.oracles || 0) + 1;
    return true;
  }
  return false;
}

const INTENT_FOR = { investigation: "try", truth: "ask", rest: "rest", obligation: "note" };

/** One beat at the table. Returns "closed" when the case has been closed this beat. */
async function beat(c, bot) {
  if (await answerDialog(c, bot)) return "dialog";
  await afterCard(c, bot);
  const where = await route(c);
  if (where === "solve") return solveFlow(c, bot);
  if (where === "home" || where === "mystery") return newCase(c, bot);
  if (where !== "play") { await go(c, "play"); return "moved"; }
  const t = await table(c);
  if (!t) return newCase(c, bot);
  c.mem.before = t;
  c.mem.against = null;
  c.mem.dangerMoved = false;
  c.mem.lastDanger = num(t.danger);
  if (c.mem.carryCheck !== undefined && c.mem.carryCheck !== null) {
    await c.verify(bot, "danger-carry", num(t.danger) === c.mem.carryCheck ? [] : [{ type: "rules", message: `The case before ended at danger ${c.mem.carryFrom}; the next should start at ${c.mem.carryCheck}, it starts at ${t.danger}` }]);
    c.mem.carryCheck = null;
  }
  const next = await c.screen.read("next");
  if (next && /resolve the mystery/i.test(next.label)) { await c.need(bot, "next", null, "The case is over and the bar offered"); return "solve"; }
  if (await writeSomething(c, bot)) return "wrote";
  c.mem.beatsBefore = await lastTestBeat(c);

  // In an investigation scene: act against a threat, spend a keyword, or take the stage.
  if (await c.screen.has("stage")) {
    const threats = await c.screen.all("threat");
    const kws = await c.screen.all("keyword");
    const avail = ["try"];
    if (threats.length && !c.mem.wrap) avail.push("attack");
    if (kws.length && !c.mem.wrap && c.rng.chance(0.08)) avail.push("other");
    const intent = c.intent(bot, avail);
    if (intent === "attack") {
      const th = c.rng.pick(threats);
      c.mem.against = th;
      if (await c.need(bot, "act-against", { where: { threat: th.id } }, "A threat card offered")) return "attack";
    }
    if (intent === "other") {
      const k = c.rng.pick(kws);
      c.mem.dangerMoved = true; // a keyword's own card can move danger the desk then shows
      if (await c.need(bot, "keyword", { where: { id: k.id } }, "A ready keyword offered")) return "keyword";
    }
    await c.need(bot, "next", null, "The scene's next step");
    return "stage";
  }
  // Between scenes: the picker, or the end of the case.
  const allTiles = await c.screen.all("scene-pick");
  if (allTiles.length && t.played === "0") {
    // Ch.1, setup step 6: the first scene of a case is an investigation — offered, and recommended.
    const open = allTiles.filter((x) => !x.barred).map((x) => x.type);
    const f = [];
    if (open.some((x) => x !== "investigation")) f.push({ type: "rules", message: `A new case offers ${open.join(", ")}; its first scene must be an investigation` });
    if (next && !/investigation/i.test(next.label)) f.push({ type: "rules", message: `A new case's next step is "${next.label}"; its first scene must be an investigation` });
    await c.verify(bot, "first-scene", f);
  }
  const tiles = allTiles.filter((x) => !x.barred);
  if (tiles.length) {
    if (c.mem.wrap && t.done !== "1") {
      if (await c.need(bot, "resolve", null, "Between scenes the mystery can be resolved")) { c.mem.lastDanger = num(t.danger); return "resolve"; }
    }
    if (c.rng.chance(0.5)) {
      const byIntent = Object.fromEntries(tiles.map((x) => [INTENT_FOR[x.type] || "other", x.type]));
      const intent = c.intent(bot, Object.keys(byIntent));
      const type = byIntent[intent];
      if (type && (await c.need(bot, "scene-pick", { where: { type } }, "The scene picker offered"))) { c.mem.stats[type] = (c.mem.stats[type] || 0) + 1; return "scene"; }
    }
  }
  if (await c.screen.has("next")) { await c.need(bot, "next", null, "The table's next step"); return "next"; }
  await c.find("stall", "The Table offers nothing to press", "", bot);
  return "stuck";
}

// --- The solve ----------------------------------------------------------------------
async function solveFlow(c, bot) {
  const result = await c.screen.read("solve-result");
  if (result) {
    if (!c.mem.solveJudged) {
      c.mem.solveJudged = true;
      await verifyAll(c, bot, R.solve(result));
      c.mem.stats.cases = (c.mem.stats.cases || 0) + 1;
      c.mem.stats.correct = (c.mem.stats.correct || 0) + num(result.correct);
    }
    // Danger between mysteries (career): the next starts at half, rounded up.
    if (c.mem.lastDanger !== null && c.mem.lastDanger !== undefined) { c.mem.carryFrom = c.mem.lastDanger; c.mem.carryCheck = R.halveUp(c.mem.lastDanger); }
    await c.need(bot, "next", { where: { label: "Close the case" } }, "A solved case offers");
    for (let i = 0; i < 3 && (await dialog(c)); i++) await answerDialog(c, bot);
    c.mem.solveJudged = false;
    return "closed";
  }
  const cards = await c.screen.all("guess-card");
  if (!cards.length) { await go(c, "play"); return "moved"; }
  const picked = cards.filter((x) => num(x.slot) >= 0).length;
  if (picked < 3) {
    const free = cards.filter((x) => num(x.slot) < 0);
    const unruled = free.filter((x) => x.ruled !== "1");
    const pool = bot.style === "chaos" || !unruled.length ? free : unruled;
    const card = c.rng.pick(pool);
    await c.need(bot, "guess-card", { where: { card: card.card } }, "The solve offers");
    return "guess";
  }
  await c.need(bot, "next", { where: { label: "Reveal the three cards" } }, "Three named, the solve offers");
  for (let i = 0; i < 3 && (await dialog(c)); i++) await answerDialog(c, bot);
  return "reveal";
}

// --- A new case (career) -------------------------------------------------------------
async function newCase(c, bot) {
  if ((await route(c)) !== "mystery") await go(c, "mystery");
  await c.need(bot, "roll", { where: { label: "Roll all three" } }, "The mystery wizard offers");
  await c.need(bot, "roll", { where: { label: "Roll one" } }, "The mystery wizard offers");
  await c.need(bot, "next", { where: { label: "Start the mystery" } }, "The mystery wizard offers");
  await pause(c, 200);
  await go(c, "play");
  return "new-case";
}

// --- Another investigator joins (co-op) ------------------------------------------------
async function joinParty(c, bot) {
  await go(c, "wizard");
  const order = [["Power", "2"], ["Insight", "1"], ["Method", "0"]];
  for (const [group, value] of order) await c.need(bot, "seg-opt", { where: { group, value } }, "The wizard offers");
  await c.need(bot, "next", { where: { label: "Next: obligation" } }, "The wizard offers");
  await c.need(bot, "roll", { where: { label: "Roll one" } }, "The wizard offers");
  await c.need(bot, "next", { where: { label: "Next: signature keyword" } }, "The wizard offers");
  await c.need(bot, "roll", { where: { label: "Roll one" } }, "The wizard offers");
  await c.need(bot, "next", { where: { label: "Next: who they are" } }, "The wizard offers");
  await c.need(bot, "roll", { where: { label: "Roll a name" } }, "The wizard offers");
  await c.need(bot, "roll", { where: { label: "Roll a trait" } }, "The wizard offers");
  await c.need(bot, "next", { where: { label: "Create the investigator" } }, "The wizard offers");
  await pause(c, 200);
  await go(c, "play");
}

module.exports = { beat, answerDialog, joinParty, table, route, go, dialog, actor, verifyAll };
