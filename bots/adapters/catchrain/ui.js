/* Caught in the Rain — the UI checks (npx play-bots ui): every main screen, opened through the
   screen as a person would (taps on what is drawn there), pictured in the app's own night and day
   themes, on a phone and a desktop, then on odd screens (the widest iPhone among them) and with longer text.
   Approved pictures live in bots/approved/ui/ (committed); approve only what someone has looked at. */
const RB = require("./rulebook");

// Click what a person would tap, by the selector of the drawn thing (a desk object, a tab, a link).
const click = async (u, css) => {
  const ok = await u.eval((s) => { const e = [...document.querySelectorAll(s)].find((x) => x.getClientRects().length); if (!e) return false; e.click(); return true; }, css);
  if (!ok) throw new Error(`Nothing to tap at ${css}`);
  await u.wait(450);
};
const tab = (u, route) => click(u, `#tab-bar a.tab[href="#/${route}"]`);
const settle = (u) => u.wait(500);

// The first scene, its investigation die set: 1 is quiet (discovery, no threat), 4 brings a threat.
async function investigate(u, die = 1) {
  await u.dice([[6, die]]);
  await u.tap("next");
  await u.waitFor("dialog", null, 3000);
}
async function intoScene(u, die = 1) {
  await investigate(u, die);
  await u.tap("dialog-action", { index: 0 });   // Set the scene
  await settle(u);
}
// A test with the dice set: Power, 1 + 5 (+ the attribute), consequence die 4.
async function toResult(u) {
  await intoScene(u, 1);
  await u.dice([[6, 1], [6, 5], [6, 4]]);
  await u.tap("next");
  await u.waitFor("choice", null, 3000);
  await u.tap("choice", { index: 0 });
  for (let i = 0; i < 10 && !(await u.has("test-result")); i++) { await u.wait(200); if (await u.has("prompt-input")) await u.tap("dialog-action", { index: 0 }); else if (!(await u.has("test-result")) && await u.has("dialog-action")) await u.tap("dialog-action", { index: 0 }); }
  await settle(u);
}

// The story picks a phrasing for each beat from Date.now() (presentation only, CLAUDE.md §3 "The
// Story"); the pictures' clock moves on in real time, so these screens hold the clock still.
const STILL = "(() => { const t = 1767268800000; Date.now = () => t; })();";

const theme = (t) => `(() => { try { const k = "citr:v1:settings"; const s = JSON.parse(localStorage.getItem(k) || "{}"); s.theme = "${t}"; s.depth = false; localStorage.setItem(k, JSON.stringify(s)); } catch (_) {} })();`;

module.exports = {
  mode: "solo",
  format: "jpeg",
  // The app's own theme setting decides the look (night is its default); the system scheme
  // only matters on "system", so each theme sets both.
  themes: { night: { colorScheme: "dark", init: theme("dark") }, day: { colorScheme: "light", init: theme("light") } },
  // One case dealt through the screen; its saved data is loaded before every screen below.
  setup: RB.setup,
  screens: [
    { name: "first run", storage: false, open: async (u) => settle(u) },
    { name: "deal card", storage: false, open: async (u) => { await u.tap("next"); await u.waitFor("dialog", null, 3000); await settle(u); await u.eval(() => window.scrollTo(0, 0)); await u.wait(300); } },
    { name: "table", open: settle },
    { name: "investigation roll", open: async (u) => { await investigate(u, 4); await settle(u); } },
    { name: "scene, a threat in the way", open: (u) => intoScene(u, 4), init: STILL },
    { name: "approach chooser (before the roll)", open: async (u) => { await intoScene(u, 1); await u.tap("next"); await u.waitFor("choice", null, 3000); await settle(u); } },
    { name: "test result (after the roll)", open: toResult },
    { name: "story after a roll", init: STILL, open: async (u) => { await toResult(u); for (let i = 0; i < 6 && await u.has("dialog-action"); i++) await u.tap("dialog-action", { index: 0 }); await settle(u); } },
    { name: "danger rule sheet", open: async (u) => { await click(u, "button[aria-label^='Danger']"); } },
    { name: "guide, opened", open: async (u) => { await click(u, ".coach-toggle"); } },
    { name: "investigator, front", open: async (u) => { await click(u, "a.desk-item[href='#/sheet']"); } },
    { name: "investigator, back", open: async (u) => { await click(u, "a.desk-item[href='#/sheet']"); await click(u, ".inv-flip-btn"); } },
    { name: "clues", open: async (u) => { await click(u, "a.desk-item[href='#/clues']"); } },
    { name: "mystery sheet", open: async (u) => { await click(u, "a.case-strip"); } },
    { name: "solve", open: async (u) => { await u.tap("resolve"); await u.waitFor("dialog", null, 3000); await u.tap("dialog-action", { index: 0 }); await settle(u); } },
    { name: "notebook", open: async (u) => { await tab(u, "journal"); } },
    { name: "book: rules", open: async (u) => { await tab(u, "rules"); } },
    { name: "book: tables", open: async (u) => { await tab(u, "rules"); await click(u, ".book-switch [data-bot-value='tables']"); } },
    { name: "book: oracles", open: async (u) => { await tab(u, "rules"); await click(u, ".book-switch [data-bot-value='oracle']"); } },
    { name: "settings", open: async (u) => { await click(u, "#settings-btn"); } },
  ],
  // The four odd screens play-bots looks at by default, plus the widest iPhones (430) and a small
  // tablet held upright (600): v29's scene tiles went three across at 430 and nothing here was that
  // wide, so the spill reached a phone before it reached a check.
  odd: {
    small: { width: 320, height: 568 }, landscape: { width: 844, height: 390 }, tablet: { width: 820, height: 1180 },
    "large text": { width: 390, height: 844, fontScale: 2 },
    "big phone": { width: 430, height: 932 }, "small tablet": { width: 600, height: 960 },
  },
  accept: [],
};
