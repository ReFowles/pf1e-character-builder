# pf1e-character-builder

A Pathfinder 1st Edition character sheet web app. It works offline, saves to your browser, exports and imports JSON, and prints (or saves as PDF).

## Features

- **Tabs: Core and Character** (plus optional Spells, Companions and Mythic). The layout follows `character-sheet-mockup.pdf`. On narrow screens the sections stack in one column; drag them into your own order under **Settings → Layout & print**.
- **Live calculations.** Ability scores, size (including Enlarge/Reduce Person, which also scale weapon dice), class levels, armor, conditions and macros flow into AC, saves, attacks, CMB/CMD, skills, HP, carrying capacity and spell DCs. Hover a number to see its breakdown. Skill ranks to spend take bonuses like any other stat, and the optional Background Skills rule (**Settings → Rules**) adds its own pool of ranks with the Artistry and Lore skills.
- **Macros.** Toggle Power Attack, Flanking, Heroism, Haste and more from a built-in library, or write your own effects against any stat key. Values can be formulas such as `-1 - floor(@bab / 4)`. Extra dice can ride along with weapon damage, attack rolls, saves or skill checks (Sneak Attack, Inspiration), and one macro can build on another's dice with `@macro.sneak-attack.dice`. Always-on feats (Improved Initiative, Iron Will, Toughness…) aren't macros: picking the feat adds its bonus to the right section.
- **Class progression and level-up checklist.** The table button beside a class shows its progression table: BAB, saves, class features, spells per day, and the feats and ability increases every character gets. Levels you have are highlighted. Pick archetypes there; their features replace the ones they change (struck through). Picking a class opens its table. **+ Level** opens a checklist beside the sheet covering hit points, favored class bonus, skill ranks, feats, ability score increases, new class features (tick one to add it to Class Abilities) and new spells. It shows what was updated for you (BAB, saves, caster level) and can be reopened from the checklist button by Level.
- **Rules database.** Search more than 3,000 spells, feats, weapons, armor, gear and magic items, then add them to the sheet. Picking an entry copies it into the character, so you can edit it freely.
- **Wealth tracking.** Every item, weapon, armor piece and magic item has a gp value. Equipment totals carried weight and overall character wealth.
- **Mythic (optional).** Turn on the Mythic tab in **Settings** to track tier, path, mythic power, surge die (with feat upgrades) and Mythic Paragon. Mythic hit points, Amazing Initiative and ability score increases feed into the rest of the sheet.
- **Companions (optional).** Turn on the Companions tab in **Settings** for familiars, animal companions (and mounts, plant or vermin companions), eidolons (chained and unchained, with base forms and an evolution pool), phantoms (emotional focus, ectoplasmic or incorporeal), drakes and other creatures. Each follows its progression table from the master's class level; a species picker fills in animal companion and familiar stat blocks. Familiar and animal companion archetypes come from the rules data or are typed in: the standard abilities they replace come off the list and their own arrive by level.
- **Spells (optional).** Turn on the Spells tab in **Settings**. Each casting class gets its own "[Class] Spells" section; add more (including "Other" for racial or item spells) from **Settings**.
- **Dice.** Click initiative, saves, attacks, skills, ability modifiers or caster level to roll d20 plus the sheet's bonus; weapons roll damage and criticals. A roll log (chat-style drawer with a quick tray for the seven standard dice) keeps the history with each roll's breakdown. Optional 3D physics dice via dice-box in Settings.
- **Campaign Notes.** A rich text page (headings, lists, task lists, tables, links) saved with the character; left out of print unless you turn it on in Settings.
- **First visit.** A short walkthrough points at the Edit and ℹ buttons, the dice log and the Settings tab once per device; replay it from Settings → Help.
- **Edit mode and info.** Each section's pencil button reveals its add, reorder, remove and database-search controls; values are always editable. The **ℹ** button collects every breakdown and rule note that's otherwise only in hover tooltips, so it works on phones too.
- **Configurable.** Collapse any section, or hide it on screen or in print (the gear tab, **Settings**). Dark mode follows your system until you toggle it in Settings; printing always uses the light theme. Printed dynamic tables include one blank row for handwritten additions.
- **Multiple characters.** Create, duplicate and switch between characters. Use **Export JSON** for backups.
- **Offline.** It's a PWA: after the first visit it runs with no network connection.

## TODO

- **Desktop section layout.** Let users place each section in the left column, right column or full width, and order them, on desktop (and so in print). Keep the paired rows (Character Info with Currency, Hit Points with Ability Scores, Bio and Traits beside Portrait) as locked groups. Core's spillover layout (`src/lib/ui/spillover.ts`) already works on this left/right/wide model; Character and Mythic would move off their fixed `grid-template-areas`. Print breaks need checking with `pnpm shots --pdf`.
- **Formulas in notes.** Let notes and other text areas hold formulas that resolve: typing `/formula` inserts an inline chip that opens a modal where the formula is set, and the chip then shows its result as its label.
- **Links in notes.** A slash command and chip for hyperlinks. Clicking it follows the external URL, so it needs a small gear button (or similar) to edit the address and label.
- **Compendium references in notes.** A slash command and chip that point at a compendium entry (a spell, feat, trait, item…), opening it in the compendium dialog.
- **Compendium browser.** Browse the rules data by kind and category without having to search for a name first.
- **Custom compendium entries.** Let players make their own races, classes, traits, feats, spells, items and so on, saved on the device and offered in every character's pickers like the bundled data. These would need a place in a device-wide export (a Device Settings backup) so they can be carried between devices.
- **Easy-apply bonuses from traits.** Character traits that grant a fixed mechanical bonus could offer a one-click way to add it, instead of entering the bonus row by hand.

## Development

```sh
pnpm install
pnpm dev          # http://localhost:5173
pnpm test         # unit tests (rules engine and data migration)
pnpm check        # type check
pnpm build        # production build with service worker
```

### Verification scripts

These need the dev server running, plus Google Chrome:

```sh
pnpm checks                                    # drives the UI and asserts derived values
pnpm shots --fixture scripts/fixtures/valeros.json --slice 1400 --pdf
```

Screenshots and `sheet.pdf` go to `.shots/`.

### Rebuilding the rules data

`public/data/*.json` is generated from three Foundry VTT compendia (OGL 1.0a game content):

- the [Foundry VTT PF1 system](https://gitlab.com/foundryvtt_pathfinder1e/foundryvtt-pathfinder1) packs: spells, feats, items, races and the base and unchained classes;
- the pf1-content module (GitLab project 47251054): the remaining feats, character traits and drawbacks, animal companions, familiars and eidolon evolutions;
- the pf1e-archetypes module (GitLab project 47896698): prestige classes and archetypes.

Both modules are GPL-3 code wrapping Paizo Community Use / OGL game data; only the data is imported. Each download comes with its own `OGL.txt`, whose Section 15 notices are merged into `public/data/OGL.txt`.

```sh
mkdir /tmp/pf1 && cd /tmp/pf1
curl -L -o packs.tar.gz "https://gitlab.com/api/v4/projects/foundryvtt_pathfinder1e%2Ffoundryvtt-pathfinder1/repository/archive.tar.gz?sha=master&path=packs"
tar xzf packs.tar.gz
curl -o foundryvtt-*/OGL.txt "https://gitlab.com/api/v4/projects/foundryvtt_pathfinder1e%2Ffoundryvtt-pathfinder1/repository/files/OGL.txt/raw?ref=master"
mkdir content && curl -L "https://gitlab.com/api/v4/projects/47251054/repository/archive.tar.gz?sha=main&path=src" | tar xz -C content
curl -o content/OGL.txt "https://gitlab.com/api/v4/projects/47251054/repository/files/OGL.txt/raw?ref=main"
mkdir archetypes && curl -L "https://gitlab.com/api/v4/projects/47896698/repository/archive.tar.gz?sha=main&path=src" | tar xz -C archetypes
curl -o archetypes/OGL.txt "https://gitlab.com/api/v4/projects/47896698/repository/files/OGL.txt/raw?ref=main"
cd -
pnpm import-data /tmp/pf1/foundryvtt-*/packs \
  --content /tmp/pf1/content/*/src --ogl-content /tmp/pf1/content/OGL.txt \
  --archetypes /tmp/pf1/archetypes/*/src --ogl-archetypes /tmp/pf1/archetypes/OGL.txt
```

Foundry links each class feature only at the level it's first gained. The importer (`scripts/import-data/progression.ts`) works out the levels where a feature improves or repeats from its scaling formula and its text ("every four levels thereafter"). It also works out which base features an archetype feature replaces from its "This ability replaces …" text; when a sentence names several features, each level stays with the feature it sits beside ("the exploits gained at 1st and 3rd levels, as well as magical supremacy"). Familiar and animal companion archetypes land in the same file under the class ids `familiar` and `animal-companion`, replacing the standard abilities by name. Prestige classes use the class table printed in their description.

`--content` and `--archetypes` are optional; with only the system packs the importer rebuilds spells, feats, items, classes and races and leaves the other files alone. Character traits (`traits.json`) come from pf-content's `pf-traits` pack; `--only traits` with `--content` rebuilds just that file (the packs directory can be one that doesn't exist). Alternate racial traits come from pf-content's `pf-racial-traits` pack, so races rebuilt without `--content` have none; the importer matches each one's "Replaced Trait(s)" line to the race's standard trait names. Racial traits that grant spell-like abilities ("can cast Dancing Lights, Darkness and Faerie Fire once each per day") get a `spells` list, with each name checked against the spell list so only real spells count; the race dialog adds each as its own entry in Abilities & Consumables. A race's Foundry `contextNotes` ("+4 dodge vs giants") become `notes` on its bonus keys, each tied to the trait that names it, and are applied as situational notes. `--only races` (a comma-separated list of output names) rebuilds just those files from whichever packs are present and leaves everything else, `OGL.txt` included, untouched. The OGL text for each root defaults to `<root>/../OGL.txt`. Buffs (`buffs.json`) come from the system `buffs` pack plus pf-content's and the archetypes module's: their changes become macro effects, context notes become situational notes, and anything the sheet can't apply is kept as text. Class features and feats keep Foundry's limited uses (`uses`: a max formula translated into the sheet's terms, and its period); shared pools (ki pool, grit, arcane pool…) are marked `pool`. The importer logs how many entries needed a fallback (for example a familiar whose ability scores or natural armor only appear in its stat block notes).

## Legal

This website uses trademarks and/or copyrights owned by Paizo Inc., used under Paizo's Community Use Policy. It is not published, endorsed, or specifically approved by Paizo. The rules data is Open Game Content under the Open Game License v1.0a. The license text is in the app's **About & licenses** dialog (Settings → Help & data) and in `public/data/OGL.txt`.
