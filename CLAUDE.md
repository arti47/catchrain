# Caught in the Rain — player app: canonical spec

A personal play aid for *Caught in the Rain* (Nicholas Robinia, The Ravensridge
Emporium, 2025), built from the owner's own copy. This file is the project's
living spec: **every code change updates it in the same change.**

Source of record: a full text transcription of the rulebook supplied at project
start. Precedence: page images > the printed sheets > the transcript > any
summary. The transcript's d66 tables each carry their own index (`41 Morgue`),
so no table was de-interleaved and nothing is blocked.

## 1. What this is

| | |
|---|---|
| Game | *Caught in the Rain* — core rules, all four chapters |
| Audience | The solo player at the table |
| Platforms | One installable PWA: phone first, browser and desktop the same build |
| Core job | Investigator + mystery creation, the scene loop, the card engine, the solve |
| Backend | None. Everything is local JSON in `localStorage`, exportable in one tap |
| Theme | Warm paper by day, wet asphalt by night. Serif for anything the player reads as fiction, sans for the machinery; amber = danger, blue = truth, rust = loss, green = settled. Light + dark, system default |

### 1.1 Product decisions

These were taken as the template's defaults for a solo game and are recorded so
later work does not re-open them.

1. **Usage mode — single device, local only.** There is no sync phase and no
   Firebase. Chapter 3's co-op rules ship in full, as a party sharing one device
   (or one device passed around): the party, the round structure, threat
   attachment and the harsher consequences table. What is *not* built is
   networked multiplayer — a device each, syncing.
2. **Seat — the player.** There is no GM in this game, so there is no GM screen.
   Every table in the book is player-facing and lives in the Tables tab.
3. **Dice — digital by default, manual entry available.** `crypto.getRandomValues`
   with rejection sampling; a Settings toggle switches to tapping the faces you
   rolled on the table — six drawn faces per die, nothing typed, and the dialog
   closes on the last one. There is no push economy, so manual entry is single-stage.
4. **Expansions — none supplied.**
5. **Device — phone first**, comfortable at 320px, centred to 720px on a desktop.
6. **Theme — night by default**, with an in-app override (light, night, system) and a
   text-size control. The game is played late and in the rain; the case reads best on
   wet asphalt.
7. **Many careers, not one.** The book's career rules make multiple mysteries a
   published rule, so the career list is in the schema from day one.
8. **No sound and no haptics.** Taken deliberately rather than by omission: this
   is played in one hand, often late, often beside someone asleep, and the dice
   are already drawn as pips on the result card. The roll is a thing you read,
   not a thing you hear.
9. **No portraits.** Never in the schema, and dropped rather than left as a
   field with no UI. An investigator here is three numbers, a trait, an
   obligation and a keyword; a face would be the only thing on the sheet the
   game never asks about.
10. **Homebrew: yours to write, never mixed into the tables.** You may write
    your own clue descriptions, obligations, keywords, traits, motivations and
    cast entries, and each is stored on your own career. What you cannot do is
    add rows to the extracted d66 tables — those stay proofread-able against
    the book, and anything the app invents lives in `data-house.js` (§4).
11. **Depth, drawn — not a 3D engine.** The dice, cards, dial and rain get real
    perspective, but out of CSS transforms, because a WebGL library would be the
    app's first dependency, its first build step and a megabyte in a cache that
    has to survive on a phone with no signal — against §3's no-build rule and
    decision 5's 320px floor. What a canvas would buy over this is a table
    surface nobody plays on: the game is read, not watched. The depth that is
    there is one setting away from off, and already off for anyone whose device
    asks for less motion.
12. **The zoom stays locked.** `user-scalable=no, maximum-scale=1` fails WCAG
    1.4.4 and is kept anyway, deliberately: the app is played one-handed over a
    scene that takes minutes, and a stray pinch rescaling the page mid-roll
    costs more than the zoom buys. The text-size control (90–130%) is the
    answer instead, and it is in Settings rather than behind a gesture. iOS has
    ignored the attribute since iOS 10, so this is a decision about Android and
    desktop only.

### 1.2 Template scope deliberately omitted

Recorded so a later pass does not rediscover the same non-decision.

| Omitted | Why |
|---|---|
| Bestiary / NPC compendium | The game has no stat blocks. A threat is a d66 word plus a level of 1–3. |
| Combat tracker | There is no combat. Acting against a threat is an ordinary attribute test. |
| Powers / spell automation | No such subsystem. |
| Inventory, encumbrance, wealth | No carrying model at all. Keywords are the nearest thing and are their own system. |
| Pregens | The book publishes none. |
| Group entity | Co-op play shares a mystery, not a party-level entity with its own stats. |
| GM screen, GM tables | No GM role exists. |
| Firebase, campaigns, join codes | See decision 1: co-op is played around one device, not across several. |

## 2. System Profile

**Family:** solo narrative / investigation. 2d6 + attribute, tiered outcomes
(PbtA-shaped), but the *state* of the game is a deck of cards. Dense in Lookup,
Permission, Cost and Threshold; it has **no Opposed rule and no Future-cost rule**.

**2.1 Resolution.** 2d6 + attribute (0–3). 1–6 failure: gain a keyword, suffer
consequences. 7–9 success at a cost: suffer consequences. 10+ success: gain a
bonus clue. Doubles add a random event. A total below the current danger adds a
level 1 threat and halves danger, rounded up. No push economy, no crit table.
The investigation roll is separate: 1d6 + danger.

**2.2 Opposed tests.** None. Threats never roll against the investigator; they
roll on the consequences table.

**2.3 Meta-currencies.** *Danger* (per mystery, starts 0, no cap, +1 per stage
completed, halved on a sub-danger roll, halved again between mysteries in a
career, doubled by a joker with no eligible clue set). *Keywords* (one use,
struck; signature keywords recharge on a rest). *Experience* (career only).

**2.3a Lose conditions.** `total < danger` → a new threat. `fatigue = 5` →
strike the highest unstruck attribute. `consequence ≥ 9` → the mystery ends.
`clue deck empty` → the mystery ends. All four sit in the persistent header.

**2.4 Attributes.** Power, Insight, Method; 2 / 1 / 0 at creation, maximum 3 by
career advancement.

**2.5 Derived stats.** Almost none, and that is load-bearing: five fatigue
boxes, four clock segments, a threat is removed at marks = level. Nothing else
is computed.

**2.6 Skills.** None. The trait and the keywords do that work in fiction.

**2.7 Creation.** Investigator: attribute array, one obligation, one signature
keyword, name and trait. Mystery (a second wizard): genre, difficulty, location,
object, treachery (+ a second object on treacheries 61–66), motivation.

**2.9 Conditions.** No condition list. The equivalents are *strikes* — on
attributes (until a rest), keywords (permanently, unless signature) and
obligations (until the day turns) — plus the fatigue track.

**2.10 Health and death.** No hit points, no death. The fatigue track converts
into attribute strikes; the terminal procedure is the solve, which gets the
guided UI the template reserves for a death procedure.

**2.11 Rest.** Clear 1d6 fatigue right to left, clear all attribute strikes,
recharge signature keywords, discard one clue-deck card.

**2.12 Lifecycle.** Scene → one clock segment. Four segments = a day. The day
boundary marks a fatigue per unstruck obligation, clears the clock and the
obligation strikes, and generates a random event resolved with an attribute
test. Between mysteries (career): reset both decks, set aside three new truth
cards, halve danger.

**2.13 Progress tasks.** Investigation stages and threat mark tracks.

**2.14 Abilities.** The three keyword actions, all of them `rule`-kind: re-roll a
resolved test keeping either outcome, search deck or discard to strengthen a
clue, remove a threat outright.

**2.15 Advancement.** Career only: 1 experience per correct guess plus the
difficulty bonus (hard +3, standard +2, easy 0, trivial −1). Six benefits at
1–6 points; two of them force a new obligation, and taking one voluntarily
between mysteries pays 2.

**2.16 Inventory.** None.

**2.17 Combat.** None. Threats act after every attribute test they were not
acted against, rolling 1d6 + level on the consequences table. A threat
introduced by a test does not act on that same test. In co-op a threat is
attached to an investigator and its consequences land on them; acting against
it re-attaches it to whoever acted.

**2.17a Co-op turns (Ch.3).** A career holds a party. An investigation or truth
scene is played by everybody; any other scene is taken separately, one each, and
the clock is marked only once every investigator has had a scene — then for all
of them together. The day boundary charges each investigator for their own
neglected obligations. The consequences table is the co-op one: danger +3 with
no threat present, and two discards.

**2.18 Bestiary.** None — see §1.2.

**2.20 Solo.** The whole game. Not a toggle. The chapter's *guidance* is treated
as content, not prose: the two scene-framing questions open every scene with an
oracle to hand, and the ways of keeping a record sit on the journal screen.

**2.22 Safety tools.** **The book supplies none.** The app adds a content
filter as a labelled house aid (§4).

### 2.3 Rule-shape census

Lookup ≈39 · Permission ≈10 · Cost ≈8 · Threshold ≈7 · Gate/Blocker ≈6 ·
Compulsion ≈5 · Conversion ≈4 · Exception ≈4 · Cascade 3 · Escalation 3 ·
Once-per-X 3 · Modifier 3 · Substitution 1 · **Opposed 0 · Future-cost 0**.

What that means for this app: it is judged on **prompting and deck integrity**,
not arithmetic. The riskiest shapes here are Permission (ten places the book
says *you may*), Conversion (clue set → truth, fatigue → strike, threat →
rival) and Exception (four asymmetric draw rules that look alike and are not).

### 2.4 Ambiguity rulings

| id | Point | Ruling |
|---|---|---|
| A1 | Does entering the escape stage cost +1 danger? | Yes. +1 on every successful stage transition; completing escape costs nothing further. (Flowchart p.26 and the worked example.) |
| A2 | Ties when striking "your highest unstruck attribute" | The player chooses. |
| A3 | ~~Does the 10+ bonus clue apply outside investigation scenes?~~ **Not an ambiguity.** | The book says it outright: "You also get an extra clue each time you roll 10+ on **any attribute test in any scene**" (Ch.2, Gaining clues). Listed here in error; kept so the id is not reused. |
| A4 | Does the sub-danger check use the raw 2d6 or the total? | The total, attribute included ("Sum less than Danger"). |
| A5 | Do threats persist between investigation scenes? | No. They clear at scene end; with the rivals rule, one may be kept as a rival. |
| A6 | A joker drawn *while discarding* | Resolve the false lead, then the replacement card is consumed by the instruction that caused the draw: a discard stays a discard. |
| A7 | A truth scene with fewer truth cards left than the set has | Reveal what remains; the set still counts as established. |
| A8 | ~~Red herrings~~ **Not an ambiguity.** | The book states the duplicate check and its effect: "If there are two copies of a card, it's a red herring! If one of your guesses was a red herring, that guess is considered incorrect" (Ch.3, Red herrings). Listed here in error. |
| A9 | "Easy / Trivial: reveal N truth cards" | Reveal = remove from the truth deck and show it permanently, exactly as a truth scene does. |
| A10 | Does a rest clear ordinary keyword strikes? | No. Attributes and signature keywords only. |
| A11 | The yes/no oracle is 1d6, but the worked example rolls 2d6 against it | The table wins; the example is treated as an erratum and the app rolls 1d6. |
| A12 | *Which* threat rises when a consequence raises a level and several are present | The least advanced one, so the scene escalates broadly rather than spiking one threat to 3. The book does not say. |
| A21 | "Bring in your current investigators" — copy or move? (The book itself supplies the rest: "assuming they are not already in the middle of another mystery".) | The app copies them into the party rather than moving them, so no other career is left without its investigator or its history. The copy is independent from then on, and an investigator whose own career has an unsolved mystery cannot be brought in at all. |
| A17 | A filled fatigue track inside a co-op investigation | The forced escape applies to the scene, so the whole party leaves. The rule is written for one investigator's scene, and in co-op the scene is shared. |
| A18 | How many scenes an investigator takes in one round | One. A shared investigation or truth scene counts as that round's scene for everyone in it. |
| A19 | ~~Whose clock advances, and when~~ **Mostly stated.** | The book says "Once all scenes are finished, all investigators mark a segment on their clock" (Ch.3, Game turns). Ours is only the day-turn reading that follows from it: The day turns when all the clocks are full, and each investigator marks fatigue for their own unstruck obligations. |
| A20 | Who earns a mystery's experience in co-op | Every investigator in the party, at the full amount. The book gives experience for solving the mystery, and they solved it together. |
| A16 | "Reduce the danger by half (rounded up)" between mysteries | The next mystery starts at `ceil(danger / 2)`. The book uses the same words for the in-play halving, so the two read alike; the stricter reading, where the *reduction* rounds up, is the one rejected. |
| A15 | How much of a manual-dice session the app rolls | Every resolution roll is entered by tapping its faces (tests, investigation roll, consequences, threats, rest); d66 table lookups stay digital, since the app is rolling those on the player's behalf rather than resolving an action. |
| A13 | A rival roll landing on a blank slot | Introduce an ordinary new threat. The book offers "choose a rival or create a new one"; the app takes the second. |
| A22 | Every attribute struck inside a scene | They leave empty-handed. The book ends a scene only on a successful test, and the rest it prescribes is itself a scene, so without a door there the session has nowhere to go. "Nothing left to try" offers **Leave the scene**: it ends where it stands, no clue and no stage cleared, and the picker comes back. |
| A23 | The consequences table says a 9+ ends the game; the solve chapter says "You roll **10+** on the consequences table" | 9+. Two places say 9 (the table itself and the Quick rules summary) against one that says 10, and the table is where the rule is applied. |
| A24 | The day boundary: the chapter says "clear all marks on the clock and all strikes on **any obligations**"; the Quick rules say "clear all marks and strikes **other than fatigue**" | The chapter. The Quick rules are a one-page summary and would otherwise clear attribute and keyword strikes for free every day, which is what rest scenes are for. |
| A25 | Which two tables a two-word subject oracle uses. Ch.4 instructs "roll 1d66 on the **first two tables**. If you want more detail, roll on the third as well" — the tables are printed Action, Descriptor, Focus, and Ch.4's own example reads "'confront', 'old', 'gadget' from the action, descriptor and focus oracles **respectively**". But the Ch.2 worked example rolls "the **action and focus** tables" for two words. | Action + descriptor, with focus as the optional third. The instruction and the example inside the oracle chapter agree with each other; the outlier is the same worked-example passage that also rolls 2d6 against a 1d6 oracle (A11), and the same precedent applies: the table and its instruction win. Two words then read as a verb and an adjective, which is a prompt, rather than a verb and a noun, which is closer to an answer. |
| A14 | Danger for the stage that ends the scene | Danger is paid for moving to a stage, not for finishing one, so taking the clue with no threat present costs nothing. The flowchart puts +1 only on the arrows between stages, and the worked example charges it on each move. |

Three asymmetries the engine branches on everywhere, stated once: a clue card
matching an **established truth** is discarded **and replaced**; a card matching
a **false lead** is discarded with **no replacement**; a joker with **no
eligible clue set** doubles danger instead of burning one.

## 3. Architecture

No build step. Vanilla ES modules loaded by the browser. Installable PWA with a
versioned app-shell cache and network-first navigation. Storage is plain JSON in
`localStorage` under `citr:v1` (settings under `citr:v1:settings`), exportable
and re-importable in one tap. Dice come from `crypto.getRandomValues` with
rejection sampling, never `Math.random`. No native `alert`/`confirm`/`prompt`.

**Two clean slates, both irreversible and both confirmed by naming the loss:**
*Put down this case* drops the mystery, its decks, clue sets, threats and scene
while keeping the investigators, journal, history, rivals and experience (no
danger carries over, because the case was never closed). *Erase everything*
removes every career and resets the settings, behind two confirmations.

**Re-rendering keeps your place.** Rolling in the middle of a long scene
re-renders the screen you are on; the router restores the scroll position when
the route has not changed, so a roll never throws you back to the top. A screen
that got shorter clamps to its new bottom.

**The app has to be playable by someone who has not read the book.** That is a
requirement, not a courtesy: this is a personal aid built from one copy of a
rulebook, and the person using it will not reread it. So the sequence of play is
not left in a tutorial — `src/coach.js` derives the next step from live state
and puts it above every screen in one sentence, with what it costs and a **Why?**
that explains the moment you are actually in. It names the real control rather
than growing a duplicate of it, so one button still does one thing. A blank app
offers **Start playing**, which rolls an investigator and a case through the same
paths the wizards use and drops you into the first scene. The claim is checked
the only way it can be: `npm run playtest -- --guided` plays a whole session from
a blank app to a closed case pressing nothing but what the guide names.

**The look is part of the rules.** Headings, the premise sentence, clue
descriptions and card faces are set in a serif; labels, numbers and controls in
sans, with tabular figures. Colour is spent only on meaning. The screens carry
one texture (a fixed vignette, plus rain streaks at night that actually fall),
cards are hairline-bordered panels rather than stacked boxes, and the five things
the game draws — dice, playing cards, the clock, the fatigue track, the tab icons
— are drawn as themselves rather than typed as glyphs. **And they have depth:** a
die is a cube of six pip faces that tumbles and lands on the number rolled, the
solve turns its three cards over, the clock is a disc rather than a diagram, and
the fatigue boxes sit in a well. All of it is CSS transforms and gradients —
nothing is imported for it, nothing is downloaded, and the lighting is achromatic
so the colour budget still goes to meaning. `Settings.depth` flattens the lot in
one attribute, and a device that asks for less motion gets it without asking.
The panels are surfaces rather than fills — grain by day, and by night they stop
just short of opaque so the rain behind them carries on instead of ending at an
edge — dialogs and screens arrive rather than appear, and the same one setting
stops all of it. `npm run shots` renders every main screen in both themes for
eyes-on review.

**State is drawn as the thing it is.** `src/art.js` holds every drawing that is
not a die, a card face or the clock, in one hand: ink line art on the tab
icons' grid and stroke weight, colour only where it already means something,
no people (decision 9), no image files. A *data graphic* shows state the game
turns on and says it in words on its aria-label: the twelve face cards as the
deduction they are (ruled out struck, unseen face down, leading the case board),
the decks as stacks as thick as what is left, a threat's marks as boxes to fill
and its level as a meter, danger on a gauge banded the way the app reads it,
every roll on a strip of the totals it could make with the danger it had to
clear, each consequence on its own strip with the 9 that ends the case, the
yes/no on a die and its bands, a closed case as three marks, a rival's slot as
the die it returns on, and the stages as the book's own flowchart. The dialogs
draw what they announce: the investigation roll's die on its strip, the rest's
die and the boxes it empties, a truth scene's cards turning over, the joker,
the doubles, the re-roll's two pairs, the keyword you came away with as a tag.
An attribute is its value out of three pips, a benefit's cost is pips lit to
what you hold, oracle words are tiles, and every d66 index is the two dice that
land on it — CSS pips, with the numeral still in the text for find and for a
screen reader. **The solve is picked from its own cards:** the twelve face cards
are the picker, tap to name, tap again to take back, ruled-out cards struck but
still pickable — which also makes three guesses of one card impossible. A *glyph* or
*illustration* is aria-hidden: the four scene types, the signature seal, the
dawn at the day's turn, a mark on each day and each scene of the story, the
tutorial's ten steps as a route, theme and depth options, keywords as tags and
obligations under their roof, the empty states, the first screen's rain on a
window, the launch icon before the first render, and the problem dressed as a
case file. **Nothing is typed that can be drawn:** the header's undo and theme
buttons (the theme shows the one you are on), the guide's arrow, the accordion's
chevron, a mark on every toast, every switch, every rules section and every table,
and the four stages each carry their own glyph inside the flowchart's node. **One
piece of state, one drawing, wherever it appears:** a rival is the flat die it
returns on (on Home, the mystery sheet and a returning threat), a threat is its
eye, level meter and mark boxes, the decks are stacks (in the numbers too), a
false lead is its rank torn across. The wizards draw as you choose: an index
card of the investigator filling in, attributes as pips, genres with their
watermark's glyph, a difficulty as the truth deck it builds, blanks where nothing
is rolled yet and the two dice under what was. The reveal stamps each card named
or missed; closed cases sit in their folders with the date on the tab; the
oracles show where an answer will land before one is asked; the roll log leads
with its dice and the face distribution is six bars over six faces; people and
places are index cards. **Every number in the bar is a button:** a tap opens
that number drawn large with the rules library's own words about it, read from
`library.js` rather than retyped, and a way through to the full entry. Truths
fill a card with the truth blue; each drawing sits beside its number over the
label, so five cells fit a 360px phone. **The result dialog reads at a glance:**
the outcome stamped, every event line marked with what it is about, each
consequence's strip under its own line, and the buttons pinned while the list
scrolls. The attribute chooser draws each approach as its pips and its odds —
failure, cost and success in proportion, the share under the current danger
hatched — with the percentages on the label only. A new clue's prompts are
tiles; Why? draws each ending as how near it is. The card back is the icon's rain on card stock; the tab you are on is
drawn filled. The case's genre sits faintly behind every screen while it is
open, at 5% by day and 7% by night, thinning out toward the top. What just changed moves once — a card
drawn off the deck in the clue dialog, a fatigue box stamped in, a clock
segment sweeping in, danger counting to its new value — and a re-render of an
unchanged screen moves nothing; all of it rides `Settings.depth`.

**The floor under the look.** Colour that carries meaning is spent on meaning
only, so the title bar is an ink drop rather than a lit amber dot. Every piece
of text the app draws clears 4.5:1 against what it is actually drawn on — 3:1 at
display sizes — and 11px, in both themes; `--ink-3`, which carries the small
labels, is tuned against the darkest light surface it sits on (`--panel-2`), not
the lightest, and `--ink-2` steps down with it so the two stay distinguishable.
The values are measured in the browser against the rendered surfaces: the first
hand-computed value was off by half a point, and the sweep is what caught it. The floors are enforced by `tests/floors.mjs`, which walks every
rendered text node on every route in both themes rather than checking a list of
selectors, because each list this project has kept by hand has gone stale.
**Drawn objects are exempt, by name:** a playing card's corner index and suit
pip are the card at the size a card is drawn, and the rank is on its
aria-label; die pips carry no text. A control that cannot be pressed right now is exempt
too, as WCAG 1.4.3 exempts it: drawing it quieter is what it is for. Nothing
else is. Nothing load-bearing is
drawn under 11px; a struck attribute or keyword
is marked rather than faded, because transparency over muted ink is how a state
ends up under the floor; and body copy is the size of the fields you type into.
A forced theme re-declares `color-scheme` and repaints the `theme-color` meta,
or the browser’s own chrome stays on the system setting. The frame answers the
notch at the top as well as the bottom: a home-screen install starts the
document at the top of the screen, so `.app-header` takes `env(safe-area-inset-top)`
and everything sticky under it allows for the same.

**Every part that shows another part's state leads there.** One table in
`router.js` (`LINKS`) puts links inside the **More** of the sections they belong to,
applied after every render: a section that automates a rule links to it in the
library, and a section that only shows state another screen owns links to that
screen (the mystery sheet to Clues, Play and Home; Home's problem to the sheet;
Play's keywords to the investigator). Every rules entry links back to the screen
that does it (`RULE_HOMES`), each tutorial step to its screen, and every oracle line
in the story to the Oracles. They are real links
(`ui.xlink`), so the back button returns. Navigation only: no link changes state.

**A finger's double tap is one intent.** When a tap changes the screen (a card
closes, a drawer opens), a second touch on the same spot within 300ms lands on
whatever is now under it — a barred scene tile, the drawer's way back — so
`main.js` swallows it. Only for touch and pen: a mouse's quick clicks are meant,
and a second tap on a screen that did not change (a die face, a stepper) still
goes through. **The phone's largest text is a layout, not an overflow:** the
desk, the scene tiles and the pen's buttons sit on rem-sized auto-fit tracks, so
at 200% they wrap two by two (or one by one) instead of widening the page, the
title keeps to one line, and `--tabbar` is measured from the tab bar like
`--dock`, so nothing that clears the bar can slide under a bar that grew. A card in the page that is taller than the screen pins its buttons above the tab bar, not under it; an opened dice chip takes a line of its own instead of squeezing the sentence beside it to a word a line; a row choice (an approach with its pips and odds) puts its words under its drawing when they no longer fit beside it; and a threat's name wraps above its level and marks. The four scene tiles are two across on every width from a 320px phone to a desktop (one across only at large text), each name shrinking to its tile rather than breaking mid-word; the genre switch is four across, two by two or one per row, never three and a stray; at 200% the wizard's index card, a sheet row's label and value, Home's attribute tiles and the Book switch wrap instead of widening the page. **The keyboard gets the same path as a finger:** a card that opens takes the focus to its first button, so Enter alone goes from Start playing to a roll's result.
**Headings follow the outline** (h1 → h2 → h3) for a screen reader — card
titles, story chapters and the Book's labels are h2, a rule sheet's entries h3
— each keeping the look it had. The dock comes before the screen in the
document, so the Next button is near the top of the reading order; it is fixed,
so nothing moves on screen. The title link is a full 44px target, and **Undo**
says so in a word next to its arrow.

**One primary per screen, and one control per set of options.** Blue means the
thing the screen is asking you to do — on the scene picker, the scene the guide
recommends, so the screen never makes two suggestions at once; an option you have picked is marked, not
painted as an action (`ui.seg`, a radiogroup; `.btn.chosen` for the rest).
Feature flags are switches whose whole row is the target. A row that scrolls
sideways fades only the edge it is actually cutting (`ui.edgeFade`).

**The Table and the Moment.** Three tabs — **Table** (play), **Notebook**
(every case, kept as its story) and **Book** (rules, tables and oracles behind one
three-way switch) — and Settings behind a gear in the header. Everything else
is a *drawer* off the Table: the case, the investigator, the clues, the mystery
sheet, the solve and both wizards open from something on the Table and carry a
**‹ Table** link back (`a.drawer-back`); Careers and the tutorial open from the
Book and lead back to it. There are no sub-tab bars. The Table itself is a
slim *desk* riding at the top over a case strip (the genre's glyph, the case
number and the premise, leading to the mystery sheet) and the story below it —
the desk is four objects — the investigator, the clue deck,
the clock and danger — each a tap into its drawer or its rule; the numbers bar
is left off the Table, because the desk is the numbers, and everywhere else it
is drawings with figures and no words. The scene picker is four tiles at the
foot of the story, the recommended one marked. A roll and a scene opening are
cards in the page with the outcome set as one large word and events dealt in
like cards; the day's turn and the solve are **Moments** that take the whole
screen, the dawn on its own tone and the reveal on black. The investigator is a card that turns over
(attributes and fatigue on the front, keywords and obligations on the back);
clue sets are pinned to a corkboard.

**The Story: the scene is the journal.** Playing and writing were two places —
the Table pressed buttons and the Notebook kept a log of them — so the record
was paperwork done after the game rather than the game itself. Now the Table
tells the case as it is played (`src/story.js`). Every roll, consequence, clue,
threat and event the engine produces is written into the journal as a *beat*:
the entry's `text` stays the exact mechanical line it always was, and its
`meta` carries a short sentence built from the case's own nouns (`meta.prose`),
whether it is a beat worth writing under (`meta.major`), the dice as a small
chip (`meta.chip`, a tap shows the arithmetic) and a two-word oracle prompt
(`meta.prompt`, action + descriptor as A25 reads it). The sentences are
presentation only: every figure in them is read off the event, and none of them
states a rule. Under each beat of the scene in play is a faint **Add a line…**
seeded with that prompt; it saves as you type (`Store.setLine`, no undo step, no
redraw) and an undo of a later roll keeps it. Older chapters show what was
written and open a line on a tap. Each scene opens a chapter with its mark and
day, and ends with the clock; the book's two questions are the scene's opening
beat, the oracle's words already on the table as tiles to use or throw again
(`scene.frameWords`), and the answer is the scene's first paragraph. The pen at
the foot keeps your own line, asks the oracle or a yes/no, and lands each in the
story; its Keep, like Set the scene, waits until there is something to keep. A
long case is told from its last three scenes, with **Earlier in the case** a tap
above them. Arriving at the Table, or when something new has been told, the
page puts the foot of the story two fifths of the way down the screen — the
latest beats above, the stage rail and the scene below. **Dialogs on the Table are cards in the page:** `ui.modal` renders into
`#live` — a node that outlives a re-render, put back at the foot of the story
each time — still `.modal-overlay` so every flow and harness finds it, while the
Next button and the foot step aside. A card that shows what just happened holds
its beats back from the story above it (`Story.hold`) until it is closed, so
nothing is told twice. Only the day turning, the case ending and a reference
sheet (a rule, the guide's Why?) stay whole-screen, by `tone` or `overlay`.
Every entry now carries `meta.case`, so the Notebook files the journal by case:
the one in play points back to the Table, and each closed one opens to its story,
read-only. The text export is the same story.

**A word budget.** A section shows its title, its drawing and its controls;
its helper prose and its links fold under one **More** (`ui.foldHelp`,
`attachLinks`), everywhere but the Book, which is reading matter. A blank app is
three illustrated panels and one button.

**Every game word says what it means, a tap away.** `library.GLOSSARY` holds the
book's words — danger, threat, rival, clock, fatigue, keyword, signature,
obligation, truth, consequence, the stage and its four names, oracle, 1d6, 2d6,
d66 — each in one plain sentence that uses none of the others. A section (and a
card in the page, and a rule sheet) that uses any of them gets a fold under its
title named for them, **What danger and threat mean** (`ui.glossFold`, a
`details.aside.words-fold`), one line each inside; its own **More** stays at its
foot. The premise is not read for words, since its nouns come off the tables
("the Rival vanished" is an object). The Book's tables and oracles show the
lines outright (`ui.glossOpen`); its rules pages are the definitions. The
sentences restate rules in plain words and state none of their own. Where a
control's own label was jargon for no reason it now says it plainly: the
investigation's Next reads **Roll a die + N danger**, and a drawer's Next reads
**Back to the Table** instead of repeating the numbers bar. The header's three
buttons carry a word under their drawing like the tabs (**Undo**, **Day / Night /
Auto**, **Settings**), the fatigue boxes are numbered 1–5 on their own face, the
guide's one line wraps instead of ending in "…", and a beat's two oracle words are
**+ word** tiles under its line (`.line-ideas`, labelled *Ideas*) that put the word
in, instead of grey words in the box that vanish as you type.

**The guide is one line beside the Next button.** It sits in the dock with the
action bar, just above the button it names, and opens into the full card
(Why?, the endings, what a guess is worth) only when tapped. On a first session
the Next button itself is pointed at until the first case closes. It is silent
on the solve, which walks you through itself. In a wizard it names the current
step's button, read from `wizard.WIZARD_STEPS` — the same list the action bar
reads — so it cannot name a control that is not on the screen. The dock grows
with what the guide says (a warning adds a line, an opened guide a card), so
the router measures it into `--dock` and the screen is padded by that rather
than a guess: the foot of a page always scrolls clear of it, a toast sits
above it, and anything scrolled into view clears a toast as well. A toast that
has timed out is gone — invisible, not merely slid down. The numbers tuck away as you scroll
into a page of reading and come back the moment you scroll up or one of them
changes. "What this screen does" is a `?` beside the heading, paired there by
the router so a screen written later cannot get it wrong.

**The play bots.** Scripted bots from [`arti47/play-bots`](https://github.com/arti47/play-bots)
play whole cases through the real screens — solo, co-op parties of 2–4 on one
device, and solo with Manual dice — and a referee written from the rulebook
re-works every result from what the screen shows. *The play bots come from
`arti47/play-bots` (engine changes go there, never here); only
`bots/adapters/catchrain/` lives in this repo.* They touch the app only
through invisible `data-bot` tags (`ui.botTag`, readings as `data-bot-*`): the
action bar is `next`, a card is `dialog` with its `dialog-action`s, `choice`s,
`prompt-input` and `die-face`s, the desk is `table` (who, fatigue, clock, day,
danger, decks, attributes, strikes), each event line is `event` with its own
figures, a test card is `test-result`, the story's beats are `beat`, and the
solve's cards and verdicts are `guess-card` and `solve-result`. A tag never
changes what a player sees or what a control does. The adapter carries the
**rules inventory** (every rule in `docs/rules/`, each `checked`, `manual` or
`gap` with a reason) and **mutants** — planted bugs the referee must catch.
`npm run bots:quick` (solo, two-player co-op, manual dice; fixed seeds), `npm
run bots` (every mode, three cases each), `npx play-bots mutate`, and the
`solo-rpg-playtester` agent through `npx play-bots drive`. Reports go to
`bots/reports/` (gitignored). `npm run walkthrough [-- seed]` (`bots/walkthrough/walk.mjs`) plays one whole solo career on the real screens — three cases, every scene type, the solve, experience, rivals, manual dice, every screen — reaching the rare rules by steering the dice or editing the save, each such step labelled *staged*, and writes a screenshot, the press, the card and the rules that fired for every step to `bots/reports/walkthrough/`. **The UX bots** (play-bots 1.3.1, `bots/adapters/catchrain/ux.js`) ask the other question — can a person get through — by playing seven newcomer tasks from a first launch (the first roll and carrying on, a whole first scene, a line of your own, a yes/no, what danger means, the investigator's back, a rule in the Book), tapped by visible label with a budget each, as 4 quick or 21 personas (impatient double-tapper, large text, screen reader, chaos…). The block also carries the game's jargon with plain words, the selectors for explained words, results, nav, help, cards and the screen, an undo case, the update prompt and a short quiz. `npm run bots:ux` / `npm run bots:ux:all`; the report is `bots/reports/ux/index.html`. A UX finding is an app problem to fix with the owner or a task-script mistake; `ux.accept` holds only what the owner has accepted, and is empty. Its first run's eight app findings are fixed and guarded by smoke block 8al. **Since play-bots 1.7.0 every check it has is on.** *Functionality:* `npm run bots:explore` (a bot taps around at random and maps every screen) and `npm run bots:health` (old saves in `bots/saves/` — the first is `v29` — a new version mid-game, twenty sessions in a row, a slow first load and offline); histories in `bots/history/` (committed). *Rules:* `bots/adapters/catchrain/rulebook.js` (`npm run bots:rules`) — the one dice hook is `window.__pbDice`, a queue the adapter's init script feeds to the next resolution die (a test, a consequence, the investigation roll, a rest, the yes/no) while d66 look-ups and the shuffle never take one; fairness is rolled through the real buttons on the shipped `crypto` dice (`pb.realDice`), 24 edge cases set their dice first (the investigation bands, the test bands at 6/7/9/10, best and worst faces, doubles, a keyword on a failure, the bonus clue at 10, danger on a stage move, consequences 1–6, the fatigue track filling at five), forty new cases are checked against creation, and ten planted changes to `data.js` are all caught. Rule citations read "Rulebook — Ch.N, section"; only the flowchart has a page (p. 26). *UI:* `bots/adapters/catchrain/ui.js` (`npm run bots:ui`) — twenty screens opened through the screen, in the app's own night and day themes, on a phone and a desktop, plus odd screens and longer text; the approved pictures are in `bots/approved/ui/` (committed, every one looked at before approval). *UX:* tasks are repeatable (the newbie plays each three times), `ux.terms` lists the rulebook's words and the ones a screen must not use instead ("case" is the app's deliberate word for a mystery), and `ux.accept` holds the owner's accepted findings with reasons. `npm run bots:trends` shows what got worse across runs. **play-bots 1.9.0** adds two more, both dev-only. *Understanding:* `npm run bots:understand` reads the twenty UI screens (`ui.screens`; `bots/adapters/catchrain/understand.js` tells it only that a card in the page is a `role=group` beat, not a dialog, and where a beat's idea tiles are) for what a person who has never played would trip on — an unexplained game word, a button that is only a picture, a box asking for words with no idea beside it, a card with no visible way back — and the `comprehension-beginner` / `comprehension-marker` agents put ten questions per screen to a careful and a hurried beginner. *The game tester:* the `game-tester` skill ("quick test" / "full test") runs every check in a fixed order and writes `docs/TEST-REPORT-<date>.md` without touching app code; `game-tester-checker` rejects findings without evidence, its memory is `.claude/game-tester/`, and the shared `docs/LESSONS-FOR-OTHER-APPS.md`, `docs/game-app-testing-guide.md` and `docs/play-together-prompt.md` came with it. The update-prompt check cannot pass here, and that is the harness and not the app: Playwright's network hook never sees a service worker's own update request, so the bot cannot deliver a new version; `npm run sw` proves the prompt instead. `bots/package.json` marks the adapter CommonJS,
since this project's own modules are ES modules.

**An installed app has to be told.** A home-screen install is resumed from the
app switcher, not loaded, so nothing looks for a new version unless the app
asks: it asks at boot, whenever it returns to the foreground, and from a
**Check for updates** button in Settings that also names the installed version.
One deploy is noticed twice — the new worker arriving and the shell check —
so the offer is made once per load, and a "Not now" stays not now until the
next load or an explicit check. The worker registers with `updateViaCache: "none"` so its own script is never
served from a stale HTTP cache, and it never calls `skipWaiting()` on install
— a new version waits until the player accepts the toast, so a
deploy cannot swap the app out mid-scene.

**A deploy that forgets to bump `CACHE_VERSION` is still found.** The worker's
`checkShell()` re-fetches every shell file past the HTTP cache, compares it with
what is cached, replaces what changed and tells the page. Without it, changing
`styles.css` or a `src/` module without touching the worker leaves the browser
seeing no new worker and the old cache serving forever — the exact way an
installed app gets stuck. Bumping the version is still rule 3 below; this is the
net under it.

**The one piece of hidden state:** the three set-aside truth cards live in the
same JSON as everything else. The app never renders them before the solve, but a
player who reads their own export will spoil their own mystery. That is stated
in the README rather than hidden behind an encoding.

### 3.1 Files

| File | Purpose |
|---|---|
| `index.html` | Shell: header, resource header, screen mount, action host, tab bar |
| `styles.css` | Theme tokens (light + dark) and every component style |
| `data.js` | The whole rules library: 34 d66 tables, 6 resolution tables, every constant. Extracted content only |
| `data-house.js` | The two house aids and the `HOUSE_AID` flag — everything the app invented, kept out of `data.js` (§4) |
| `manifest.json`, `service-worker.js`, `icon.svg`, `icon-maskable.svg` | PWA. Two icons, because one file declared `any maskable` is cropped by the launcher that masks it |
| `tests/` | Harnesses, probes (layout, flow, screenshots), the seed fixtures, `routes.mjs` — the route list read out of `main.js` — `controls.mjs`, the one list of what counts as a tap target, and `floors.mjs`, the contrast and size sweep with its named exemptions, so no harness keeps its own copy of any of them (dev only) |
| `.playtest/` | The playtest driver, the seeded session runner and the transcript renderer: controls pressed by their printed labels, whole sessions from creation to a closed case, solo and co-op, app dice and tapped, and the record laid out as a PDF to read (dev only) |
| `docs/rules/` | The distilled rules, one file per subsystem — what the audit reads against the engine |
| `bots/walkthrough/walk.mjs` | The full solo walkthrough (dev only): one seeded career through every solo rule and every screen, step by step, for publishing |
| `bots/adapters/catchrain/` | The play-bots adapter (dev only): `index.js` (modes, seats, settings, rules inventory, mutants, session script, invariants, driver hooks), `flows.js` (one beat at a time, by `data-bot` tag), `referee.js` (the book's tables, typed from `docs/rules/`), `ux.js` (the UX bots' tasks, jargon, terms, accepted findings, undo, update and quiz), `rulebook.js` (the rules checks: dice hook, fairness, edge cases, random cases, planted data changes), `ui.js` (the screens the UI checks picture), `understand.js` (how the understanding checks read this app: a Moment is a dialog and a card in the page is not; a beat's idea tiles) |
| `bots/saves/`, `bots/history/`, `bots/approved/ui/` | The bots' committed state: old saves the app must still open, run-to-run histories for the trends page, and the approved screen pictures |
| `.claude/agents/solo-rpg-playtester.md`, `.claude/agents/ux-stranger.md`, `.claude/agents/comprehension-{beginner,marker}.md`, `.claude/agents/game-tester-checker.md`, `.claude/skills/play-bots/`, `.claude/skills/game-tester/`, `.claude/game-tester/` | From `play-bots init`: the AI playtester, the AI newcomer for the UX bots, the two beginners and their marker for the understanding checks, the game tester's skill, checker and memory, and the project skill for the bots |
| `docs/LESSONS-FOR-OTHER-APPS.md`, `docs/game-app-testing-guide.md`, `docs/play-together-prompt.md` | Shared testing docs from play-bots 1.9.0, read by the game tester (dev only, not shipped) |
| `docs/AUDIT.md` | Numbered findings, pass by pass, plus the verified-clean list |

| Module | Responsibility |
|---|---|
| `src/core.js` | Constants, DOM helpers (incl. the null-safe `add`), crypto dice, d66. No imports. |
| `src/ui.js` | Modals, toasts (including the answerable `actionToast`), `explain()`, `actionBar()`, the segmented control `seg()`, the tapped-dice picker `pickDice()`, and the sideways-scroller helper `edgeFade()`, and the linking and folding helpers `xlink`, `ruleLink`, `attachLinks`, `foldHelp`. |
| `src/rules.js` | Pure lookups over `data.js`, table rolls, the content filter hook. |
| `src/derived.js` | Derivations over investigator and mystery state; normalization and migration. |
| `src/settings.js` | Toggles, all off unless the fiction's default is on. |
| `src/store.js` | Careers, persistence, journal, roll log, undo (`begin`/`commit`), export/import. |
| `src/deck.js` | The card engine: both decks, clue sets, false leads, jokers, the solve's scoring. |
| `src/roller.js` | Attribute tests, consequences, fatigue, threats, keyword actions, clue draws. |
| `src/lifecycle.js` | Scenes, stages, the clock, the day boundary, rest, obligations, truths, rivals. |
| `src/prompts.js` | The engine's player decisions wired to real dialogs; one event → one sentence. |
| `src/framing.js` | The oracle's half of the record (`keepOracle`). The book's two questions are asked by `story.framingBeat`. |
| `src/story.js` | The Story: the case as beats on the Table — the sentence for each engine event, the dice chip, the player's line, chapters, the scene's opening beat, the pen, and the Notebook's filing by case. Presentation only; no rule. |
| `src/coach.js` | The guide: what to do next and what it costs, derived from live state, on every screen. Holds no rules of its own. |
| `src/art.js` | Every drawing that is not a die, a card face or the clock: glyphs, illustrations, genre watermarks, the data graphics, and the motion helpers. Reads resolution tables from `data.js`; knows no rule of its own. |
| `src/paper.js` | The book's two sheets: the mystery sheet as a read-only screen, and both sheets rendered as a standalone document to print or hand over. |
| `src/wizard.js` | The investigator wizard and the mystery wizard. |
| `src/sheet.js` | The investigator sheet and the persistent resource header. |
| `src/play.js` | The scene loop: choosing, running stages, threats, boundaries. |
| `src/clues.js` | Clue sets, truths, false leads, deck state. |
| `src/solve.js` | The guided solve and its onward routes. |
| `src/screens.js` | Home, tables, oracles, rules, journal, careers, settings. |
| `src/library.js` | The rules-library content. |
| `src/tutorial.js` | The first-session walkthrough. |
| `src/router.js` | Routing, the three tabs, drawers and the Book switch, the dock and its measured height, live-state badges. |
| `src/updates.js` | Keeping an installed app current: registration, the checks, the update toast. |
| `src/main.js` | Boot: storage, theme, prompts, routes, service worker. |

Adding or moving a `src/` file updates this table **and** the service worker's
shell list, and bumps `CACHE_VERSION`, in the same change.

One deliberate divergence from the template's module map: it names a single
`solo.js` for the solo assistant, and here that responsibility is split in two,
because the two halves are asked at different moments. `framing.js` is the
book's own guidance — the two questions that open a scene, with an oracle to
hand. `coach.js` is the app's, and holds no rules: what to press next and what
it costs. Merging them would put a chapter of the book and a piece of interface
help in one module and make it impossible to tell which was which.

### 3.2 Data model

```
citr:v1
  activeId, careers/{id}:
    name, createdAt, defaultGenre, carryDanger
    activeInvestigatorId                  // who is in context
    investigators[ ... ]                  // the party: one solo, several in co-op
    rivals[{id,name,level}]         // Ch.3 rivals, max RIVAL_SLOTS
    history[{problem,correct,difficulty,answers,closedAt,danger,clues}]
    questions[{id,text,from}]       // lingering questions
    cast[{id,name,note}]            // house aid (§4): who and where you invented
    journal[{id,ts,kind,text,day,scene,meta}]   // capped 2000
      meta: { case, prose, major, chip{dice,attrName,attrValue,plus,total,what},
              prompt, line, start, framing, t, outcome }   // all optional
    rollLog[{id,ts,kind,dice,attrValue,total,outcome,label,manual}]  // capped 200
      each: { id, name, trait, notes, xp, attributes{power,insight,method},
              struck{attrId:true}, fatigue, clock, day,
              obligations[{id,text,struck}], keywords[{id,text,signature,struck}] }
    mystery: { id, genre, difficulty, danger, motivation,
               location, object, treachery, secondObject,
               clueDeck[], clueDiscard[], truthDeck[], truthRevealed[], setAside[],
               clueSets{rank:{rank,cards[],entries[],description,prompts[],truth,falseLead,truthCards[]}},
               threats[{id,name,level,marks,removed,rivalId,justIntroduced,attachedTo}],
               scene{id,type,stage,order[],index,done,forceEscape,actorId,participants[],rolls{},framing,frameWords[]},
               round{mode:"shared"|"individual", scenes{invId:{type,done}}},
               jokersDrawn, ended, endTrigger, guesses[], results[], solved, correct, answers[], xpGained }
citr:v1:settings  { theme, textScale, manualDice, multiplayer, rivals, career,
                    safetyFilter, blocked[], wakeLock, autoOracle, sceneFraming, coach,
                    depth }
```

Every schema addition ships a back-fill in `derived.normalize*` and is recorded
here in the same change.

## 4. House aids

Two, and both obey the template's rule for them (§2.2): they live in their own
file, `data-house.js`, which exports `HOUSE_AID = true` and the text each one
uses to name itself. Nothing invented is mixed into `data.js` — that file is
extracted rulebook content and is the one part of the system a human can
proofread against the book. Every surface that shows an aid reads its label from
`data-house.js` rather than retyping it, so an aid cannot quietly lose its
label.

The **content filter** in Settings.
The book supplies no safety tools, so the app lets a player list table rows to
skip; `rules.rollTable` re-rolls past them. It lives behind `Settings.blocked`
and is described in the UI as a house aid, not a rule.

**People and places** on the journal screen: the oracles make words and the
player makes the people, and nothing in the book remembers who they were. Over a
case that runs for days of real time that is the first thing lost. It lives on
`career.cast` and titles itself from `HOUSE_AIDS.cast`.

## 5. Data Extraction Ledger

Every box ticked means the table is in `data.js`, verified for row count and
uniqueness by `tests/unit.mjs`, and read by the module named. An unticked box
would mean no UI may be built against it.

| id | Table | Rows | Consumer |
|---|---|---|---|
| T1 | Deck composition (clue, truth, set-aside) | — | `deck.buildClueDeck`, `deck.buildTruth` |
| T2 | Investigation roll | 3 | `roller.investigationRoll`, `lifecycle.beginInvestigation` |
| T3 | Investigation stages | 4 | `rules.stageOrder`, `play.renderInvestigation` |
| T4 | Attribute test outcomes | 3 | `roller.attributeTest` |
| T5 | Consequences (solo) | 5 | `roller.rollConsequence` |
| T6 | Consequences (co-op) | 5 | `roller.rollConsequence` under the multiplayer toggle |
| T7 | Threat levels 1–3 | 3 | `play.renderInvestigation` |
| T8 | Keyword actions | 3 | `sheet.useKeywordFlow` → `roller.useKeyword` |
| T9 | Scene types | 4 | `play.renderPlay` |
| T10 | Solve questions | 3 | `solve.renderOutcome` |
| T11 | End triggers | 3 | `play.renderPlay` |
| T12 | Difficulties | 4 | `wizard.renderMysteryWizard`, `deck.buildTruth`, `solve.reveal` |
| T13 | Experience benefits | 6 | `screens.renderCareers` |
| T14 | Yes/no oracle | 4 bands | `rules.rollYesNo` → `screens.renderOracle` |
| T15 | Subject oracle: action | 36 | `rules.rollSubject` |
| T16 | Subject oracle: descriptor | 36 | `rules.rollSubject` |
| T17 | Subject oracle: focus | 36 | `rules.rollSubject` |
| T18 | Treacheries (61–66 need a second object) | 36 | `rules.rollTreachery` |
| T19 | First names | 36 | `rules.rollName` |
| T20 | Last names | 36 | `rules.rollName` |
| T21 | Name prefixes | 36 | `rules.rollName("affix")` |
| T22 | Name suffixes | 36 | `rules.rollName("affix")` |
| T23 | Traits | 36 | `wizard.stepIdentity` |
| T24 | Motivations | 36 | `wizard.renderMysteryWizard` |
| T25–T30 | Noir: locations, objects, clues, keywords, obligations, threats | 6 × 36 | `rules.rollGenre` |
| T31–T36 | Fantasy: the same six | 6 × 36 | `rules.rollGenre` |
| T37–T42 | Horror: the same six | 6 × 36 | `rules.rollGenre` |
| T43–T48 | Sci-fi: the same six | 6 × 36 | `rules.rollGenre` |

All ticked. 34 d66 tables × 36 rows = 1,224 rows, plus six resolution tables.

**Checked against the book, not just against itself (2026-09-22).** Every one of
the 1,224 rows was matched verbatim against the source transcription. Three
differ by one character — `Creature's lair`, `Peasant's home`,
`Servant's quarters` — where the book sets a typographic apostrophe and
`data.js` uses a straight one, consistently, in all five places it has an
apostrophe at all. That is deliberate: it is what a player types into the
content filter. Nothing else diverges.

## 6. Rules Traceability Ledger

One row per rule: shape, where its numbers live, what applies it, where a player
meets it, and the test that proves it fires. A gap in a row is the defect class
this whole document exists to prevent.

| Rule | Shape | Data | Engine | Surface | Test |
|---|---|---|---|---|---|
| A mystery begins with an investigation scene, whatever the difficulty | Gate | `DIFFICULTIES` | `derived.normalizeMystery` (`scenesPlayed`), `play.refused`, `coach.nextStep` | Scene picker, guide, Next button | `a fresh Easy or Trivial case still opens on an investigation scene (setup step 6)`, `on a fresh case the guide and the scene buttons only offer an investigation (setup step 6)` |
| 2d6 + attribute, tiered outcome | Modifier | `TEST_OUTCOMES` | `roller.attributeTest` | Result dialog | `test outcome boundaries are 6/7 and 9/10` |
| …and what it wrote down says the same | Lookup | — | `roller.attributeTest` returns `attrValue` | Journal line, re-roll comparison | `the journal and the re-roll comparison print sums that add up` |
| Investigation roll = 1d6 + danger | Modifier | `INVESTIGATION_ROLL` | `roller.investigationRoll` | Investigation dialog | `investigation roll boundaries are 3/4 and 5/6` |
| Each stage completed raises danger by 1; escaping does not | Cost | — | `lifecycle.completeStage` | Danger in the header | `each completed stage raises danger, but escaping does not` |
| Acquisition grants a clue | Cost | — | `lifecycle.completeStage` → `roller.gainClue` | Clue dialog | `completing acquisition without a threat ends the scene…` |
| A 10+ test grants a bonus clue, in any scene | Cost | `TEST_OUTCOMES` | `roller.attributeTest` | Result dialog | `a 10+ test grants a bonus clue in any scene` |
| A failure gains a keyword | Cost | genre keyword tables | `roller.gainKeyword` | Keyword prompt | `a failure gains a keyword and rolls consequences` |
| Consequences table, solo | Lookup | `CONSEQUENCES_SOLO` | `roller.applyConsequence` | Result dialog | `consequence boundaries, solo and co-op` |
| Consequences table, co-op | Exception | `CONSEQUENCES_MULTI` | `roller.applyConsequence` | Settings toggle | `co-op consequences raise danger by 3…` |
| A consequence of 9+ ends the mystery | Threshold | `CONSEQUENCES_SOLO` | `roller.applyConsequence` | Play screen end card | `a 9+ consequence ends the game` |
| An empty clue deck ends the mystery, whichever path emptied it | Threshold | — | `roller.checkDeckEmpty` | Clues screen, header | `an empty clue deck ends the game`, `emptying the clue deck on a rest ends the mystery too`, `searching the deck with a keyword can also empty it` |
| Fatigue full: strike the highest attribute, carry the excess | Conversion | `FATIGUE_BOXES` | `roller.markFatigue` | Sheet, header | `fatigue overflow strikes the highest attribute…` |
| …and inside a scene, add a threat and skip to escape | Compulsion | — | `roller.markFatigue` → `lifecycle.completeStage` | Stage rail | `the fatigue strike forces the escape stage…` |
| A struck attribute cannot be used | Gate | — | `play.chooseAttribute` | Attribute dialog refusal | smoke: attribute dialog omits struck attributes |
| Threats act after every test they were not acted against | Cascade | — | `roller.threatsAct` | Result dialog | `a threat just introduced does not act in the same test` |
| A threat acts on 1d6 + its level | Modifier | `CONSEQUENCES_SOLO` | `roller.threatActs` | Result dialog | (covered by the row above) |
| Marks equal to level removes a threat; 10+ marks twice | Threshold | — | `roller.attributeTest` + `derived.threatDone` | Threat card | `a threat is removed once its marks equal its level` |
| A total under danger adds a threat and halves danger | Escalation | — | `roller.attributeTest` | Result dialog | `rolling under danger introduces a threat and halves danger` |
| Doubles trigger a random event | Lookup | subject oracles | `roller.attributeTest` → `prompts.randomEvent` | Random-event dialog | smoke walk |
| A new clue set, or a stronger one | Conversion | — | `deck.drawClue` | Clues screen | `first card of a rank starts a set; a second strengthens it` |
| A joker burns a clue set | Compulsion | — | `deck.drawClue` | False-lead dialog | `a joker burns a clue set and the draw continues`, `the joker's false-lead choice is awaited, not assumed` |
| A joker with no eligible set doubles danger | Exception | — | `deck.drawClue` | Event list | `a joker with no eligible set doubles danger instead` |
| A false-lead rank is discarded with no replacement | Exception | — | `deck.drawClue` | Event list | `a false-lead rank is discarded with no replacement` |
| An established-truth rank is discarded and replaced | Exception | — | `deck.drawClue` | Event list | `a rank already established as truth is discarded AND replaced` |
| A truth scene reveals cards equal to the set size | Cost | — | `deck.establishTruth` | Clues screen | `establishing a truth removes that many cards…` |
| …taking what remains when the deck is short | Exception | — | `deck.establishTruth` | Clues screen | `a truth scene takes what remains when the deck is short (A7)` |
| Keyword: strengthen / eliminate | Permission | `KEYWORD_ACTIONS` | `roller.useKeyword` | Sheet and play chips | `keyword use strikes the keyword and does what it says` |
| Keyword: re-roll a test after seeing its outcome, keep either | Permission | `KEYWORD_ACTIONS` | `play.rerollFlow` + `roller.previewTest` | Result dialog action | `previewTest reports an outcome without applying anything`, `a re-rolled test can be undone back to before the first roll` |
| …paid for out of the hand you held before it | Exception | — | `play.spendableOnReroll` + `store.peekUndo` | Keyword chooser | `a keyword the failure just handed you cannot pay for that test's re-roll` |
| Every attribute struck: leave the scene (A22) | Permission | — | `play.leaveSceneSpent` | "Nothing left to try" | `a spent investigator can leave the scene and take the rest the app asked for` |
| A rival removed by a keyword is still a rival beaten | Exception | — | `roller.useKeyword` | Result dialog | `a rival eliminated by a keyword still leaves the rival list` |
| A keyword is struck when used | Cost | — | `roller.useKeyword` | Struck chip | (same row) |
| Signature keywords recharge on a rest | Once-per-X | — | `lifecycle.restScene` | Sheet | `rest clears 1d6 fatigue, attribute strikes and signature keyword strikes` |
| Rest clears 1d6 fatigue and all attribute strikes | Cost | — | `lifecycle.restScene` | Rest dialog | (same row) |
| Rest and obligation scenes each discard a clue card | Cost | — | `lifecycle.restScene`, `obligationScene` | Event list | `an obligation scene strikes the obligation and discards a clue card` |
| An obligation scene strikes one obligation | Cost | — | `lifecycle.obligationScene` | Sheet chips | (same row) |
| Every scene marks the clock | Escalation | `CLOCK_SEGMENTS` | `lifecycle.endScene` | Header, clock | `ending a scene marks the clock and clears threats` |
| …and hands the picker back, once | Conversion | — | `lifecycle.endScene` | Scene picker | `ending a scene hands back the picker, and marks the clock exactly once` |
| Threats do not survive the scene | Conversion | — | `lifecycle.endScene` | Event list | (same row) |
| The day boundary bites for each unstruck obligation | Compulsion | — | `lifecycle.applyDayBoundary` | Day dialog | `the day boundary marks fatigue per neglected obligation…` |
| The day boundary clears the clock and obligation strikes | Cost | — | `lifecycle.applyDayBoundary` | Day dialog | (same row) |
| The day's random event is resolved with a test | Lookup | subject oracles | `play.endSceneFlow` | Day dialog action | smoke walk |
| Resolve the mystery at the end of any scene | Permission | `END_TRIGGERS` | `play.confirmEnd` | Play screen | smoke: the end card names its trigger |
| The solve: three guesses, answers in order | Lookup | `SOLVE_QUESTIONS` | `deck.scoreGuesses`, `solve.renderOutcome` | Solve screen, picked from the face-card grid | `guesses score against the set-aside cards…` |
| Red herrings make a guess wrong | Exception | `DIFFICULTIES` | `deck.scoreGuesses` | Solve results | (same row) |
| Difficulty changes the truth deck | Cost | `DIFFICULTIES` | `deck.buildTruth` | Mystery wizard | `hard adds 2 red herrings, easy reveals 3, trivial reveals 6` |
| Experience: correct guesses + difficulty bonus | Cost | `DIFFICULTIES` | `solve.reveal` | Solve results, careers | guidance: verified in the flow walk |
| Experience benefits, two of which add an obligation | Cost | `XP_BENEFITS` | `screens.spendXP` | Careers screen | guidance: verified in the flow walk |
| A new obligation between mysteries pays 2 experience | Permission | `NEW_OBLIGATION_XP` | `screens.renderCareers` | Careers screen | guidance: verified in the flow walk |
| Danger halves between mysteries in a career | Cost | — | `solve.closeCase` → `wizard.startMystery` | Home screen | guidance: verified in the flow walk |
| A leftover threat may become a rival | Conversion | — | `lifecycle.addRival` | End-of-scene dialog | guidance: verified in the flow walk |
| A full rival list may be replaced at matching level | Permission | `RIVAL_SLOTS` | `lifecycle.replaceRival` | End-of-scene dialog | guidance: verified in the flow walk |
| A rival returns instead of a new threat on 4–6 | Lookup | `RIVAL_SLOTS` | `roller.introduceThreat` | Threat card | guidance: verified in the flow walk |
| Beating a rival hands you a keyword | Cost | — | `roller.attributeTest` | Result dialog | guidance: verified in the flow walk |
| Lingering questions seed the next mystery | Permission | — | `solve.renderOutcome`, `wizard.renderMysteryWizard` | Solve, mystery wizard | guidance only |
| Mix genre tables freely | Permission | `GENRES` | `rules.rollGenre` | Tables tab, both wizards | guidance only |
| Write your own clue descriptions | Permission | — | `prompts.describeClue` | Clue dialog, clues screen | guidance only |
| Co-op: bring in an investigator you already play | Permission | — | `store.availableToBorrow`, `borrowInvestigator` | "Bring one in" on the party panel | `an investigator can be brought in from another career, unless they are mid-mystery` |
| Co-op: the party shares one mystery, one clock, one danger track | Exception | — | `store.party`, `derived.normalizeCareer` | Party panel, header switcher | `a party can be joined, switched and thinned out`, `a pre-party save migrates into a party of one, with its experience` |
| Co-op: investigation and truth scenes are played by everyone | Compulsion | — | `lifecycle.SHARED_SCENES`, `startRound` | Scene picker labels, round panel | `an investigation scene is played by the whole party` |
| Co-op: any other scene is taken separately, one each | Compulsion | — | `lifecycle.recordRoundScene`, `play.canTakeScene` | Round panel, hand-over action | `an individual round is not finished until everyone has taken a scene`, smoke: the party round |
| Co-op: the clock is marked once everyone has had a scene | Threshold | `CLOCK_SEGMENTS` | `lifecycle.pendingInvestigators`, `endScene` | End-the-scene action and its refusal | `ending a scene marks every clock, and the day turns only when all are full` |
| Co-op: each investigator answers for their own obligations | Cost | — | `lifecycle.applyDayBoundary` | Day dialog | `the day boundary bites each investigator for their own obligations` |
| Co-op: a threat is attached to whoever drew it | Conversion | — | `roller.introduceThreat`, `attachedTo` | Threat card | `a threat is attached to the investigator whose test called it up` |
| Co-op: a threat's consequences land on the investigator it is on | Exception | `CONSEQUENCES_MULTI` | `roller.threatActs` | Result dialog | `a threat acts against whoever it is attached to` |
| Co-op: acting against a threat turns it on you | Conversion | — | `roller.attributeTest` | Threat card | `acting against a threat turns its attention on you` |
| Co-op: give everyone something to do | Permission | — | `play.chooseActor` | "Who acts?" chooser, with who has acted | guidance: the chooser names who has not acted |
| Co-op: everyone earns the mystery's experience | Cost | `DIFFICULTIES` | `solve.reveal` | Solve results | `everyone who worked the case earns its experience` |
| Solo: open a scene by saying where it is and who is there | Permission | `SCENE_FRAMING` | `story.framingBeat` | The opening beat of every scene, rest and obligation included | smoke: setting the scene, `a rest or obligation scene can be set, asked about, and written down` |
| Solo: ask the game when you do not know | Permission | oracles | `story.pen`, `framingBeat` tiles | The pen at the foot of the story; the words on the opening beat | smoke: the oracle button produces words |
| The case told as it is played, with a line for your own words under every beat | Permission | — | `story.tell`, `storyColumn`, `pen` | The Table's story, the Notebook's cases | `the scene is the journal: beats, lines, cards in the page, the pen, the Notebook's cases` |
| Solo: keep the record however you like | Permission | `RECORDING_METHODS` | `screens.renderJournal` | Journal screen, rules library | guidance only |
| The mystery sheet, whole, on one page | Lookup | — | `paper.renderMysterySheet` | Case › Mystery | `the mystery sheet is one page that only shows, and both sheets save as a document` |
| Both sheets as something you can print or hand over | Permission | — | `paper.sheetsHtml`, `saveSheets` | Mystery sheet and investigator sheet | (same row) |
| …and the game's own half of it is kept too | Cost | oracles | `framing.keepOracle`, `prompts.randomEvent`, `play.endSceneFlow`, `screens.renderOracle` | Journal, story view | `what the game says is kept, not just what you type` |
| A clue prompt outlives a description you skipped | Cost | genre clue tables | `prompts.describeClue` → `clueSets[].prompts` | Clues screen | (same row) |
| Picking the case up days later | Permission | — | `coach.recapCard` | Home and the scene picker | `you can pick the case up, read it back, keep a cast, and see how far undo goes` |
| Reading the case back as a story | Permission | `RECORDING_METHODS` | `screens.renderJournal` story view, `saveStory` | Journal screen | (same row) |
| People and places (house aid) | Permission | `career.cast` | `screens.renderJournal` | Journal screen, labelled | (same row) |
| The sequence of play, said out loud at every step | Permission | `STAGES[].action`, `SCENE_TYPES` | `coach.nextStep` | The guide, above every screen | `the guide deals you in, names the real button, and changes with the state`, and a guided session end to end |
| How near each of the four endings is | Threshold | `END_TRIGGERS`, `DECK` | `coach.readiness` | Why? sheet | (same row) |
| A barred scene says why and offers the scene that is open | Permission | `SCENE_TYPES` | `play.sceneBlocked` | The barred tile's sheet: **Play an investigation scene** | smoke 8al: `a double tap, a barred tile, 200% text…` |
| Content filter (house aid) | Gate | `Settings.blocked` | `rules.rollTable` | Settings, and a note on any redirected roll | `the content filter skips the rows a player blocked` |

## 7. Roadmap

- [x] **Phase 0 — Foundations.** Every table extracted and verified; theme; PWA shell; router, frame, two-level nav, local storage.
- [x] **Phase 1 — Creation.** Investigator wizard and mystery wizard, legality enforced at each step, both decks built on start.
- [x] **Phase 2 — Tracker.** Sheet, fatigue and clock, keywords and obligations, persistent resource header, JSON export/import, normalization.
- [x] **Phase 3 — Engine.** Attribute tests, consequences, threats, clue draws with every asymmetry, keyword actions, manual dice, roll log, rules citations.
- [x] **Milestone — first session playable.** Wizard → sheet → scene → clue → truth → solve, end to end.
- [x] **Phase 4 — In-play systems.** The guided solve with onward routes, rest, the lifecycle bundle with undo, the stage tracker, career advancement, rivals.
- [x] **Phase 6 — Conditional surfaces.** Career, rivals and co-op toggles; the tables browser; the rules library; the tutorial; the journal.
- [x] **Hardening.** Unit, smoke, interaction and dead-data harnesses; the layout and flow probes; the audit cycles in `docs/AUDIT.md`.
- [x] **Phase 7 — Co-op and the book's own guidance.** The party, the round
  structure, threat attachment, per-investigator boundaries and experience; the
  scene-framing questions, the oracle to hand, and the recording methods.
- [ ] **Backlog** (deliberately not built): a redo stack; a tablet two-column
  layout.

## 8. Process rules

1. This file is canonical and is updated in the same change as the code.
2. Every rules number lives in `data.js`. No rules value is hardcoded in `src/`.
3. Any shipped-file change bumps `CACHE_VERSION` in `service-worker.js`.
4. `npm test` (parse gate + invariants) before every change; `npm run smoke`
   before every commit; `npm run interact` and `npm run scan` at the end of
   every feature; `npm run walk` and the probes at the end of every phase;
   `npm run playtest` — seeded sessions played to a closed case, with
   `--coop` / `--manual` for the other configurations and `--guided` for a
   session played on the guide's word alone — after any change to the scene
   loop, the lifecycle, an oracle surface or the guide. `npm run bots:quick`
   and `npm run bots:ux` at the end of every feature; a change to a tagged control keeps its
   `data-bot` tag, and a referee change runs `npx play-bots mutate`.
5. Every bug fix adds the check that would catch its return, and the check is
   watched failing first.
6. Copy that states a mechanic is either enforced in the same change or marked
   as guidance. Every flag has a setter, a reader and a clearer.
7. **Faithful to the rules, always.** No visual, UX or tooling change may alter
   what the engine does against the book. Every pass ends with the rule-bearing
   harnesses green (`npm test`, smoke, walk, the playtest matrix) and any rule a
   change touches re-read against `docs/rules/` and §6.
8. **Reporting to the owner.** Progress is reported as a percentage only — 5%,
   10%, … 55%, … 100% — not a narration of each step; the full summary comes
   once, at 100%.

## 9. Changelog

| Date | Change | Verification | Cache |
|---|---|---|---|
| 2027-01-01 | **What the understanding checks found, fixed** (owner: "Fix all"). Every game word a screen uses is explained there: `library.GLOSSARY` and a **What … mean** fold under each section's title, in cards in the page and on rule sheets, and outright in the Book's tables and oracles. Header buttons carry words (Undo, Day/Night/Auto, Settings); the fatigue boxes are numbered on their own face (`--loss-ink` for a figure on a loss fill); a beat's oracle words are **+ word** idea tiles under its line; the investigation card no longer says its sentence twice; the guide's line wraps instead of "…"; the Stages card says that moving on costs 1 danger (ruling A14, already enforced); plain words where jargon did nothing (Roll a die, Back to the Table, the first screen's "the truth (what really happened)"). Understand: 6 unclear, 49 rough → 0 unclear, 1 rough — the mystery sheet's "Danger and the scene" title starts at the screen's foot and its fold is one line under the Next button; left for the owner, not accepted. Engine untouched. | smoke block 8ap (eight checks), every one watched failing against v31; the case-board check now steps over the words fold; full smoke with the floors sweep; unit 72; playtests ×4; interaction, walk, scan, deploy path, probe; `bots:quick` 3/3; `bots:ui` 78 changed pictures looked at and approved; `bots:ux` ease 100, 0 fail; `bots:understand` | citr-v32 |
| 2027-01-01 | **play-bots 1.9.0**, dev tooling only — no shipped file changed. `init --update` pinned `v1.9.0`, added `bots:understand`, the two comprehension agents, the game tester (skill, checker, memory) and three shared docs, and refreshed the project skill; the adapter is unchanged. First `bots:understand` run: 20 screens, 6 unclear, 48 rough — the in-page cards (deal, investigation roll, test result) have no close or back by design, since each must be answered; the story's **Add a line…** boxes carry their two-word prompt as a placeholder, which the check does not read as an idea to tap; game words unexplained where they appear; the header's theme and settings buttons are icons only. Reported to the owner; no app change. | `npx play-bots doctor`; `npm run bots:quick` 3/3 clean; `npm run bots:ui` 80/80 as approved; `npm run bots:understand` | citr-v31 |
| 2026-12-20 | **What 1.7.0 left, and a spill it never saw.** The screens no longer type the fatigue track's 5 or the clock's 4 (read from `data.js`, guarded by a unit test). A card opening takes keyboard focus to its first button, so Enter alone plays a first roll. At 200% text the Book switch wraps instead of cutting Rules/Tables/Oracles, and the wizard's index card, sheet rows, Home's attribute tiles and the stacked decks wrap instead of widening the page (409–448px on a 390px phone). **The scene tiles:** v29's `auto-fit` on a 7rem minimum made three columns on a 430px iPhone and four from 600px, and "Investigation" spilled into Truth's tile; they are two across at every width now, the name sized to its tile (`cqi`). The run that checked it found two more at 200% text: Book › Tables' genre switch pushed Fantasy and Horror out past its panel (its options now round up to a quarter, a half or a whole row with `round()`, so never three and a stray), and a long name on Careers widened the page (the name and its XP now wrap as words). Two smoke checks that played a scene on live dice now play it on seeded ones, and the keyboard check Tabs out of a field, as a keyboard player would. Not seen because no check ran between 390 and 820 wide, and play-bots' layout checks measure boxes, not text inside them; the UI checks' odd screens now include a 430 and a 600. The "Nothing left to try" card seen off screen once in 1.7.0's run did not reproduce in two targeted reruns or by hand. Engine untouched. | unit 72, the typed-counts test watched failing (6 hits); smoke blocks 8an (5 checks, the long name included) and 8ao (the tiles at eight widths, the genre switch at four) watched failing against v30; full smoke; playtests ×4; interaction, walk, scan, deploy path, probe; `bots:quick`; `bots:ui` | citr-v31 |
| 2026-12-19 | **play-bots 1.7.0, every check on** (functionality, rules, UI, UX, trends; see §3 The play bots). App fixes from the UX run, approved by the owner: an earlier beat's sentence is the button (it held the dice chip, a control inside a control) and is a fingertip tall; a card closing, or any same-screen re-render, hands keyboard focus to the Next button instead of the top of the page (the router no longer pulls focus to the screen on a re-render); the Book switch draws its focus ring inside its frame, which clipped the outer one. Found and recorded, not changed: the desk's "fatigue N of 5" label types its 5 (FATIGUE_BOXES lives in `data.js`); health's memory and storage growth plateau at the journal's 2,000-entry cap; one unreproduced "Nothing left to try" card seen off screen by the newbie on a third attempt. Engine untouched. | smoke block 8am, four checks, all watched failing against v29; full smoke; unit 71; interaction, walk, scan, deploy path; probe; solo, guided, manual-dice and co-op playtests; `bots:quick`; `bots:explore` clean; `bots:health` 0 fail; `bots:rules` clean, 10/10 planted changes caught; `bots:ui` 80/80 approved; `bots:ux:all` ease 100 with accepted findings, 1 fail | citr-v30 |
| 2026-12-13 | **The UX bots' eight findings, fixed.** A finger's double tap no longer carries through a screen change: a second touch on the same spot within 300ms of a tap that changed the screen is swallowed (touch and pen only), so opening the investigator no longer bounces back to the Table and closing the deal card no longer lands on a barred tile. A barred scene tile's sheet says why **and** offers **Play an investigation scene** instead of only Back. At 200% text nothing widens the page — the desk, the scene tiles, the pen row and the story's chapter heads wrap on rem-sized tracks, the title keeps to one line — and `--tabbar` is measured from the bar. The prompt card's field is named by its title. Headings follow h1 → h2 → h3 with the same look. The dock comes before the screen in reading order. The title link is 44px tall and Undo shows its word. The re-run found two more, both fixed: at 200% text a card taller than the screen pinned its buttons to the screen's bottom edge — under the tab bar, so Set the scene tapped Notebook (they now pin above the bar) — an opened dice chip squeezed its sentence to a word a line (the row now wraps while the chip is open), the approach chooser was 426px wide at 200% (its words now drop under the pips), and a threat card pushed the Table to 422px (its head now wraps). Engine untouched. | smoke block 8al, fourteen checks, every one watched failing against v28 but the Next-under-the-tab-bar check (at 200% the bar never outgrew its 58px; the stall was the pinned card buttons, which their own check caught); full smoke; unit 71; interaction, walk, scan, deploy path; probe; solo, guided, manual-dice and co-op playtests; `npm run bots:quick`; `npm run bots:ux:all` — ease 86 → 92/100, fails 42 → 0, no task stalls for any of the 21 personas | citr-v29 |
| 2026-12-13 | **play-bots 1.3.1 and its UX bots**, dev tooling only — no shipped file changed. `bots/adapters/catchrain/ux.js`: seven newcomer tasks from a first launch with budgets (first roll and carrying on, a whole first scene, a line of your own, a yes/no, what danger means, the investigator's back, a rule in the Book), 24 game words with plain ones, the selectors, an undo case, the update prompt and a three-question quiz; `ux.accept` empty. First full run: ease 86/100 over 21 personas; every task finishes for every persona except where the persona's own reload or back stops it (by design) and three app findings (a double tap through the investigator drawer, a ghost tap onto a barred scene tile, the big button under the tab bar at 200% text). The findings went to the owner before any app change. | `npx play-bots doctor`; `npm run bots:ux` and `npm run bots:ux:all` | citr-v28 |
| 2026-12-04 | **A full solo walkthrough**, and two rules bugs it found. New `bots/walkthrough/walk.mjs` (`npm run walkthrough`) plays one seeded career — 228 steps, 11 chapters, every solo rule (57 of 60; the three left are co-op) — on the real screens, steering dice or the save only where a rule is too rare to wait for, and labels each such step. **Found:** setup step 6, "Begin play with an investigation scene", was skipped on Easy and Trivial, because the truths those difficulties reveal at setup read as a scene played — `scenesPlayed` now discounts them; and on a fresh case the guide and the Next button could recommend a rest the picker refused — the guide now names the investigation, and the rest, obligation and truth starters check the same gate. The play-bots referee now checks the first-scene rule (37 checked) with an eleventh mutant, and no longer reads a deck emptied by a consequence's discard as the consequence ending the case. A smoke fixture that cleared a first scene mid-play now records the scene as played. | two unit guards, both watched failing; unit 71; full smoke; interaction, walk, scan, deploy path; solo, guided, manual-dice and co-op playtests; `npm run bots` clean, `npx play-bots mutate` 11/11 | citr-v28 |
| 2026-12-04 | **The play bots** from `arti47/play-bots` (v1.2.0, installed with its `init`) and ported to this game. Every control a player uses and every figure the referee needs carries an invisible `data-bot` tag (`ui.botTag`); nothing a player sees or does changed. Five modes — solo, co-op 2/3/4 on one device, solo with Manual dice — playing whole cases from a blank app to a closed one, three cases a campaign on a full run. A referee written from `docs/rules/`, not from the engine, checks 36 of the book's 60 rules from the screen (test sums and bands, consequences and their effects, fatigue overflow, danger on every move, halving and doubling, the investigation roll, threats acting and being marked, rest, obligations, the clock and the day, truth reveals, the solve, red herrings, experience, the career's danger carry, creation, the decks); 17 are gaps and 7 manual, each with its reason in the inventory. Ten mutants planted in the served files are all caught. | `npm run bots` clean in all five modes, every checked rule exercised; `npx play-bots mutate` 10/10 caught; full smoke; unit 69; interaction, walk, scan, deploy path; solo, guided, manual-dice and co-op playtests | citr-v27 |
| 2026-10-13 | **The Story: the scene is the journal.** Playing and journalling were two places — the Table pressed buttons, the Notebook logged them — so writing was paperwork after the game. Now the Table tells the case as it is played (new `src/story.js`): every engine event becomes a beat with a sentence in the case's own nouns and its dice as a chip that opens to the exact arithmetic; under each beat of the scene in play is an **Add a line…** seeded with a two-word oracle prompt, saved as you type and kept through an undo; each scene is a chapter with its mark and day, ended by the clock; the book's two questions are the scene's opening beat with the oracle's words already out as tiles; the pen at the foot keeps your line or asks the oracle. Dialogs on the Table are cards in the page (`#live`) — choices, rolls, prompts — with the Next button stepping aside, and a card holds its beats back until it closes so nothing is told twice; only the day turning, the case ending and reference sheets stay whole-screen. The Notebook files every case as its story, the one in play pointing back to the Table; the text export reads the same. Journal entries carry `meta.case`, the cap rises to 2,000, and the old framing card and its helpers are gone. Engine untouched: every sentence's figures are read off the event, and the mechanical line is kept as the entry's text. | one smoke block (8ak), watched failing against v25; ~20 older checks moved from the framing card, journal story view and full-screen decisions to the story; full smoke with the floors sweep; unit 69; interaction, walk, scan, deploy path; probe; solo, guided, manual-dice and co-op playtests (the driver writes with the pen and reads no story text as a control); eyes-on in both themes | citr-v26 |
| 2026-10-08 | A toast never went away. Its hidden state slid it down 150% of its own height, which is less than the height it is lifted to clear the dock, so "Everything erased." and every other toast stayed parked on the Next button for good. Hidden is now invisible (opacity and visibility, after the slide), and both toasts sit above the dock by its measured `--dock` height instead of a fixed 84px that an opened or warning guide outgrew. | one smoke block (8aj), all four checks watched failing; full smoke; unit 69; deploy path; interaction, scan, walk; probe; solo and guided playtests | citr-v25 |
| 2026-10-08 | **The Table and the Moment** — the interface rethought, the engine untouched. Three tabs (Table · Notebook · Book) and a gear; every other screen a drawer with a way back, no sub-tab bars. The Table is a case strip over a desk of four drawn objects; the scene picker is four tiles. Rolls, scene openings, the day's turn and the solve are full-screen Moments: the outcome as one big word, events dealt like cards, the dawn and the reveal on their own ground. The guide is one line above the Next button, which a first session points at; the numbers are drawings with no labels; helper prose and links fold under one **More**; the investigator is a card that turns over; clue sets sit on a corkboard; a blank app is three illustrated panels; Settings is Game rules and Look with the rest folded; night is the default theme. Found on the way: a guide that warned or was opened grew the dock over the foot of the page (now measured into `--dock`, guard watched failing), and a toast could cover the button you scrolled to; `centreInScroller` lost its last reader and went. | one smoke block of 30 checks (8ai), watched failing; the dock guard watched failing; ~60 older smoke checks rewritten to the new shell without dropping a rule check; unit 69; interaction, walk, scan, deploy path; probe 15 routes at 44px, 0 overflow; solo, guided, manual-dice and co-op playtests; eyes-on in both themes | citr-v24 |
| 2026-10-08 | The parts linked to each other. The Rules screen claimed "where a screen automates something, it links back here" and only the numbers bar did — now every screen that automates a rule links to it, and every rule links to the screen that does it. The mystery sheet showed clue sets, the truth, threats, the scene, rivals and decks with no way to any of them; Home's problem and clue sets, Play's problem and keywords, the tutorial's ten steps and the story's scenes and oracle lines were the same. One `LINKS` table in the router, `ui.xlink`/`ruleLink`/`attachLinks`, `RULE_HOMES` in the rules screen. Engine untouched. | one smoke block of 19 checks, all watched failing against v22; unit 69; full smoke; layout probe (links held to the 44px floor); interaction, walk, scan, deploy path; guided, solo, manual-dice and co-op playtests | citr-v23 |
| 2026-09-29 | Fourth UX/UI audit, 19 items. **Defects:** Journal's view switch cut "Everything" to "Everythi…" — a segmented option now sizes from its own label; Careers broke experience across three lines under floating tokens; the deck art pushed **Clue deck** off a 360px screen; the scene picker's guide said "Truth" while its blue bar said "Investigation"; the oracle's idle tiles wrapped. **The numbers:** each is a button opening its rule (drawn, with the library's own text and a link to the entry); truths fill a card; the clock's empty segments are outlined at the 3:1 a graphic needs — its guard first measured an alpha colour as opaque and passed, and was fixed to composite before it was trusted; drawings sit beside the number so five fit at 360. **The result dialog:** outcome stamp, a glyph per event line, each consequence's strip under its line, and a pinned footer. **Choosers:** pips and an odds strip per approach (proportions from `TEST_OUTCOMES`, the under-danger share hatched, percentages on the label); a new clue's prompts as tiles. **Why?:** each ending as a meter — the consequence one bracketing how far 1d6 plus the strongest threat can reach toward 9 — and the guess worth as three marks. **Frame:** a lens in both search fields; Home's attributes as one row of tiles; a tab's screen wipes in from its own side. Found on the way: a slide from the right widened the page for a fifth of a second — the overflow check caught it at all three widths, and it is a clip wipe now; and pips were inline `<i>`s with a size they could not use outside a flex row, so the chooser drew a sliver. | one smoke block of 20 checks, all watched failing against v21, plus the pip-size check watched failing on the first fix; full smoke; layout probe; interaction, walk, scan, deploy path; guided, solo, manual-dice and co-op playtests; eyes-on in both themes | citr-v22 |
| 2026-09-28 | Third graphics pass, 30 items. **Defects first:** a rival's slot on Home was a cube scaled to half size that sheared into stray edges — it is a flat CSS-pip die now, and the first attempt at that was an inline `<i>` whose width the browser ignored, caught on the screenshots and guarded by size; the Manual dice setting and the face distribution both still said dice were *typed*, false since v20; Play's ready keywords lacked the tag the sheet has; the mystery sheet wrote threats, rivals and decks as text where every other screen draws them; a false lead was a torn card back with no rank on it. **Typed glyphs drawn:** the header's ↶ and ◑ (the theme button now shows sun, moon or system), the guide's ›, the accordion's +/–. **New drawings:** a glyph in each stage node, on the scene heading, on each threat, on the framing buttons, on every settings switch, rules section and table, and on the backup's two buttons; a mark on every toast; the clue deck and truths in the numbers as a stack and a card; the reveal stamps each set-aside card named or missed after it lands; the investigator wizard fills in an index card and draws 2/1/0 as pips; the mystery wizard carries genre glyphs, draws a difficulty as the truth deck it builds, and shows blanks until a roll lands with its d66 dice; closed cases as folders with the date on the tab; Home's investigator card with pips, a small fatigue track and the clock; experience as tokens and Current under the seal; the oracles' idle state; the roll log with its dice; the face distribution as bars; people and places as index cards; a case file and mark boxes on the printed mystery sheet; and the guide's sentence arrives when the step changes and never on a re-render. `ui.section` takes a node title; `ui.actionToast` takes a mark. Found while fixing: the small fatigue track reused `.box`, the sheet's tap target, and failed the 44px floor on Home — it is its own class now. | one smoke block of 36 checks, all watched failing against the previous source, plus the rival-die size check watched failing on the first fix; full smoke with the floors sweep; layout probe; interaction, walk, scan, deploy path; guided, solo, manual-dice and co-op playtests; eyes-on in both themes | citr-v21 |
| 2026-09-28 | Second graphics pass, 22 items. **Two controls replaced by their drawings:** manual dice are tapped, not typed — six faces per die, the dialog closing itself on the last one — and the solve's three dropdowns of twelve options each are gone: the face-card grid is the picker, numbered as you tap, a second tap taking a card back. The solve's "What you know" had also been showing the ruled-out cards directly under "Still unseen"; that hand is gone. **Dialogs draw what they say:** the investigation roll's die on its own banded strip, the rest's die with the boxes it empties draining one after another, a truth scene turning its revealed cards over in sequence, the joker, the doubles on two dice, the re-roll's two pairs side by side, a gained keyword swinging in as a tag. **Small marks:** attributes as pips out of three, benefit costs as pips lit to your experience, oracle words as tiles, every d66 index as two CSS-pip dice (the numeral kept visually hidden, and searchable), a table roll landing as two tumbling dice, the tutorial as a route of ten marked steps, sun/moon/system and a cube on the settings, keyword tags and obligation roofs on the sheet, a scene mark and an oracle die in the story, pips and a clock disc on the printed sheets. **Frame:** the icon paints before the scripts load; the active tab is filled; the genre watermark drops to 5%/7% and fades out toward the top. Harnesses tap dice and cards instead of typing and selecting; the playtest driver gains `roll` and `card`, and the tap-target list gains `.pick-card`. **Found on the way:** a table roll printed `nullnull` under every result — `replaceChildren()` writes a null out as the word — since the filter notes were added; a declined update toast could come back on the same load, because the new worker and the shell check both report one deploy — an offer is now made once per load, and only **Check for updates** puts a declined one back; a smoke fixture that did not reset `ended` after live rolls, which failed a glyph check about one run in three; and the manual-dice playtest counted the table's own dice against its dialog budget, calling a legitimate chain of three acting threats a stall. | one smoke block of 31 checks and one of two, all watched failing against the previous source, the null-text one included; the declined-toast guard watched failing; full smoke; layout probe; interaction, walk, scan, deploy path ×5; guided, solo, manual-dice and co-op playtests; eyes-on in both themes | citr-v20 |
| 2026-09-28 | Graphics: state drawn as the thing it is, in one hand. New `src/art.js`. **Data graphics**, each labelled with the state it shows: the twelve face cards as a grid leading the case board — the deduction was two sentences; the decks as stacks; a threat's marks as boxes and its level as a meter; danger on a banded gauge; every roll on a strip of its possible totals, with the danger it had to clear marked; each consequence on its strip with the case-ending 9; the yes/no on a die and its bands; closed cases as three marks; rival slots as the die they return on; the stages as the book's p.26 flowchart, only the current one named so it fits 320px whole. **Glyphs** in the tab icons' family: the four scene types, the signature seal in place of a typed ★, a dawn at the day's turn, a mark on each day of the story with a drop cap opening it. **Cards:** the unused card back is designed at last — the icon's rain on card stock, in ink rather than the truth blue it used to spend; truths stand upright and pinned instead of turned on their side; open sets are fanned like a held hand; a false lead shows the card it was, torn. **Atmosphere:** the problem as a case file with a tab, a clip and a stamped number; drawings in every empty state; rain on a window on the first screen; a pool of light behind the reveal; the case's genre faintly behind every screen. **Motion**, once and only on a change: a clue card comes off the deck in its dialog, a fatigue box is stamped, a clock segment sweeps, danger counts — its guard caught a header node keeping its class across renders it was not part of. `testScale` needs the danger a roll faced before the halving, so `attributeTest` now returns it. | two smoke blocks of 41 checks, all watched failing against the previous source; the text sweep over every new drawing in both themes; layout probe 15 routes, 0 overflow, 44px; interaction, walk, scan, deploy path; guided and solo playtests; eyes-on in both themes | citr-v19 |
| 2026-09-28 | Second UX/UI audit, and what the first one left half-done. **The floors were sampled, not swept:** `--ink-3` was tuned against `--panel` and measured 3.85:1 on `--panel-2`, under every one of the 1,224 d66 indices; the size check named five selectors while `.action-context` (the subtitle under every action button), `.defrow` labels, every `.pill` and the roll log's timestamps sat at 10.2–10.9px; the header's warning labels were still faded with opacity. `tests/floors.mjs` now walks every rendered text node on all fifteen routes in both themes — 136 misses on its first run, six classes, all fixed — and card faces are exempt by name rather than by accident. The one-primary guard covered six routes, not fifteen: Careers had seven. **A broken state:** an opened "What this screen does" collapsed to a bare `?` on the heading's baseline. **The guide named controls that were not there:** "Create the investigator" on step one of four, and the live scene's step on the new-mystery screen and the solve. It now reads the wizard's own step list, is silent on the solve, and folds on a blank app where the onboarding card already says it. **Controls:** both wizards' pickers are segmented radiogroups; the wizard's clipped pill row that looked like the section nav is a four-part progress bar; a blank app's Case nav no longer offers three empty tabs; the Current pill left the button row it shared with Delete; a struck signature keyword says struck and not four things. **The reveal** — the game's climax — puts the three set-aside cards on a stage of their own at twice the size and turns them over one after another; its own guard caught the stagger being flattened by a later `animation` shorthand. **And one found by accident:** an edit landing mid-run raised the update toast, and it sat exactly on the action bar — both toasts were pinned at the bar's own height, so a deploy arriving mid-scene would have covered "Get out". With an action bar present they now ride above it. | the sweep, watched failing at 136; one smoke block of sixteen checks, fifteen watched failing against the previous source; layout probe; interaction, walk, scan, deploy path; guided and solo playtests; eyes-on in both themes | citr-v18 |
| 2026-09-28 | A UX and UI audit of the whole app, and the 37 things it found, fixed. **The frame:** a home-screen install put its header under the status bar (no `env(safe-area-inset-top)` against a `viewport-fit=cover` viewport); the section nav never scrolled the pill you were on into view, so the tab you were reading was the one the right edge cut off; `--ink-3` carried every small label in the app at 3.0:1 by day and 3.9:1 by night; those labels were 9–11px; struck states were opacity on top of muted ink; a forced theme left `color-scheme` and the `theme-color` meta on the system setting; the numbers followed five of the six screens that show a case. **The hierarchy:** the guide was the same full card on all fifteen routes — 40% of the first viewport on Tables and Settings, where it talks about a scene you are not in — and it pushed the stage rail, the one piece of state a scene turns on, below the fold on Play; the premise sat behind a closed accordion mid-scene; "What this screen does" was a band across every screen rather than a `?` beside its heading; four fixed bars were a third of a small phone. **The controls:** blue meant both "the action this screen wants" and "the option you picked", so Journal had four primaries and Tables seventeen; option sets were loose button rows, now one segmented radiogroup each; feature flags are switches; the table search can be emptied and says what it found; a focused primary had an accent ring on an accent fill; screens thousands of pixels long had no way back to the top. **The surface:** the body read at 15.2px against 16px fields; the clock was spelled out in the header while its dial sat two screens away; panels were flat fills, and now take grain by day and stop short of opaque by night so the rain carries on behind them; dialogs and screens arrive rather than appear; all of it rides `Settings.depth`. **Installing it:** one SVG declared `any maskable`, which the launcher that masks it crops — there are two now — plus shortcuts, `display_override` and the iOS standalone meta. And the title bar is an ink drop, because the amber dot spent the one colour that is supposed to mean danger. Two things found while fixing the rest: the layout probe's list of what counts as a tap target was hand-kept, so the new 38px segmented control measured as 44px and passed — `tests/controls.mjs` now holds that list once, the way `routes.mjs` holds the routes — and centring a scrolled row with `scrollIntoView` drags every ancestor with it, which threw the page back to the top on any re-render below the fold. | six smoke blocks and seven unit invariants, all watched failing; layout probe 15 routes, 0 overflow at 320/360/390, 44px floor; interaction, walk, scan, deploy path; guided and solo playtests; eyes-on in both themes | citr-v17 |
| 2026-09-23 | Depth, drawn rather than imported. A die is a cube now: six pip faces, tumbled and landed on the number rolled, lit from the upper left and marked on its own faces when it comes up doubles; the solve turns its three set-aside cards over; the clock is a disc with a dome rather than a pie chart; the fatigue boxes sit in a well; and the night rain falls, one composited layer translating by exactly one tile of its own gradient so the loop is seamless. All CSS transforms and gradients — no dependency, no build step, nothing to download, and the lighting achromatic so colour still means what it meant. `Settings.depth` takes every bit of it away in one attribute, and building it found the reduced-motion rule matching `*` but not `*::before`/`*::after`, so the rain would have kept falling for the one player who had asked it to stop. Recorded as product decision 11: a WebGL library would have been the app's first dependency, its first build step and a megabyte of cache, to animate a table nobody looks at. | two smoke blocks, both watched failing (the second caught the pseudo-element gap); layout probe clean at 320/360/390; interaction, walk, scan, deploy path; guided and solo playtests; eyes-on in both themes, on the screen and inside a result dialog | citr-v16 |
| 2026-09-20 | Data library and engine: 34 d66 tables, both decks, tests, consequences, lifecycle, career storage with undo. | 38 unit invariants | citr-v1 |
| 2026-09-20 | The app: 14 routes, both wizards, the scene loop, clues, the solve, tables, library, tutorial, journal, settings. Fixed a toast that swallowed taps, `[hidden]` losing to `display:flex`, and a choice dialog that resolved its cancel path before the chosen value. | smoke clean at 320/360/390 | citr-v1 |
| 2026-09-22 | The book's two sheets, as the app's own. The mystery sheet is a screen now — problem, danger, the scene, every clue set, the truth, threats, rivals and both decks on one page — and it only shows: Case, Clues and Play still own every action, because a fourth surface that could also change things is how two screens end up disagreeing. Both sheets also render as one standalone HTML document to print, keep or hand to someone without the app, which closes the last template backlog item; the three set-aside cards are deliberately not on it. Building it found a latent crash on the ended-mystery branch and, behind that, three harnesses each keeping their own copy of the route list, so the new screen was measured by none of them — they read `tests/routes.mjs` now, which reads `main.js`. | one smoke block, watched failing, including the ended-mystery branch; 15 routes measured, not 14 | citr-v15 |
| 2026-09-22 | Second pass over the book, into the chapters the first pass had not reached: the oracles, danger, creation and the nine-page worked example. One defect: a two-word subject oracle rolled action and focus, where Ch.4 says to roll "the first two tables" — action and descriptor — and keep focus as the optional third. Two words now read as a verb and an adjective, which is a prompt, instead of a verb and a noun, which is nearly an answer. Recorded as ruling A25 rather than a plain fix, because the Ch.2 worked example does roll action and focus: it is the same passage that rolls 2d6 against the 1d6 yes/no oracle (A11), and the same precedent applies. The yes/no bands, danger's definition and the creation steps all matched. | one smoke block, watched failing | citr-v14 |
| 2026-09-22 | Audited against the rulebook itself for the first time since extraction — recovered from the session transcript, since it was never a file. The engine came back clean: every mechanical rule matched, and all 1,224 extracted table rows matched the book verbatim but for three apostrophes normalised on purpose. Three findings, all in the record rather than the code. Four entries in the ambiguity table were not ambiguities at all — the book states them outright — and claiming them overstated how much the app had invented; they are struck rather than deleted so the ids stay stable. Two genuine contradictions **in the book** had never been recorded (A23: the consequences table says 9+ ends the game, the solve chapter says 10+; A24: the chapter and the Quick rules disagree on what the day boundary clears) — the app had silently taken the right side of both. And one rule was simply unimplemented: setup step 6, "Begin play with an investigation scene". | one smoke block, watched failing; the rulebook cross-check is scripted in `tests/unit.mjs` guidance and re-runnable | citr-v13 |
| 2026-09-22 | Read back against the build template, and closed the six places the app had drifted from it. Both house aids now live in `data-house.js` behind the `HOUSE_AID` flag the template asks for (§2.2), and every surface reads its label from there instead of retyping it. A failed stage test — the one roll made over and over — offers **Try it again**, which repeats it without walking back through the actor and attribute choosers (§14.1). And four decisions the template says to take consciously rather than by default were taken and written down: no sound or haptics, no portraits, homebrew yours to write but never mixed into the extracted tables, and why the solo assistant is split across `framing.js` and `coach.js` instead of the template's single `solo.js`. | one smoke block; the retry assertion watched failing. Adding a shipped file also turned up a deploy test that kept its own copy of the shell list — it reads the worker's now | citr-v12 |
| 2026-09-22 | Six ways the app lost what the player had made. The game's own half of the conversation was thrown away everywhere it spoke — the framing card's oracle words, the doubles event, the day's event, the Oracles screen, and the clue prompt behind a description you skipped; all of it now reaches the journal, and an undescribed clue set shows the prompts it was given. A case that runs over days had nothing to come back to, so Home and the scene picker carry **Where you left off**. The journal could not be read as a story: it now has Story / Everything / Rolls, oldest first with the machinery out of the way, and saves as a text file. The Clues tab gained the case board — what is ruled out, what a guess is worth now, and what is worth doing. A cast list, labelled a house aid, remembers the people you invent. And the undo button, twenty steps deep all along, now says so. | two smoke blocks, both watched failing; the full playtest matrix | citr-v11 |
| 2026-09-22 | The app could be played correctly and could not be learned: the sequence of play lived in a tutorial you had to go and read. New `src/coach.js` — a guide above every screen that says what to do next and what it costs, derived from state so it cannot go stale, naming the real control instead of duplicating it, with a **Why?** that lays out your other options, how near each of the four endings is, and what a guess is worth if you stop now. A blank app now offers **Start playing**: one tap rolls an investigator and a case through the wizards' own paths and deals you into the first scene. Stage button labels moved into `data.js` so the guide and the play screen name one control, not two. | one smoke block watched failing; `--guided` plays a whole session from a blank app to a closed case pressing only what the guide names | citr-v10 |
| 2026-09-21 | Played one session properly — reading the fiction, choosing from it, writing after every beat — and read the record back. Every test line in the journal was arithmetic that does not work (`4+5 = 11`), because `attributeTest` never returned the attribute it had just added; the re-roll comparison, whose whole job is to let you choose between two outcomes, printed the same broken sums. And a rest or obligation scene asked the book's two questions above a single "Done": no field, no oracle, nothing reaching the journal. Also played the two configurations the first pass skipped — co-op and typed dice — across twelve sessions, with no findings. | two smoke blocks, both watched failing; twelve seeded sessions in four configurations | citr-v9 |
| 2026-09-21 | Played a session rather than pressed one, on five seeds: three stalls. A scene you had ended could only be ended again, so from the first scene onwards the picker never came back and the clock ran on for fifty days. The re-roll keyword could be paid for with the keyword the failed test had just handed over, which the re-roll's own undo took back — it threw and swallowed the test. And an investigator with every attribute struck was told to rest and given no way to reach a rest scene (ruling A22). New `.playtest/` driver and seeded session runner; `npm run playtest`. | three smoke blocks, each watched failing; five seeded sessions from creation to a closed case | citr-v8 |
| 2026-09-21 | Control sweep against the sequence of play: the premise folds mid-scene, the Clues tab plays the truth scene instead of pointing at Play, scenes the rules forbid are dimmed with the reason, Careers offers the next mystery, Settings ends on the destructive section, and the tables run in play order. | one smoke block covers all six; two watched failing | citr-v6 |
| 2026-09-21 | An installed app could get stuck on an old version: nothing checked for updates on resume, the worker script could come from a stale HTTP cache, and a deploy that did not change the worker was invisible. Now checks on boot, on foreground and from a Settings button; `updateViaCache: "none"`; the worker re-checks every shell file and keeps what changed; and a new version waits for the player instead of taking over mid-scene. New `src/updates.js`. | `npm run sw` covers both deploy shapes, the worker-untouched one watched failing | citr-v6 |
| 2026-09-21 | The scene picker's buttons were inline-sized in a bare div: touching, and one narrower than the others. It is a `choice-list` now, a `.choice` is always full width, and a lone button inside a card spans it. | smoke asserts one width and real gaps between stacked choices; watched failing | citr-v3 |
| 2026-09-21 | Visual pass over the whole app: a serif/sans split with tabular figures, a warm-paper light theme and a deeper night theme, hairline panels instead of stacked boxes, drawn dice pips, real card faces, an SVG clock dial, danger and fatigue meters in the header, and one set of inline-SVG tab icons in place of five borrowed glyphs. Added `npm run shots`. | smoke, interaction, walk, probes and the deploy path clean; overflow at 320px fixed | citr-v3 |
| 2026-09-21 | The update prompt is a toast with a Reload button rather than a modal, so a new version never interrupts a scene; dismissing it is offered again on the next load, and the waiting worker is checked at boot. | `npm run sw` asserts the toast, that it blocks nothing and clears the tab bar, and that a dismissed update is never lost; watched failing | citr-v2 |
| 2026-09-21 | A roll no longer throws the screen back to the top: the router keeps the scroll position when re-rendering the route you are already on. Settings gains two clean slates: put down this case (keeps the investigators, journal and history) and erase everything (two confirmations). | 61 unit invariants; smoke asserts the kept scroll and both resets, the scroll guard watched failing | citr-v2 |
| 2026-09-21 | Audit cycle 12: every pass clean at 59 invariants and thirteen browser checks, with co-op and the framing guidance in. | full cycle, no findings | citr-v2 |
| 2026-09-21 | Chapter 3's last uncontrolled permission: an investigator you already play can join a co-op case unless they are mid-mystery (ruling A21). A unit fixture no longer ships jokers, which was failing an unrelated rules test about once in a hundred runs. | 59 unit invariants; interaction, scan, smoke, walk, probes and the deploy path clean | citr-v2 |
| 2026-09-21 | Co-op (Ch.3) in full: a career now holds a party sharing one mystery, one clock and one danger track; shared and individual rounds; threats attached to whoever drew them; per-investigator obligations, fatigue and experience. Old saves migrate into a party of one. | 58 unit invariants; co-op and legacy-save checks in the browser; interaction, scan, walk and probes clean | citr-v2 |
| 2026-09-21 | The book's solo guidance surfaced: every scene opens with its two questions and an oracle, the answer goes to the journal, and the recording methods sit on the journal screen and in the library. New `src/framing.js`; `sceneFraming` defaults on. | smoke: setting the scene | citr-v2 |
| 2026-09-21 | Audit cycle 8: every pass clean — unit, dead-data, smoke, interaction, walk, probes and the update path. Ruling A16 recorded for the career danger carry-over. | full cycle, no findings | citr-v1 |
| 2026-09-21 | Engine read-through: only some of the paths that remove a clue card noticed the deck running out. One `checkDeckEmpty` now guards them all. | 47 unit invariants; guard watched failing | citr-v1 |
| 2026-09-21 | The content filter leaked about one roll in forty; a blocked row now redirects the roll and says so. Added a service-worker update-path test (`npm run sw`). | 45 unit invariants; interaction, scan, walk, probes and the update path clean | citr-v1 |
| 2026-09-21 | Optional-rules read-through: drawing a joker threw and ignored the player's choice (the picker is async and was not awaited); manual dice now cover consequences, threats and rest; two career benefits ask what the book asks. | 44 unit invariants + a joker fixture driven through the UI; both guards watched failing | citr-v1 |
| 2026-09-21 | Ability sweep: the re-roll keyword was prose, not an engine path. It now undoes the test, re-rolls, and applies whichever outcome the player keeps. Journal and roll log save themselves. | 43 unit invariants; smoke asserts the offer; interaction, scan and walk clean | citr-v1 |
| 2026-09-21 | Flow walk: journal and roll-log entries written outside a transaction never reached storage. Both records now save themselves. `npm run walk` added. | 41 unit invariants, guard watched failing; flow walk clean | citr-v1 |
| 2026-09-21 | Rules read-through: danger was charged for ending a scene as well as for moving between stages (ruling A14), and a rival removed by a keyword stayed on the rival list. Rulings A12–A14 recorded. | 40 unit invariants, both guards watched failing | citr-v1 |
| 2026-09-21 | Audit tooling and what it found: keyword actions, end triggers, rival slots, rival replacement and the new-obligation experience were all data with no engine. Wizard drafts no longer leak between careers. Tap targets raised to 44px, the roll log folds, the sheet leads back to the scene, keywords are reachable mid-scene. | unit + smoke + interaction + dead-data clean; probes re-read | citr-v1 |
