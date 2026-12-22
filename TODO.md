# TODO

Hacky implementations found by the comment audit on 2026-12-22. Each entry replaces an excuse comment that was deleted from the code; fix the code, then delete the entry.

## checks-fixed-autosave-sleeps: Replace fixed 600 ms sleeps in the UI checks with a wait on the save itself
- **Where:** `scripts/checks.ts` — the Campaign Notes persistence check and the "resized textarea keeps its height after reload" check
- **Comment(s) removed:** "// autosave debounce", "// saved with the character (debounced)"
- **Problem:** Both checks call `waitForTimeout(600)` before `reload()` so the app's autosave (a 300 ms `setTimeout` in `src/App.svelte`) has fired. The 600 is a magic number silently coupled to that debounce: lengthen the debounce or run on a slow machine and the checks reload before the save and fail (or pass by luck). The print check in the same script also uses a bare `waitForTimeout(300)`.
- **Fix:** Add a helper in `scripts/checks.ts` that waits for the save to land, e.g. `page.waitForFunction` polling `localStorage` for the expected value, or have the app expose a "saved" signal (data attribute / event) that the script awaits. Alternatively rely on the `pagehide` flush and drop the sleep entirely once that is verified to run on `page.reload()`.
- **Severity:** low

## pagehide-flush-swallows-save-error: Do not silently drop a failed save when the page closes mid-debounce
- **Where:** `src/App.svelte` — the `pagehide` `flush` handler in the second `$effect`
- **Comment(s) removed:** "/* storage full: already reported */"
- **Problem:** `flush` calls `saveCharacter` directly inside an empty `catch`. The comment claims the failure was already reported, but that is only true if an earlier debounced `app.persist` already failed. If the edit that tips storage over quota happens inside the 300 ms debounce window before the page closes, `flush` is the first and only save attempt and the edit is lost with no notice. Any non-quota error is swallowed too. Removing the comment also leaves a bare empty `catch {}`.
- **Fix:** Route the flush through `app.persist(...)` (which already catches and calls `notify`), or on failure record a "last save failed" flag (e.g. in `sessionStorage`) that the app surfaces on next load. At minimum catch only `StorageFullError` and rethrow/log the rest.
- **Severity:** low

## importer-duplicated-skill-keys: Stop hand-copying the app's skill keys into the importer
- **Where:** `scripts/import-data/foundry-pf1.ts` — `APP_SKILLS`, `IGNORED_SKILLS`, `classSkill`
- **Comment(s) removed:** "Keys of SKILLS in src/lib/rules/skills.ts (that module's imports have no extensions, so Node can't load it here)." (id 70, classified D for its other content) and "Background skills from Pathfinder Unchained that the sheet does not track." (id 71, classified S)
- **Problem:** `APP_SKILLS` is a literal copy of the keys of `SKILLS` in `src/lib/rules/skills.ts`, kept only because Node cannot import that module (its imports are extensionless). The copy has already drifted: `skills.ts` now defines `artistry` and `lore` (`backgroundOnly: true`, used by the Background Skills rule), yet the importer still lists them in `IGNORED_SKILLS` as "not tracked", so class skill lists in `public/data/classes.json` never carry Artistry or Lore.
- **Fix:** Make the keys importable from Node (move the key list to an extension-qualified, dependency-free module shared by both, or run the importer through a loader such as `tsx`/`vite-node`), delete `APP_SKILLS`, and decide deliberately whether Artistry/Lore class skills should now be imported; if so remove them from `IGNORED_SKILLS` and rebuild the data.
- **Severity:** medium

## weapon-focus-applies-to-all-attacks: Tie the Weapon Focus bonus to the chosen weapon
- **Where:** `src/lib/rules/featBonuses.ts` — `FEAT_BONUSES['Weapon Focus']` (consumed by `bonusRowsFor`)
- **Comment(s) removed:** "One weapon type: move the row to that weapon's attack misc when you carry several."
- **Problem:** Weapon Focus applies to one chosen weapon type, but picking the feat adds a `+1 untyped` row on the global `attack` key, so every weapon on the sheet (and anything else reading `attack`) gets +1. The comment tells the player to fix this by hand by moving the bonus into one weapon's attack misc; nothing in the UI or data enforces or prompts it. `featKey` also discards the parenthesised choice ("Weapon Focus (longsword)"), so the chosen weapon is known but unused.
- **Fix:** Keep the feat's choice instead of stripping it, and apply the bonus per weapon: either add the row under a weapon-scoped key (e.g. `attack.weapon:<id>` for weapons whose name matches the choice) or have `derive()` add +1 in the weapon loop for matching weapons. Fall back to the current global row only when the sheet has a single weapon or no choice was given.
- **Severity:** low
