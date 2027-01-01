// Themed modal / toast / confirm / prompt, the explain() note, and the pinned action bar.
// No native alert/confirm/prompt anywhere in the app.

import { el, add, clear } from "./core.js";
import { RULES_LIBRARY, GLOSSARY } from "./library.js";

let openModal = null;

/**
 * The Story's live end. On the Table a dialog is not a dialog: it is the newest
 * beat of the story, a card in the page under everything already told, and the
 * Next button steps aside while it waits. The node outlives a re-render — the
 * router puts it back at the foot of the story every time — so a flow that is
 * awaiting a choice keeps its card while the page around it is redrawn.
 * Elsewhere, and for the few moments that are meant to take the whole screen
 * (the day turning, the case ending, a rules sheet), it stays an overlay.
 */
let live = null;
export function liveHost() {
  if (!live) live = el("div", { id: "live", class: "live" });
  return live;
}
const inlineHere = () => document.body.dataset.route === "play";
/** Bring the live card into view under the sticky bars, its top first. */
export function showLive() {
  const node = live && live.firstElementChild;
  if (!node || !node.isConnected) return;
  const top = node.getBoundingClientRect().top + window.scrollY - 96;
  window.scrollTo(0, Math.max(0, top));
}

export function modal({ title, body, actions = [], dismissable = true, onClose, tone = "", art = null, overlay: forceOverlay = false }) {
  closeModal();
  const prev = document.activeElement;
  const card = el("div", { class: "modal-card", role: "document" });
  const head = el("div", { class: "modal-head" }, el("h2", { class: "modal-title", id: "modal-title", text: title || "" }));
  const content = el("div", { class: "modal-body" });
  add(content, body);
  const foot = el("div", { class: "modal-actions" });
  // Primary first, always (§6.4).
  actions.forEach((a, i) => {
    const btn = el("button", {
      class: `btn ${a.kind || (i === 0 ? "primary" : "ghost")}`,
      type: "button", "data-bot": "dialog-action", "data-bot-label": typeof a.label === "string" ? a.label : null,
      onclick: () => { const keep = a.onClick && a.onClick(); if (!keep) closeModal(); },
    }, a.label);
    add(foot, btn);
  });
  // Every dialog is a Moment: the whole screen, one thing to read, the buttons
  // at the bottom under the thumb. A scene's Moment opens on its drawing.
  add(card, art ? el("div", { class: "moment-art", "aria-hidden": "true" }, art) : null, head, content, actions.length ? foot : null);
  // What the card's game words mean, folded at the foot of its body like every section's.
  glossFold(card, content);
  const inline = !forceOverlay && !tone && inlineHere();
  const overlay = inline
    // The same card, as a beat: still `.modal-overlay` so every flow and every
    // harness finds it where it always did, but in the page and not over it.
    ? el("div", { class: "modal-overlay beat-live", role: "group", "aria-labelledby": "modal-title", "data-bot": "dialog", "data-bot-title": title || "", "data-bot-inline": "1" }, card)
    : el("div", { class: `modal-overlay moment ${tone}`.trim(), role: "dialog", "aria-modal": "true", "aria-labelledby": "modal-title", "data-bot": "dialog", "data-bot-title": title || "" }, card);
  if (!inline) overlay.addEventListener("mousedown", (e) => { if (e.target === overlay && dismissable) closeModal(); });
  const onKey = (e) => {
    if (e.key === "Escape" && dismissable) { closeModal(); return; }
    if (e.key !== "Tab") return;
    const f = card.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener("keydown", onKey);
  if (inline) {
    add(liveHost(), overlay);
    document.body.classList.add("has-live");
    requestAnimationFrame(showLive);
  } else document.body.append(overlay);
  openModal = { overlay, onKey, prev, onClose, inline };
  const focusable = card.querySelector("button, input, textarea, select");
  if (focusable) focusable.focus({ preventScroll: inline });
  return { close: closeModal, card, content };
}

export function closeModal() {
  if (!openModal) return;
  const { overlay, onKey, prev, onClose, inline } = openModal;
  document.removeEventListener("keydown", onKey);
  overlay.remove();
  openModal = null;
  if (inline) document.body.classList.remove("has-live");
  if (prev && prev.focus && prev.isConnected) prev.focus({ preventScroll: true });
  if (onClose) onClose();
  // A card in the page closed and what had focus before it was redrawn meanwhile: focus goes to the
  // Next button, the step the screen is asking for, rather than back to the top of the page.
  if (inline) requestAnimationFrame(() => {
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected) return;
    const next = document.querySelector("#action-host .btn.primary");
    if (next) next.focus({ preventScroll: true });
  });
}

export function confirmModal({ title, message, confirmLabel = "Confirm", cancelLabel = "Cancel", danger = false, overlay = false }) {
  return new Promise((resolveRaw) => {
    let settled = false;
    const resolve = (v) => { if (!settled) { settled = true; resolveRaw(v); } };
    modal({
      title,
      body: el("p", { class: "muted", text: message }),
      dismissable: true, overlay,
      onClose: () => resolve(false),
      actions: [
        { label: confirmLabel, kind: danger ? "danger" : "primary", onClick: () => { resolve(true); } },
        { label: cancelLabel, kind: "ghost", onClick: () => resolve(false) },
      ],
    });
  });
}

export function promptModal({ title, message, value = "", placeholder = "", multiline = false, confirmLabel = "Save", figure = null }) {
  return new Promise((resolveRaw) => {
    let settled = false;
    const resolve = (v) => { if (!settled) { settled = true; resolveRaw(v); } };
    const input = multiline
      ? el("textarea", { class: "input", rows: 4, placeholder, "aria-label": title || "Your answer", "data-bot": "prompt-input" })
      : el("input", { class: "input", type: "text", placeholder, "aria-label": title || "Your answer", "data-bot": "prompt-input" });
    input.value = value;
    modal({
      title,
      body: el("div", {}, figure, message ? el("p", { class: "muted", text: message }) : null, input),
      onClose: () => resolve(null),
      actions: [
        { label: confirmLabel, onClick: () => resolve(input.value.trim()) },
        { label: "Cancel", kind: "ghost", onClick: () => resolve(null) },
      ],
    });
    setTimeout(() => input.focus(), 30);
  });
}

export function chooseModal({ title, message, options, allowCancel = true, figure = null }) {
  return new Promise((resolve) => {
    // closeModal() fires onClose, so the choice must be recorded before the
    // dialog closes or the cancel path resolves first and the pick is lost.
    let picked = false;
    const settle = (value) => { if (!picked) { picked = true; resolve(value); } };
    const list = el("div", { class: "choice-list" });
    options.forEach((o, oi) => {
      add(list, el("button", {
        class: "choice", type: "button", "data-bot": "choice", "data-bot-index": String(oi), "data-bot-label": o.label,
        onclick: () => { settle(o.value); closeModal(); },
      }, o.art || null,
         el("span", { class: o.art ? "choice-text" : "" },
           el("span", { class: "choice-label", text: o.label }), o.note ? el("span", { class: "choice-note", text: o.note }) : null)));
      if (o.art) list.lastChild.classList.add("with-glyph");
    });
    modal({
      title,
      body: el("div", {}, figure, message ? el("p", { class: "muted", text: message }) : null, list),
      dismissable: allowCancel,
      onClose: () => settle(null),
      actions: allowCancel ? [{ label: "Cancel", kind: "ghost", onClick: () => settle(null) }] : [],
    });
  });
}

/**
 * The faces you rolled on the table, tapped: one row of six drawn faces per die.
 * The dialog closes itself once every die has a face, so entering a roll is as
 * many taps as there are dice and nothing else. Resolves to the faces in order
 * (a number for one die, an array for more), or null if the player cancels.
 */
export function pickDice(label, count = 1) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (v) => { if (!settled) { settled = true; resolve(v); } };
    const chosen = Array(count).fill(null);
    const rows = [];
    const done = () => {
      if (chosen.every((v) => v !== null)) {
        finish(count === 1 ? chosen[0] : chosen.slice());
        closeModal();
      }
    };
    for (let d = 0; d < count; d++) {
      const row = el("div", { class: "dice-pick", role: "radiogroup", "aria-label": count > 1 ? `Die ${d + 1}` : "Your die" });
      for (let f = 1; f <= 6; f++) {
        add(row, el("button", {
          class: "die-choice", type: "button", role: "radio", "aria-checked": "false", "data-bot": "die-face", "data-bot-die": String(d), "data-bot-face": String(f),
          "aria-label": `${f}`, dataset: { face: String(f) },
          onclick: (e) => {
            chosen[d] = f;
            for (const b of row.children) b.setAttribute("aria-checked", b === e.currentTarget ? "true" : "false");
            done();
          },
        }, dieFace(f, "mini still")));
      }
      rows.push(row);
    }
    modal({
      title: count > 1 ? "Enter your dice" : "Enter your die",
      body: el("div", {},
        el("p", { class: "muted", text: count > 1 ? `${label}: tap the ${count} faces you rolled.` : `${label}: tap the face you rolled.` }),
        ...rows),
      onClose: () => finish(null),
      actions: [{ label: "Cancel", kind: "ghost", onClick: () => finish(null) }],
    });
  });
}

let toastTimer = null;
export function showToast(text, kind = "") {
  let host = document.querySelector("#toast");
  if (!host) { host = el("div", { id: "toast", class: "toast", role: "status", "aria-live": "polite" }); document.body.append(host); }
  host.className = `toast show ${kind}`;
  // Imported late: art.js draws with ui.js, so ui.js cannot import it up front.
  host.replaceChildren(el("span", { text }));
  import("./art.js").then(({ glyph }) => { if (host.firstChild && host.lastChild.textContent === text) host.prepend(glyph(kind === "loss" ? "threat" : "drop", 16)); });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { host.className = "toast"; }, 3200);
}

/**
 * A toast that asks for one tap instead of blocking the game: it sits above the
 * tab bar, stays until it is answered or dismissed, and never covers the screen
 * the way a modal does. Used for the update prompt.
 */
let actionToastEl = null;
export function actionToast({ text, actionLabel, onAction, onDismiss, dismissLabel = "Dismiss", mark = "refresh" }) {
  dismissActionToast();
  const act = el("button", {
    class: "btn primary", type: "button",
    onclick: () => { dismissActionToast(); if (onAction) onAction(); },
  }, actionLabel);
  const close = el("button", {
    class: "icon-btn", type: "button", "aria-label": dismissLabel, title: dismissLabel,
    onclick: () => { dismissActionToast(); if (onDismiss) onDismiss(); },
  }, "\u2715");
  const toastText = el("span", { class: "toast-text" }, el("span", { text }));
  import("./art.js").then(({ glyph }) => { if (mark) toastText.prepend(glyph(mark, 18)); });
  actionToastEl = el("div", { class: "toast-action", role: "status", "aria-live": "polite" },
    toastText, act, close);
  document.body.append(actionToastEl);
  return { dismiss: dismissActionToast };
}
export function dismissActionToast() {
  if (actionToastEl) { actionToastEl.remove(); actionToastEl = null; }
}

/** The per-screen "what this does" note: collapsed by default, two to four sentences. */
export function explain(text) {
  const d = el("details", { class: "explain" });
  // The label is the accessible name; the "?" is what is drawn. Zeroing the
  // type instead would have put a 0px label in the app, which is the one thing
  // the size floor exists to stop.
  add(d, el("summary", {}, el("span", { class: "vh", text: "What this screen does" })), el("p", { text }));
  return d;
}

/** Pinned primary action. Returns the bar and its spacer together so neither is forgotten. */
export function actionBar(label, onClick, context) {
  const bar = el("div", { class: "action-bar" },
    el("button", { class: "btn primary big", type: "button", onclick: onClick, "data-bot": "next", "data-bot-label": label },
      el("span", { text: label }), context ? el("span", { class: "action-context", text: context }) : null));
  const spacer = el("div", { class: "action-spacer" });
  return [spacer, bar];
}

export const section = (title, ...children) =>
  el("section", { class: "card" },
    !title ? null : typeof title === "string" ? el("h2", { class: "card-title", text: title }) : el("h2", { class: "card-title" }, title),
    ...children);

export const row = (label, value) =>
  el("div", { class: "row" },
    typeof label === "string" ? el("span", { class: "row-label", text: label }) : el("span", { class: "row-label" }, label),
    el("span", { class: "row-value" }, value));

/** Long values stack, short values sit inline (§6.5). */
export const defRow = (label, value) =>
  el("div", { class: "defrow" }, el("span", { class: "row-label", text: label }), el("div", { class: "defrow-value" }, value));

export const btn = (label, onClick, kind = "ghost", attrs = {}) =>
  el("button", { class: `btn ${kind}`, type: "button", onclick: onClick, ...attrs }, label);

/**
 * A set of options drawn as one control rather than a row of buttons: one
 * border, one moving indicator, and a radiogroup underneath so it is one stop
 * for a keyboard and one announcement for a screen reader.
 */
export function seg(items, current, onPick, label) {
  const group = el("div", { class: "seg", role: "radiogroup", "aria-label": label || null });
  for (const it of items) {
    const on = it.value === current;
    add(group, el("button", {
      class: `seg-opt ${on ? "on" : ""}`.trim(), type: "button", "data-bot": "seg-opt", "data-bot-group": label || "", "data-bot-value": String(it.value),
      role: "radio", "aria-checked": on ? "true" : "false",
      tabindex: on ? "0" : "-1",
      onclick: () => onPick(it.value),
      onkeydown: (e) => {
        const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        const i = items.findIndex((x) => x.value === current);
        onPick(items[(i + dir + items.length) % items.length].value);
      },
    }, it.label));
  }
  return group;
}

/**
 * An invisible test tag for the play bots (data-bot="name", readings as
 * data-bot-*). Tags never change what a player sees or what a control does.
 */
export function botTag(node, name, readings = {}) {
  if (!node) return node;
  node.dataset.bot = name;
  for (const [k, v] of Object.entries(readings)) if (v !== null && v !== undefined) node.setAttribute(`data-bot-${k}`, String(v));
  return node;
}

export const pill = (text, kind = "") => el("span", { class: `pill ${kind}`, text });

const SUIT_PIP = { S: "\u2660", H: "\u2665", D: "\u2666", C: "\u2663" };
/**
 * One playing card, drawn as a card: corner index, suit pip, red suits in rust.
 * `opts.flip` turns it over as it arrives, for the one moment the game turns a
 * card over on purpose — the solve. The map callback passes an index here, so
 * options are read defensively.
 */
export const cardFace = (c, opts) => el("span", {
  class: `pcard ${c.suit === "H" || c.suit === "D" ? "red" : ""}${opts && opts.flip ? " flip" : ""}`,
  "aria-label": `${c.rank} of ${{ S: "spades", H: "hearts", D: "diamonds", C: "clubs" }[c.suit] || "?"}`,
}, el("span", { class: "rank", text: c.rank }), el("span", { class: "pip", text: SUIT_PIP[c.suit] || "?" }));

/** A die face as pips, not a digit. */
const PIPS = {
  1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
};
const pipFace = (n) => {
  const face = el("span", { class: `face f${n}` });
  const on = new Set(PIPS[n] || []);
  for (let i = 0; i < 9; i++) add(face, on.has(i) ? el("i") : el("span"));
  return face;
};
/**
 * A die as a die: six pip faces on a cube that tumbles and lands on the number
 * that was rolled. The number itself is on the wrapper, so a screen reader —
 * or a flattened app, or a player who asked for less motion — reads the result
 * without any of the geometry. CSS does all of it; nothing is imported for it.
 */
export function dieFace(n, kind = "") {
  const die = el("span", { class: `die ${kind}`, role: "img", "aria-label": `${n}` });
  const cube = el("span", { class: "cube", "data-face": String(n), "aria-hidden": "true" });
  for (let f = 1; f <= 6; f++) add(cube, pipFace(f));
  add(die, el("span", { class: "tumble" }, cube));
  return die;
}

/**
 * Back to the top of a long screen. One button for the whole app, shown only
 * once you are far enough down to want it, so it never sits on a short screen.
 */
/**
 * A row that scrolls sideways fades at whichever edge it is actually cutting,
 * and nowhere else: a fade at the start when there is nothing before it reads
 * as a fault rather than as an affordance.
 */
export function edgeFade(node) {
  if (!node) return node;
  const paint = () => {
    const room = node.scrollWidth - node.clientWidth;
    node.classList.toggle("fade-start", room > 1 && node.scrollLeft > 2);
    node.classList.toggle("fade-end", room > 1 && node.scrollLeft < room - 2);
  };
  node.addEventListener("scroll", paint, { passive: true });
  requestAnimationFrame(paint);
  requestAnimationFrame(() => requestAnimationFrame(paint));
  return node;
}

export function installBackToTop() {
  const b = el("button", { class: "to-top", type: "button", "aria-label": "Back to the top",
    onclick: () => window.scrollTo({ top: 0, behavior: "smooth" }) });
  document.body.append(b);
  const paint = () => b.classList.toggle("show", window.scrollY > 900);
  addEventListener("scroll", paint, { passive: true });
  paint();
}

/** Nothing here yet: a drawing of what will be, the sentence, and the way to it. */
export const emptyState = (text, actionLabel, onAction, art = null) =>
  el("div", { class: "empty" }, art, el("p", { text }), actionLabel ? btn(actionLabel, onAction, "primary") : null);

export { clear };

// --- Links between the parts of the app --------------------------------------
/**
 * A link to another part of the app. A real link, not a button that navigates:
 * one tap, the browser's back button returns, and it reads as "this goes
 * somewhere" rather than "this does something".
 */
export const xlink = (route, label) => el("a", { class: "xlink", href: `#/${route}` }, el("span", { text: label }));

/** The rules library entry for a mechanic, named as the library names it. */
export function ruleLink(id) {
  const entry = RULES_LIBRARY.flatMap((g) => g.entries).find((e) => e.id === id);
  return entry ? xlink(`rules?rule=${id}`, `The rule: ${entry.name}`) : null;
}

/**
 * Put links at the foot of the sections they belong to, matched by title. Done
 * once at the end of a screen, so a section's own code is left alone and a link
 * cannot quietly lose the section it belongs to without the guard noticing.
 */
export function attachLinks(host, map) {
  const cards = [...host.querySelectorAll("section.card")];
  for (const [title, links] of Object.entries(map)) {
    const card = cards.find((c) => (c.querySelector(".card-title")?.textContent || "").trim().startsWith(title));
    const kept = links.filter(Boolean);
    if (!card || !kept.length) continue;
    let more = card.querySelector(":scope > details.aside:not(.words-fold)");
    if (!more) { more = el("details", { class: "aside" }, el("summary", {}, el("span", { text: "More" }))); add(card, more); }
    add(more, el("div", { class: "xlinks" }, ...kept));
  }
}

/**
 * The word budget. A section's helper paragraphs fold into one "More" at its
 * foot: the section says what it is with its title and its drawing, and the
 * explanation is a tap away instead of a paragraph in the way.
 */
export function foldHelp(host) {
  for (const card of host.querySelectorAll("section.card")) glossFold(card);
}

/** The game's words a piece of the screen uses, in glossary order. The premise is the case's own
    nouns ("the Rival vanished" is an object off the table), so it is not read for them. */
export function gameWords(node) {
  const copy = node.cloneNode(true);
  // A section's own helper text counts (it is the section talking), its word glosses do not.
  // A closed accordion's rows are not on the screen (the Book's d66 rows would gloss every word
  // that happens to be a location or an object).
  copy.querySelectorAll(".words-fold, .premise, .case-strip, textarea, input, [aria-hidden='true'], .gloss, .acc-body").forEach((e) => e.remove());
  // Text node by text node, with a space between: "Obligation" in a row label and the value after it
  // are two words, not "ObligationCare".
  const parts = [], lines = new Map(), walk = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    parts.push(n.nodeValue);
    const k = n.parentElement && n.parentElement.closest("p,li,h1,h2,h3,h4,label,small,summary,td,button,div");
    lines.set(k, `${lines.get(k) || ""} ${n.nodeValue}`);
  }
  const text = parts.join(" ");
  const said = [...lines.values()].map((l) => l.replace(/\s+/g, " ").trim()).filter((l) => l.split(" ").length > 5);
  return GLOSSARY.filter((g) => new RegExp(`(^|[^\\w])${g.word}s?([^\\w]|$)`, "i").test(text)
    // A word the section already defines where it uses it ("danger — how close…", "the truth
    // (what really happened)") needs no second line.
    && !said.some((l) => new RegExp(`${g.word}s?\\b[^.]{0,30}(\\bis\\b|\\bare\\b|means|:|=|—|\\()`, "i").test(l)));
}
const glossLine = (g) => el("p", { class: "small muted gloss" }, el("b", { text: g.word[0].toUpperCase() + g.word.slice(1) }), ` — ${g.say}.`);
const wordList = (ws) => ws.length < 3 ? ws.join(" and ") : `${ws.slice(0, -1).join(", ")} and ${ws[ws.length - 1]}`;

/**
 * The word budget, and the words. A section's helper paragraphs fold into one "More" at its foot,
 * and so does the meaning of every game word the section uses: the fold names those words
 * ("More · what danger and clock mean"), so someone who has never read the book sees that the
 * meaning is one tap away, without a paragraph in the way. `into` is where the fold goes (a card's
 * body); without it the fold goes before the first helper paragraph, or at the section's foot.
 */
export function glossFold(card, into) {
  const notes = [...card.querySelectorAll(":scope > p.small.muted:not(.gloss)")];
  const words = gameWords(card);
  if (notes.length) {
    let more = card.querySelector(":scope > details.aside:not(.words-fold)");
    if (!more) { more = el("details", { class: "aside" }, el("summary", {}, el("span", { text: "More" }))); notes[0].before(more); }
    for (const p of notes) add(more, p);
  }
  // The words fold sits under the section's title, where someone new looks first, and names the
  // words it explains; the section's own More stays at its foot.
  if (words.length && !card.querySelector(".words-fold")) {
    const fold = el("details", { class: "aside words-fold" },
      el("summary", {}, el("span", { text: `What ${wordList(words.map((g) => g.word))} mean${words.length === 1 ? "s" : ""}` })),
      ...words.map(glossLine));
    const head = card.querySelector(":scope > .card-title, :scope > .modal-head, :scope > h2");
    if (into) into.prepend(fold); else if (head) head.after(fold); else card.prepend(fold);
  }
}

/** The Book is reading matter: a section there says what its game words mean outright. */
export function glossOpen(card) {
  const words = gameWords(card);
  if (!words.length) return;
  const head = card.querySelector(":scope > .card-title, :scope > h2");
  const box = el("div", { class: "glosses" }, ...words.map(glossLine));
  if (head) head.after(box); else card.prepend(box);
}
