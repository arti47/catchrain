/* Caught in the Rain — the understanding checks (npx play-bots understand, since play-bots 1.8.0).
   The screens are the UI checks' twenty (adapter.ui.screens); this block only tells the checks how
   this app is built. Fix the app's words, not these settings; `accept` holds only what the owner
   has accepted, with the reason. */
module.exports = {
  sel: {
    // A card on the Table is a beat in the page (role=group, CLAUDE.md §3 "Dialogs on the Table are
    // cards in the page"): the page, its tabs and Undo stay live around it, so it is not a dialog
    // and needs no close of its own. Only a whole-screen Moment (role=dialog) is.
    dialog: "[role=dialog] .modal-card, dialog[open]",
    // The oracle's two words under a beat's line, with their small "Ideas" label.
    idea: ".line-ideas",
  },
  hint: "A solo detective game: you roll dice to get through scenes, collect clue cards, and at the end name three cards as what really happened.",
  accept: [],
};
