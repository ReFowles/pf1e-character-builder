# Plans

Work that is designed but not built yet. Each plan says what exists today, what to build, where the data comes from, and what to check before starting. Build order is at the end.

Ground rules that apply throughout (from CLAUDE.md): the character stores inputs only, `derive()` computes every number, picked database entries are copied into the character, and the stacking engine handles every bonus. When automation isn't reliable, prefer a clear manual path over guessing.

---

## 1. Abilities & Consumables: fill it in automatically

**Today.** Special Abilities is a hand-entered list. Each entry has a name, a source, use counters (max can be a formula, per round/day/…) and notes. Two things now feed it: the race dialog adds racial traits with uses per day (aasimar daylight 1/day), and the class progression dialog adds features to Class Abilities only. Separately, Readiness has **Resources**: named pools (grit, panache, arcane pool, ki) with a formula max and a used count.

**Goal.** Players rarely type a limited-use ability or forget a consumable. The section becomes the one place to see "what can I still use today".

**Pools and abilities stay separate.** A pool is a shared budget; an ability is something you do. Ki pool, arcane pool, grit, panache, phrenic pool, burn and the like are **Resources** (Readiness), never Special Abilities. The abilities that spend them (ki strike's extra attack, abundant step, magus arcana, deeds) are Special Abilities that *cost* points from a pool instead of carrying their own counter. Abilities with their own budget (rage rounds, channel energy, bombs, lay on hands, wild shape, Stunning Fist) keep their use counters as today. One pool, one count, many spenders.

### 1.0 Pool costs

**Shipped.** `SpecialAbility.costs: PoolCost[]` (`{ resourceId, amount }`). A cost row shows the pool and what's left ("2 Ki · 3/5 left") with a Use button (off when the pool can't cover it), spending through `rules/pools.ts`. Edit mode picks the pool from `c.resources`; a deleted pool shows as "missing pool". "New day" also refills Resources. The rename ships with 1b, and `Resource.origin` with 1a.

### 1a. Class features and feats with uses

**Shipped.** The importer copies Foundry's `system.uses` onto `DbClassFeature.uses` / `DbFeat.uses` (`rules/usesFormula.ts` translates `@class.unlevel` to a `@class.level` placeholder, `@abilities.x.mod` to `@x.mod`, `@attributes.hd.total` to `@level`; 5 formulas didn't translate and were dropped). Pool features (ki pool, arcane pool, grit, panache, inspiration…) are tagged `pool` and go to Resources. Coverage: 70 base-class features (11 pools), 6 archetype features, 13 feats (Stunning Fist curated). `SpecialAbility.origin` / `Resource.origin` record where they came from. The progression dialog shows the current uses with "+ Resources" or "+ Abilities & Consumables"; the level-up checklist shows "uses now …" with "+ track uses"; picking a feat with uses adds its tracker; removing a class offers (in the toast) to remove its abilities and pools.

- **Not done.** Spenders aren't linked to their pool automatically: the packs carry no machine-readable link from ki powers or deeds to the pool, so the player adds the cost (1.0).

### 1b. Consumables (wands, scrolls, potions, flasks)

**Shipped.** The section is now **Abilities & Consumables** (id `special` and `specialAbilities` unchanged). `Item.consumable: '' | 'charges' | 'quantity'` is set when an item is picked (spell-built wands by charge, potions and scrolls by count, plus remedies and a curated list of alchemical gear in `rules/consumables.ts`), inferred for existing gear by migration 16, and editable as "Used up" in Equipment's edit mode. The gear picker now finds alchemical items the data files under weapons (alchemist's fire, acid, holy water). A Consumables group derives its rows from items on the character (bag of holding included, away items not); Use spends a charge or one from the stack on the item itself. An empty stack offers "Remove from gear"; an empty wand stays, dimmed.

- **Shipped with 3.** "Use + on" for a potion, scroll or wand of a buff spell.

### 1c. Abilities granted by items (bag of tricks, key of the second vault)

**Shipped.** The importer copies items' per-day and per-week uses (`DbItem.uses`, 50 items: bags of tricks, metamagic rods…) and their starting charges (`DbItem.charges`, 15: staffs, powder horns). Picking an item with uses adds a special ability linked to it (`origin = { kind: 'item', ref }`); charged items arrive with their charges, marked "By charge". Any item can get one by hand ("+ Special ability" in Equipment's edit mode). A linked ability shows only while the item is on you (worn, if it has a slot), dimmed in edit mode otherwise. Removing the item asks first and takes its abilities and macros with it; selling does too, and Undo restores them.

### 1d. Situational bonuses (not macros)

**Shipped.** `Character.situational` and `Macro.situational` hold `SituationalNote { key, text, source }`. `derive()` groups them under `d.notes` (and `SkillDerived.notes`); stats mark them † and list them in their tooltip and roll log, never in the total. Each section has a Situational list beside its bonus list. Races fill them from Foundry's `contextNotes` (`DbRace.notes`, dropped with replaced traits); Bless and Inspire Courage carry theirs as macro notes.

- **Still to do.** Items carrying notes while worn (a cloak's "+5 vs. cold"), alongside item-granted abilities (1c).

---

## 2. Items: deeper equipment support

### 2a. Magical items and auras

**Shipped.** `Item.aura: { school, cl }` (shown while `magic`); strength is derived from the caster level in `rules/items.ts` (faint 5th or lower, moderate 6th–11th, strong 12th–20th, overwhelming 21st+). The importer copies Foundry's aura school and caster level onto `DbItem.aura` (251 items), and spell-built potions, scrolls and wands take the spell's school and caster level. Equipment's edit mode has Ch., Aura and CL on the Magic line. Magic Items shows each item's aura and an Auras list by school of every magic item on the character.

### 2b. Selling and stashing

**Shipped.** `rules/selling.ts` prices a sale (half value; full for `Item.tradeGood`, set when a trade good is picked or ticked in edit mode; a wand by its share of 50 charges) and adds the gp to carried coins as gp/sp/cp. The Sell dialog asks how many from a stack and whether a container's contents go too (otherwise they fall out and stay). It's reached from the row's "gp" button in edit mode or its ⋯ menu outside it (which also toggles Away), and the toast offers Undo. Weapons and armor have `notCarried` (Away in edit mode): their weight stops counting, and stashing armor unequips it and keeps it off.


### 2c. Weapons and armor in Equipment

**Shipped.** Equipment lists weapons and armor under the gear as read-only rows (derived from `c.weapons` and `c.armor`, full value shown). A name jumps to Offense or Defense for editing (`ui/goToSection.ts`); the row's ⋯ menu sells (half the full value, via `sellGear`), stashes and hides them.

### 2d. Effects that become macros

**Shipped.** `ItemEffect.activated` ("switched" in Equipment's edit mode) takes an effect out of the always-on set and gives the item a linked macro (`Macro.origin = { kind: 'item', ref }`, `rules/itemMacros.ts`). The macro reads its effects from the item (so edits there carry over), only applies while the item is worn, on you and not used up (its toggle is disabled otherwise), and is removed with the item when it's removed or sold. Switched effects show as dashed chips in Equipment.

### 2e. Ammunition cost and weight

**Shipped.** `AmmoEntry` has per-piece `price`, `weight`, `masterwork` and `enhancement`. `rules/gear.ts` prices ammunition as its own kind (masterwork +6 gp a piece; enhancement 2,000 gp × bonus² ÷ 50). Ammo counts toward weapon weight (while the weapon is carried) and value, so spending it with − lowers both. In edit mode each ammo row shows Enh, Mwk, gp and lb per piece, and "Find ammo" picks from the items data (97 entries, already priced per piece).

### 2f. Hardness and hit points

**Shipped.** `rules/durability.ts` gives weapons, armor and shields hardness and hit points from the SRD table (weapons by construction, guessed from the name: blade, metal-hafted, wooden-hafted or projectile, and by size; armor at its bonus × 5; shields by type), then the material (hardness; adamantine a third more hp) and +2 hardness / +10 hp per +1. `hardness` and `hp` override the defaults (null = default); `hpDamage` is the damage taken. At half its hp an item is broken and `derive()` applies it: weapons −2 attack and damage, threat on a 20 only, ×2; armor and shields half their AC bonus and twice their check penalty. Edit mode shows Hardness and HP left / max; otherwise a chip appears once the item is damaged.

- **Not done.** Gear items (rope, chests) don't track hp; natural attacks and unarmed strikes aren't objects (by design). Two-handed metal-hafted weapons aren't in the SRD table and use the one-handed row.

### 2g. Special materials

**Shipped.** `rules/materials.ts` holds adamantine, cold iron, darkwood, dragonhide, mithral and alchemical silver, checked against the SRD (costs by item type with masterwork counted once where it's included, weight, check penalty, max Dex, spell failure, category step, hardness and hp per inch, DR overcome), with a unit test per material. `material` is on weapons, armor and ammunition (and weapons gained `handedness`, set when picked, which silver is priced by). Items keep their ordinary stats; `derive()` applies the material (weight, Max Dex, check penalty, spell failure, the armor category used for speed, adamantine armor's DR, silver's −1 damage) and `gearValue()` prices it. `plainPrice` inverts doubling materials too.

- **Notes.** The SRD gives no adamantine shield price, so those are priced as masterwork only. Darkwood's "2 lower" shield penalty and mithral's "3 lower" are read as the total reduction (they replace masterwork's 1, not add to it). "Custom" materials stay manual through notes.

---

## 3. Spells: a macro compendium

**Shipped.** The importer builds `public/data/buffs.json` (282 buffs from the system `buffs` pack, pf-content's `pf-buffs` and the archetypes module): changes become effects on app bonus keys (`@item.level` → `@cl`; `clamp` joined the evaluator), context notes become situational notes, and what the sheet can't apply (fly speed, darkvision, formulas with conditionals) is kept as readable text. Haste's speed and Ant Haul's capacity map to `speed` and `capacity.mult`. `rules/buffMacros.ts` copies a buff in as an editable macro (duration and anything not applied go in its notes). Macros has "Find buff"; a spell in the Spells tab with a matching buff shows "+ Macro"; a potion, scroll or wand of a buff spell shows "Use + on" under Abilities & Consumables, which spends one and switches the macro on (added at the item's caster level when the sheet has none).

- **Not done.** A rounds/minutes duration counter on macros (optional in the plan).

---

## 4. Unarmed strikes and flurries

### 4a. Core classes and Improved Unarmed Strike

**Shipped.** `Weapon.unarmed` and `Weapon.flurry` (schema 18; rows named "Unarmed strike" were marked, keeping typed dice as an override). `rules/unarmed.ts`: blank damage on an unarmed row comes from the best of Monk, Monk (Unchained) and Brawler levels on the monk table (they don't stack), else 1d3 (nonlethal without Improved Unarmed Strike), scaled from Medium to the character's size; temporary size changes apply on top. `derive()` gives each flurry-marked weapon its flurry lines: Monk (Two-Weapon Fighting style at −2, monk level as BAB, extra attacks at 1st/8th/15th), Unchained Monk (extra attacks at the highest bonus at 1st and 11th) and Brawler's Flurry (−2, from 2nd, extra attacks at 2nd/8th/15th). Picking one of those classes or the feat adds the row; removing the last source offers to remove it; "+ / − Unarmed strike" in Offense's edit mode does it by hand. Weapons picked from the data are marked Flurry when they're monk weapons (curated names).

### 4b. Archetypes

**Shipped.** `unarmedProgression()` in `rules/unarmed.ts` reads `ClassDef.archetypes`, following each archetype's text in `public/data/archetypes.json` (one unit test per rule). Unarmed damage on the monk table: warpriest Sacred Fist and magus Esoteric (class level), paladin Iroran Paladin (half, minimum 1), bloodrager Bloody-Knuckled Rowdy (level − 2 from 3rd), and magus Iron-Ring Striker and samurai Brawling Blademaster, the only two whose levels stack with other classes'. Monk changes: Sohei stops at 1d6, Water Dancer is 4 levels lower, Softstrike is 4 lower when lethal and 4 higher when nonlethal (shown in the damage tooltip, up to 4d8); Menhir Guardian (claws), Exemplar and Strangler replace unarmed strike. Flurries: Sensei, Tetori, Water Dancer and Strangler lose theirs; Sacred Fist and Elemental Ascetic (Elemental Flurry) flurry like a monk on their own BAB. Picking or removing an archetype adds the Offense row or offers to remove it.

- **Not done.** Flurry with other weapons (Far Strike thrown weapons, Sohei weapon training, Menhir Guardian claws, Hellcat light mace) is the per-weapon Flurry box, not automatic. Conditional ones (druid Skinshaper while skinshaping, Medium of the Master while channeling a champion) and ki-spent extra attacks stay manual. Zen Archer isn't in the bundled data, and the data's "Monk of the Empty Hand" carries Menhir Guardian's features, so it's left out until the import is checked.

---

## Build order

Everything above is built. Remaining smaller items are listed under each section as **Not done** or **Still to do**.
