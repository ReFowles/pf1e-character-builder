// Drive the real UI and confirm inputs cascade into derived values.
// Usage: node scripts/checks.ts [--url http://localhost:5173]
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { chromium, type Locator, type Page } from 'playwright';
import { seedCharacter } from './seed.ts';

const { values: args } = parseArgs({ options: { url: { type: 'string', default: 'http://localhost:5173' } } });
const fixture = JSON.parse(readFileSync('scripts/fixtures/valeros.json', 'utf8'));

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
await seedCharacter(page, fixture);

let failed = 0;
async function expectStat(label: string, want: string, p: Page = page) {
  const loc = p
    .locator('.stat')
    .filter({ has: p.locator('.field-label', { hasText: new RegExp(`^${label}`) }) })
    .first()
    .locator('.stat-value');
  const got = (await loc.innerText()).trim();
  const ok = got === want;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${got}${ok ? '' : ` (want ${want})`}`);
}
async function expectText(desc: string, loc: ReturnType<Page['locator']>, want: RegExp) {
  const got = (await loc.innerText()).trim();
  const ok = want.test(got);
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${desc}: ${got}${ok ? '' : ` (want ${want})`}`);
}
function check(desc: string, ok: boolean, detail = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${desc}${detail ? `: ${detail}` : ''}`);
}
const chipsHave = (name: string, chips: string[]) => chips.some((c) => c.trim() === name);
const hpMax = () => page.locator('[data-section=hp] [data-hp-max]');
/** Switch to a sheet tab by its label (the gear tab is "Settings"). */
const goTab = (name: string) => page.locator('nav').getByRole('button', { name, exact: true }).click();
const openSettings = () => goTab('Settings');
/** Open the classes section's Level history table (a toggle, so only click when it's closed). */
const openLevelHistory = async () => {
  const btn = page.getByRole('button', { name: /^Level history/ });
  if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click();
};
/** Toggle a section's Edit mode (structural controls only show while editing). */
const toggleEdit = (section: string) => page.locator(`[data-section=${section}] .section-head`).getByRole('button', { name: /^(Edit|Done editing) / }).click();
/** Choose an option from a custom Select (combobox button + popover listbox). */
const pick = async (combo: Locator, option: string) => {
  await combo.click();
  await page.locator('.select-list:popover-open').getByRole('option', { name: option, exact: true }).click();
};
/** Picking a class opens its progression table; + Level opens the level-up checklist. */
const closeProgression = () => page.getByRole('dialog', { name: /progression$/ }).getByRole('button', { name: 'Close' }).click();
const closeChecklist = () => page.getByRole('dialog', { name: /checklist$/ }).getByRole('button', { name: 'Done', exact: true }).click();
const skillTotal = (name: string) =>
  page.locator('[data-section=skills] table').last().locator('tr', { hasText: name }).locator('td').nth(4);

await page.goto(`${args.url}/#core`);
// Valeros wears a ring of protection +1 and a cloak of resistance +1 (item effects): +1 AC, touch AC and saves.
console.log('— baseline');
await expectStat('AC', '21');
await expectStat('Melee', '+3');
await expectText('Max HP', hpMax(), /^54$/);

console.log('— size: small');
await pick(page.getByLabel('Size', { exact: true }), 'Small');
await expectStat('AC', '22');
await expectStat('CMB', '+6');
await expectText('Stealth', skillTotal('Stealth'), /^\+2$/);

console.log('— toggle Heroism');
await page.getByLabel('Activate Heroism').check({ force: true });
await expectStat('Melee', '+6');
await expectStat('Will', '+2');

console.log('— Con 14 → 16');
await toggleEdit('abilities');
const con = page.getByLabel('con base');
await con.fill('16');
await con.blur();
await expectText('Max HP', hpMax(), /^59$/);

console.log('— language combobox');
await goTab('Core');
await toggleEdit('info');
const addLang = page.getByLabel('Add language');
await addLang.fill('Elv');
await expectText('Elven suggested', page.locator('.select-list:popover-open').getByRole('option'), /^Elven$/);
await addLang.press('ArrowDown');
await addLang.press('Enter');
check('Elven chip added', (await page.getByLabel('Remove Elven').count()) === 1);
await page.getByLabel('Remove Elven').click();
await toggleEdit('info');

console.log('— conditions without edit mode');
await page.getByLabel('Remove Shaken').click();
await expectStat('Melee', '+8');
await page.getByLabel('Add condition').fill('Sickened');
await page.getByLabel('Add condition').press('Enter');
await expectStat('Melee', '+6');
await page.getByLabel('Remove Sickened').click();
await expectStat('Melee', '+8');

console.log('— edit-only columns');
const armorGear = page.locator('[data-section=defense]').getByRole('button', { name: 'Settings', exact: true });
check('armor settings button hidden outside edit', (await armorGear.count()) === 0);
await toggleEdit('defense');
check('armor settings button shown in edit, one per piece', (await armorGear.count()) === 2, String(await armorGear.count()));
await toggleEdit('defense');
check('skill grips hidden outside edit', (await page.locator('[data-section=skills] [data-sort-handle]').count()) === 0);

console.log('— hide armor outside edit mode');
const acUnhidden = (await page.locator('.stat', { has: page.locator('.field-label', { hasText: /^AC/ }) }).first().locator('.stat-value').innerText()).trim();
await toggleEdit('defense');
await page.locator('[data-section=defense]').getByRole('button', { name: 'Hide outside edit mode' }).first().click();
await toggleEdit('defense');
check('hidden armor leaves the sheet', (await page.locator('[data-section=defense] input[aria-label="Name"]').count()) === 1);
await expectStat('AC', acUnhidden);
await toggleEdit('defense');
await page.locator('[data-section=defense]').getByRole('button', { name: 'Show outside edit mode' }).click();
await toggleEdit('defense');
check('shown again', (await page.locator('[data-section=defense] input[aria-label="Name"]').count()) === 2);

console.log('— gear weight → load');
await page.goto(`${args.url}/#character`);
await toggleEdit('equipment');
await page.getByRole('button', { name: '+ Item' }).click();
const wt = page.getByLabel('Weight each').last();
await wt.fill('50');
await wt.blur();
const totals = page.locator('[data-section=equipment] table[aria-label="Carried weight and value"] tr').last();
await expectText('Load', totals.locator('td').nth(1), /124\.06 lb \(medium\)/i);
const gpEach = page.getByLabel('Value each in gp').last();
await gpEach.fill('100');
await gpEach.blur();
// 765.2 gp of gear and coins, plus the +1 longsword's masterwork and enhancement cost (300 + 2,000).
await expectText('Wealth', totals.locator('td').nth(2), /^3,265\.2 gp$/);

console.log('— persistence after reload');
await page.waitForTimeout(500);
await page.reload();
await page.goto(`${args.url}/#core`);
await expectStat('AC', '22');
await expectText('Max HP', hpMax(), /^59$/);

console.log('— export and re-import');
await goTab('Settings');
const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export JSON' }).click()]);
const path = await download.path();
const chooser = page.waitForEvent('filechooser');
await page.getByRole('button', { name: 'Import JSON' }).click();
await (await chooser).setFiles(path!);
await goTab('Core');
await page.waitForTimeout(300);
const options = await page.locator('#app > header .select-list').first().locator('[role=option]').allTextContents().then((t) => t.map((x) => x.trim()));
check('roster after import', options.filter((o) => o === 'Valeros').length === 2, options.join(', '));
await expectStat('AC', '22');

console.log('— database pickers');
await toggleEdit('offense');
await page.getByRole('button', { name: '⌕ Find weapon' }).click();
await page.getByLabel('Find weapon').fill('greatsword');
await page.getByRole('option', { name: /^Greatsword/ }).first().click();
const gs = page.locator('[data-section=offense] .group').last();
// Str +3 × 1.5 = +4, Power Attack +4 at BAB 4.
const dice = await gs.getByLabel('Damage dice').inputValue();
await expectText(`Greatsword damage (${dice})`, gs.locator('.field').nth(2), /^\+8/);
check('greatsword dice', dice === '2d6', dice);
await page.goto(`${args.url}/#character`);
await toggleEdit('feats');
await page.getByRole('button', { name: '⌕ Find feat' }).click();
await page.getByLabel('Find feat').fill('cleave');
await page.locator('[role=listbox]:not(.select-list) [role=option]').first().waitFor();
await page.keyboard.press('Enter');
const feats = await page.locator('[data-section=feats] input[aria-label="Feat name"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
check('feat picked', feats.filter((f) => f === 'Cleave').length === 2, feats.at(-1));
await page.goto(`${args.url}/#core`);
await toggleEdit('defense');
await page.getByRole('button', { name: '⌕ Find armor or shield' }).click();
await page.getByLabel('Find armor or shield').fill('breastplate');
await page.locator('[role=listbox]:not(.select-list) [role=option]').first().waitFor();
await page.keyboard.press('Enter');
const armorCount = await page.locator('[data-section=defense] tbody tr').filter({ has: page.locator('input[aria-label="Name"]') }).count();
check('armor rows after pick', armorCount === 3, String(armorCount));

console.log('— hero points rule');
await openSettings();
const heroRule = page.getByRole('checkbox', { name: 'Hero points', exact: true });
const heroBox = page.locator('[data-section=readiness]').getByLabel('Hero points');
// The fixture predates the rule, so migration leaves it on.
check('older characters keep hero points', (await heroRule.isChecked()) && (await heroBox.count()) === 1);
await heroRule.uncheck();
await goTab('Core');
check('hero points hidden when the rule is off', (await heroBox.count()) === 0);
await openSettings();
await heroRule.check();
await goTab('Core');
check('hero points shown again when the rule is on', (await heroBox.count()) === 1);

console.log('— extra speed');
await toggleEdit('readiness');
await page.getByRole('button', { name: '+ Speed' }).click();
await page.getByLabel('fly speed', { exact: true }).fill('60');
await page.getByLabel('fly speed', { exact: true }).blur();
await toggleEdit('readiness');
await expectStat('fly', '60ft');

console.log('— mythic');
await openSettings();
await page.getByLabel('Mythic tab').check();
await goTab('Mythic');
await pick(page.getByLabel('Tier', { exact: true }), '3');
await pick(page.getByLabel('Path', { exact: true }), 'Champion (5 hp/tier)');
await goTab('Core');
await expectText('Max HP (+15 mythic)', hpMax(), /^74$/);
await expectStat('Initiative', '+5');
await goTab('Mythic');
await page.getByLabel('Mythic Paragon').check();
await expectText('Mythic power with paragon', page.locator('[data-section=mythicOverview] .stat', { hasText: 'Mythic power' }).locator('.stat-value'), /^9\/9$/);
await goTab('Core');
await expectStat('Initiative', '+7');

console.log('— collapse');
const macros = page.locator('[data-section=macros]');
await macros.locator('.section-head button').first().click();
const box = await macros.boundingBox();
check('collapsed macros height', !!box && box.height < 40 && (await macros.locator('.section-body').isHidden()), String(box?.height));

console.log('— other favored class bonus');
await toggleEdit('classes');
await openLevelHistory();
await pick(page.getByLabel('Favored class bonus at level 1'), 'Other…');
await page.getByLabel('Amount per level').fill('1/3');
await page.getByLabel('Alternate favored class bonus').pressSequentially('channel damage');
await page.getByLabel('Alternate favored class bonus').press('Enter');
await expectText('FCB summary', page.locator('[data-section=classes] ul'), /channel damage \+1\/3/);
await toggleEdit('classes');

console.log('— drag favorites');
await toggleEdit('skills');
const favRows = page.locator('[data-section=skills] table').first().locator('tbody tr');
const handle = (i: number) => favRows.nth(i).locator('[data-sort-handle]');
await favRows.first().scrollIntoViewIfNeeded();
const target = await favRows.first().boundingBox();
const src = await handle(2).boundingBox();
await page.mouse.move(src!.x + src!.width / 2, src!.y + src!.height / 2);
await page.mouse.down();
await page.mouse.move(target!.x + 40, target!.y + target!.height / 2, { steps: 8 });
await page.mouse.up();
await expectText('First favorite after drag', favRows.first().locator('td').nth(3), /^Perception/);
await toggleEdit('skills');

console.log('— summoner preset and other caster');
await toggleEdit('classes');
await page.getByRole('button', { name: '+ Class' }).click();
const nameInput = page.getByLabel('Class name').last();
await nameInput.fill('Summoner');
await nameInput.blur();
await closeProgression();
await toggleEdit('classes');
const addSpellSection = async () => {
  await openSettings();
  // The list of spellcasting sections sits under the Spells tab's checkbox while it is ticked.
  await page.getByRole('checkbox', { name: 'Spells tab', exact: true }).check();
  await page.getByRole('button', { name: '+ Spellcasting section' }).click();
  await goTab('Spells');
};
await addSpellSection();
const summoner = page.locator('[data-section^=spells-]').first();
await expectText('Section title', summoner.locator('.section-head h2'), /^Summoner$/i);
await summoner.locator('.section-head').getByRole('button', { name: /^Edit / }).click();
await expectText('Summoner spell table', summoner.getByLabel('Spell table'), /^Bard/);
await addSpellSection();
const other = page.locator('[data-section^=spells-]').last();
await other.locator('.section-head').getByRole('button', { name: /^Edit / }).click();
await pick(other.getByLabel('Class', { exact: true }), 'Other');
await other.getByLabel('Label', { exact: true }).fill('Racial');
await pick(other.getByLabel('Spell table'), 'Manual');
await expectText('Other section title', other.locator('.section-head h2'), /^Racial$/i);
const cl = other.getByLabel('Caster level', { exact: true });
await cl.fill('5');
await cl.blur();
await expectText('Other caster level', other.locator('.stat', { hasText: 'Cnc' }).locator('.stat-value'), /^\+6$/);
const misc1 = other.getByLabel('Misc slots level 1');
await misc1.fill('2');
await misc1.blur();
// Int 12 (+1) adds a bonus 1st-level spell: 0 base + 1 bonus + 2 misc.
await expectText('Other caster 1st level', other.getByText(/^DC \d+ · \d+\/day$/), /3\/day/);

console.log('— dark mode');
await openSettings();
await page.getByLabel('Dark mode').check();
const paperBg = () => page.evaluate(() => getComputedStyle(document.querySelector('.sheet-section')!).backgroundColor);
const darkBg = await paperBg();
check('dark mode on screen', (await page.evaluate(() => document.documentElement.classList.contains('dark'))) && darkBg !== 'rgb(255, 253, 248)', darkBg);
await page.emulateMedia({ media: 'print' });
check('print stays light (white paper)', (await paperBg()) === 'rgb(255, 255, 255)', await paperBg());
await page.emulateMedia({ media: 'screen' });
await page.getByLabel('Dark mode').uncheck();

console.log('— other caster with a spell table');
await goTab('Spells');
await pick(other.getByLabel('Spell table'), 'Wizard / Witch');
await expectText('Other caster 3rd level (CL 5 wizard table)', other.getByText(/^3rd level$/i), /3rd level/i);

console.log('— enlarge person');
await goTab('Core');
await expectText('BAB single number', page.locator('.stat', { has: page.locator('.field-label', { hasText: /^BAB$/ }) }).first().locator('.stat-value'), /^\+\d+$/);
const offenseEdit = page.locator('[data-section=offense] .section-head').getByRole('button', { name: /^(Edit|Done editing) / });
if ((await offenseEdit.getAttribute('aria-pressed')) === 'true') await offenseEdit.click();
const longswordDamage = page.locator('[data-section=offense] .field', { has: page.locator('.field-label', { hasText: /^Damage$/ }) }).first();
const acBefore = await page.locator('.stat', { has: page.locator('.field-label', { hasText: /^AC$/ }) }).first().locator('.stat-value').innerText();
await macros.locator('.section-head button').first().click(); // collapsed by the collapse check
await toggleEdit('macros');
await pick(page.getByLabel('Add macro from library'), 'Enlarge Person');
await toggleEdit('macros');
await page.getByLabel('Activate Enlarge Person').check({ force: true });
await expectText('Longsword damage one size up', longswordDamage, /^2d6/);
await expectStat('AC', String(Number(acBefore) - 1));
await page.getByLabel('Activate Enlarge Person').uncheck({ force: true });
await expectText('Longsword damage back to normal', longswordDamage, /^1d8/);

console.log('— equipped checkbox');
await goTab('Character');
const eqp = page.locator('[data-section=equipment] .equip-table tbody tr').first().getByRole('checkbox').first();
const wasEquipped = await eqp.isChecked();
await eqp.click();
check('Eqp toggles outside edit mode', (await eqp.isChecked()) !== wasEquipped);

console.log('— prestige class advancing spellcasting');
await goTab('Core');
await toggleEdit('classes');
await page.getByRole('button', { name: '+ Class' }).click();
const prestigeName = page.getByLabel('Class name').last();
await prestigeName.fill('Eldritch');
await page.locator('.select-list:popover-open').getByRole('option', { name: 'Eldritch Knight' }).waitFor();
await prestigeName.press('ArrowDown');
await prestigeName.press('Enter');
await closeProgression();
check('prestige badge', (await page.locator('[data-section=classes]').getByText('PrC', { exact: true }).count()) === 1);
await pick(page.getByLabel('Class for new level'), 'Eldritch Knight');
await page.getByRole('button', { name: '+ Level' }).click();
await closeChecklist();
await page.getByRole('button', { name: '+ Level' }).click();
await closeChecklist();
await openLevelHistory();
const advance = page.getByLabel(/^Level \d+ advances Summoner spellcasting/);
check('first EK level does not advance casting', !(await advance.first().isChecked()));
check('second EK level advances casting', await advance.last().isChecked());
await toggleEdit('classes');
await goTab('Spells');
await expectText('Summoner CL (no class levels) with one prestige advancement', summoner.locator('.stat', { hasText: 'CL' }).locator('.stat-value').first(), /^1$/);
await goTab('Core');
await toggleEdit('classes');
await openLevelHistory();
await page.getByLabel(/^Remove level \d+$/).last().click();
await page.getByLabel(/^Remove level \d+$/).last().click();
await page.getByLabel('Remove class').last().click();
await toggleEdit('classes');

console.log('— wand built from a spell');
await goTab('Character');
await toggleEdit('equipment');
await pick(page.getByLabel('What to search for'), 'Wands (by spell)');
await page.getByRole('button', { name: '⌕ Find wand spell' }).click();
await page.getByLabel('Find wand spell').fill('cure light wounds');
await page.locator('[role=listbox]:not(.select-list) [role=option]', { hasText: /^Cure Light Wounds/ }).first().click();
const wandRow = page.locator('[data-section=equipment] tbody tr', { has: page.locator('input[aria-label="Item name"]') }).last();
check('wand name', (await wandRow.locator('input[aria-label="Item name"]').inputValue()) === 'Wand of Cure Light Wounds (CL 1)', await wandRow.locator('input[aria-label="Item name"]').inputValue());
check('wand price 750', (await wandRow.locator('input[aria-label="Value each in gp"]').inputValue()) === '750');
check('wand charges 50 (beside its name)', (await wandRow.locator('input[aria-label*="charges"]').inputValue()) === '50');
await wandRow.getByRole('button', { name: /^Settings for / }).click();
const wandDetail = page.getByRole('dialog', { name: 'Wand of Cure Light Wounds (CL 1)' });
check('the settings dialog has the charges too', (await wandDetail.locator('input[aria-label*="charges"]').inputValue()) === '50');
check('wand aura from its spell', (await wandDetail.getByLabel('Aura school').inputValue()) === 'conjuration' && (await wandDetail.getByLabel('Caster level').inputValue()) === '1');
await wandDetail.getByRole('button', { name: 'Close' }).click();
const auras = page.getByRole('definition').filter({ hasText: 'Wand of Cure Light Wounds' });
await expectText('Magic Items groups the wand under its school', page.locator('[aria-label="Auras by school"] div', { has: auras }).locator('dt'), /^conjuration$/i);
await expectText('aura strength follows caster level', auras, /\(faint\)/);
await toggleEdit('equipment');

console.log('— consumables');
// The wand lists under Abilities & Consumables; Use spends a charge from the item in Equipment.
await goTab('Core');
const consumables = page.getByRole('list', { name: 'Consumables' });
const wandLine = consumables.locator('li', { hasText: 'Wand of Cure Light Wounds (CL 1)' });
await expectText('wand listed with its charges', wandLine, /50 charges/);
await wandLine.getByRole('button', { name: /^Use / }).click();
await expectText('Use spends a charge', wandLine, /49 charges/);
check('section is titled Abilities & Consumables', (await page.locator('[data-section=special] .section-head').getByText('Abilities & Consumables').count()) === 1);
await goTab('Character');
check('the charge comes off the item in Equipment', (await wandRow.locator('input[aria-label*="charges"]').inputValue()) === '49');
// Switched to a stack and used up, it offers to leave your gear.
await wandRow.getByRole('button', { name: /^Settings for / }).click();
await pick(page.getByRole('dialog', { name: 'Wand of Cure Light Wounds (CL 1)' }).getByLabel('Used up'), 'One at a time');
await page.getByRole('dialog', { name: 'Wand of Cure Light Wounds (CL 1)' }).getByRole('button', { name: 'Close' }).click();
await goTab('Core');
await wandLine.getByRole('button', { name: /^Use / }).click();
await consumables.getByRole('button', { name: 'Remove from gear' }).click();
check('a used-up stack can be removed from gear', (await consumables.count()) === 0);
await goTab('Character');

console.log('— dice');
await goTab('Core');
const initText = await page.locator('.stat', { has: page.locator('.field-label', { hasText: /^Initiative$/ }) }).locator('.stat-value').innerText();
await page.getByRole('button', { name: 'Roll Initiative' }).click();
await page.getByRole('button', { name: /^Roll log/ }).click();
const entry = page.locator('[data-roll]').last();
await entry.waitFor();
const total = Number(await entry.getAttribute('data-total'));
const die = Number(await entry.getAttribute('data-dice'));
check(`initiative roll = d20 + ${initText}`, die >= 1 && die <= 20 && total === die + Number(initText), `${die} → ${total}`);
await page.getByRole('button', { name: 'Add a d6' }).click();
await page.getByRole('button', { name: 'Add a d6' }).click();
await page.getByRole('button', { name: 'Add a d20' }).click();
await page.getByRole('button', { name: 'Roll', exact: true }).click();
const tray = page.locator('[data-roll]').last();
const trayNotation = await tray.locator('.font-mono').first().innerText();
const trayDice = (await tray.getAttribute('data-dice'))?.split(',') ?? [];
check('tray rolls 2d6+1d20 as one entry', trayNotation === '2d6+1d20' && trayDice.length === 3, `${trayNotation}, ${trayDice.length} dice`);
check('tray resets after rolling', (await page.getByRole('button', { name: 'Roll', exact: true }).isDisabled()) === true);
await expectStat('Initiative', initText); // rollables add no text
await page.getByRole('button', { name: 'Close', exact: true }).click();

console.log('— spell rolls');
await goTab('Spells');
await other.getByRole('button', { name: /1st-level spell/ }).first().click();
await other.getByLabel('Spell name').first().fill('Fireball');
await other.getByRole('button', { name: /Set up Fireball attack and damage rolls/ }).click();
await other.getByLabel('Spell damage dice').fill('1d6');
await other.getByLabel('Spell damage type').fill('fire');
await other.getByLabel('Caster level cap for per-level damage (0 for none)').fill('3');
await other.getByLabel('Caster level cap for per-level damage (0 for none)').blur();
await other.getByLabel('Dice/level').check();
await pick(other.getByLabel('Spell attack'), 'Ranged touch');
await other.locator('.section-head').getByRole('button', { name: /^Done editing / }).click();
check('spell roll setup is hidden outside edit mode', (await other.getByRole('button', { name: /Set up Fireball/ }).count()) === 0 && (await other.getByLabel('Spell damage dice').count()) === 0);
await expectText('Spell damage shows dice per level up to the cap', other.getByRole('button', { name: 'Roll Fireball damage' }), /^3d6$/);
await other.getByRole('button', { name: 'Roll Fireball damage' }).click();
await page.getByRole('button', { name: /^Roll log/ }).click();
const spellRoll = page.locator('[data-roll]').last();
await spellRoll.waitFor();
const spellDice = (await spellRoll.getAttribute('data-dice'))?.split(',').map(Number) ?? [];
check('spell damage rolls 3d6', spellDice.length === 3 && Number(await spellRoll.getAttribute('data-total')) === spellDice.reduce((x, y) => x + y, 0), spellDice.join(','));
await page.getByRole('button', { name: 'Close', exact: true }).click();
await other.getByRole('button', { name: 'Roll Fireball attack' }).click();
await page.getByRole('button', { name: /^Roll log/ }).click();
const spellAttack = page.locator('[data-roll]').last();
const atkBonus = Number((await other.getByRole('button', { name: 'Roll Fireball attack' }).innerText()).replace('+', ''));
const atkDie = Number(await spellAttack.getAttribute('data-dice'));
check(`spell attack = d20 ${atkBonus >= 0 ? '+' : ''}${atkBonus}`, Number(await spellAttack.getAttribute('data-total')) === atkDie + atkBonus, `${atkDie} → ${await spellAttack.getAttribute('data-total')}`);
await page.getByRole('button', { name: 'Close', exact: true }).click();

console.log('— campaign notes');
await goTab('Notes');
const prose = page.locator('[data-section=notes] .ProseMirror');
await prose.click();
await page.keyboard.type('# Session 1');
await page.keyboard.press('Enter');
await page.keyboard.type('Met the **baron**.');
await expectText('Heading from markdown shortcut', page.locator('[data-section=notes] .ProseMirror h1'), /^Session 1$/);
await page.waitForTimeout(600); // autosave debounce
await page.reload();
await goTab('Notes');
await expectText('Notes persist after reload', page.locator('[data-section=notes] .ProseMirror strong'), /^baron$/);
await page.emulateMedia({ media: 'print' });
check('notes hidden in print by default', await page.locator('[data-section=notes]').isHidden());
await page.emulateMedia({ media: 'screen' });

console.log('— companions');
await openSettings();
await page.getByLabel(/Companions tab/).check();
await page.getByRole('button', { name: '+ Companion' }).click();
await goTab('Companions');
const comp = page.locator('[data-section^=companion-]').first();
await expectText('Companion title', comp.locator('.section-head h2'), /animal companion/i);
// Linked to Fighter 4: animal companion level 4 = 4 HD, BAB +3.
await expectText('Companion summary', comp.locator('p.text-sm').first(), /4 HD · level 4/);
await expectText('Companion BAB', comp.locator('.stat', { has: page.locator('.field-label', { hasText: /^BAB$/ }) }).locator('.stat-value'), /^\+3$/);

console.log('— companion archetypes');
const compEdit = () => comp.locator('.section-head').getByRole('button', { name: /^(Edit|Done editing) / }).click();
const compChips = () => comp.locator('.field-label', { hasText: /^Special abilities$/ }).locator('xpath=..').locator('.chip:not(.line-through)').allInnerTexts();
const standardChips = await compChips();
check('standard abilities at level 4', ['Link', 'Share spells', 'Evasion'].every((s) => chipsHave(s, standardChips)), standardChips.join(', '));
await compEdit();
await comp.getByRole('button', { name: '⌕ Find archetype' }).click();
await comp.getByLabel('Find archetype').fill('bodyguard');
await comp.getByRole('option', { name: /^Bodyguard/ }).first().click();
await compEdit();
// Bodyguard: Shared Vigilance for share spells, Tenacious Guardian (3rd) for evasion; Uncanny Dodge only comes at 9th.
const withArchetype = await compChips();
check('archetype replaces standard abilities', chipsHave('Link', withArchetype) && !chipsHave('Share spells', withArchetype) && !chipsHave('Evasion', withArchetype), withArchetype.join(', '));
check('archetype abilities arrive by level', chipsHave('Shared Vigilance', withArchetype) && chipsHave('Tenacious Guardian', withArchetype) && !chipsHave('Uncanny Dodge', withArchetype));
await expectText('Archetype in the summary', comp.locator('p.text-sm').first(), /\(Bodyguard\)/);
await compEdit();
await comp.getByRole('button', { name: '+ Custom archetype' }).click();
await comp.getByLabel('Archetype name').last().fill('Homebrew');
await comp.getByLabel('Add an ability Homebrew replaces').fill('Link');
await comp.getByLabel('Add an ability Homebrew replaces').press('Enter');
await comp.getByRole('button', { name: '+ Ability' }).last().click();
await comp.getByLabel('Archetype ability').last().fill('Pack Bond');
await compEdit();
const custom = await compChips();
check('custom archetype applies by hand', !chipsHave('Link', custom) && chipsHave('Pack Bond', custom), custom.join(', '));

console.log('— background skills and rank bonuses');
await goTab('Core');
const rankText = () => page.locator('[data-section=skills] .section-head').innerText();
const ranksAvailable = async () => Number((await rankText()).match(/\d+\/(\d+) ranks/)?.[1]);
const ranksBefore = await ranksAvailable();
check('no background ranks without the rule', !/background/.test(await rankText()) && (await page.locator('[data-section=skills] table').last().locator('tr', { hasText: /Artistry|Lore/ }).count()) === 0);
await openSettings();
await page.getByRole('checkbox', { name: /^Background skills/ }).check();
await goTab('Core');
// Five levels by now (a prestige level was added above): 2 background ranks each.
await expectText('Background ranks', page.locator('[data-section=skills] .section-head'), /\d+\/10 background/);
check('ordinary ranks are unchanged', (await ranksAvailable()) === ranksBefore, String(await ranksAvailable()));
check('Artistry and Lore join the list', (await page.locator('[data-section=skills] table').last().locator('tr', { hasText: /Artistry|Lore/ }).count()) === 2);
await toggleEdit('skills');
await page.getByRole('button', { name: 'Add Skill bonuses' }).click();
await pick(page.locator('[data-section=skills]').getByLabel('Applies to').last(), 'Ranks to spend');
await page.locator('[data-section=skills]').getByLabel('Bonus value').last().fill('3');
await toggleEdit('skills');
check('a bonus adds ranks to spend', (await ranksAvailable()) === ranksBefore + 3, String(await ranksAvailable()));

console.log('— first-run walkthrough');
await goTab('Core');
await page.evaluate(() => localStorage.removeItem('pf1e:prefs'));
await page.reload();
const tourDialog = page.getByRole('dialog', { name: 'Edit mode' });
await tourDialog.waitFor();
await tourDialog.getByRole('button', { name: 'Next' }).click();
await page.getByRole('dialog', { name: 'Info' }).getByRole('button', { name: 'Next' }).click();
await page.getByRole('dialog', { name: 'Dice log' }).getByRole('button', { name: 'Next' }).click();
await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Done' }).click();
check('walkthrough dismissed and remembered', (await page.getByRole('dialog').count()) === 0 && (await page.evaluate(() => JSON.parse(localStorage.getItem('pf1e:prefs') ?? '{}').tourSeen)) === true);

console.log('— small-screen header');
await page.setViewportSize({ width: 390, height: 800 });
check('import and export are not in the header', (await page.locator('#app > header').getByRole('button', { name: /JSON/ }).count()) === 0);
check('no hamburger menu', (await page.getByRole('button', { name: 'Menu', exact: true }).count()) === 0);
check('print stays in the header', await page.locator('#app > header').getByRole('button', { name: 'Print / PDF' }).isVisible());

console.log('— small-screen section order');
const top = async (id: string) => (await page.locator(`[data-section="${id}"]`).boundingBox())!.y;
await goTab('Core');
check('currency comes last on small screens', (await top('currency')) > (await top('special')));
await openSettings();
await page.getByRole('button', { name: 'Move Abilities & Consumables (small-screen order)' }).press('ArrowUp');
await goTab('Core');
check('reordered section moves up', (await top('special')) < (await top('defense')));
await openSettings();
await page.getByRole('button', { name: 'Reset layout' }).click();
await goTab('Core');
check('reset restores the default order', (await top('special')) > (await top('defense')));
await page.setViewportSize({ width: 1280, height: 900 });

console.log('— gestalt');
const will = async () => Number((await page.locator('.stat').filter({ has: page.locator('.field-label', { hasText: /^Will/ }) }).first().locator('.stat-value').innerText()).trim());
const willBefore = await will();
await openSettings();
await page.getByLabel(/Gestalt \(each level/).check();
await goTab('Core');
await toggleEdit('classes');
await page.getByRole('button', { name: '+ Class' }).click();
const wizName = page.getByLabel('Class name').last();
await wizName.fill('Wizard');
await wizName.blur();
await closeProgression();
await openLevelHistory();
const gestaltPicks = page.getByLabel(/^Gestalt class for level \d+$/);
const levelCount = await gestaltPicks.count();
for (let i = 0; i < levelCount; i++) await pick(gestaltPicks.nth(i), 'Wizard');
await toggleEdit('classes');
const willGestalt = await will();
check('gestalt Wizard side raises Will (good save track)', willGestalt > willBefore, `${willBefore} → ${willGestalt}`);
await openSettings();
await page.getByLabel(/Gestalt \(each level/).uncheck();
await goTab('Core');
check('turning gestalt off restores Will', (await will()) === willBefore, String(await will()));

console.log('— progression table');
await goTab('Core');
await page.getByRole('button', { name: 'Fighter progression table' }).click();
const prog = page.getByRole('dialog', { name: 'Fighter progression' });
await prog.locator('tbody tr').first().waitFor();
check('20 fighter levels', (await prog.locator('tbody tr').count()) === 20);
// Earlier checks add levels, so read the fighter and character levels off the sheet.
const fighterLevel = Number(await page.locator('[data-section=classes] tbody tr').first().locator('td').nth(1).innerText());
const totalLevel = Number(await page.locator('[data-section=classes] .stat-value').first().innerText());
check('reached levels highlighted', (await prog.locator('tbody tr.reached').count()) === fighterLevel, `${await prog.locator('tbody tr.reached').count()} of ${fighterLevel}`);
await expectText('next fighter level lands on the next character level', prog.locator('tbody tr').nth(fighterLevel).locator('td').last(), new RegExp(`^Lv ${totalLevel + 1}\\b`));
await expectText('fighter 7 features', prog.locator('tbody tr').nth(6).locator('td').nth(5), /Armor Training \+2/);
const archetypeBox = prog.getByLabel('Add an archetype');
await archetypeBox.fill('Two-Handed Fighter');
await page.locator('.select-list:popover-open').getByRole('option', { name: 'Two-Handed Fighter', exact: true }).click();
check('archetype chip', (await prog.getByLabel('Remove Two-Handed Fighter').count()) === 1);
const lv3 = prog.locator('tbody tr').nth(2);
check('Overhand Chop at 3', (await lv3.getByRole('button', { name: 'Overhand Chop' }).count()) === 1);
check('armor training 1 struck through', (await lv3.getByRole('button', { name: 'Armor Training +1' }).getAttribute('class'))?.includes('line-through') === true);
await lv3.getByRole('button', { name: 'Overhand Chop' }).click();
check('feature description shown', /two-handed/i.test(await prog.locator('footer').innerText()));
await closeProgression();
await expectText('archetype under class name', page.locator('[data-section=classes] [title=Archetypes]').first(), /^Two-Handed Fighter$/);

console.log('— level-up checklist');
await toggleEdit('classes');
await pick(page.getByLabel('Class for new level'), 'Fighter');
await page.getByRole('button', { name: '+ Level' }).click();
const list = page.getByRole('dialog', { name: /checklist$/ });
await list.getByText('class features').waitFor();
const lvl = Number((await list.locator('h2').innerText()).match(/\d+/)![0]);
await list.getByRole('button', { name: /^Average/ }).click();
check('average HP filled in', Number(await list.getByLabel(/^HP rolled at level/).inputValue()) > 0);
check('ability increase offered at a 4th level', (lvl % 4 === 0) === ((await list.getByText('Ability score increase').count()) === 1), `level ${lvl}`);
check('feat item at odd levels', (lvl % 2 === 1) === ((await list.getByText(/feat for reaching level/).count()) === 1), `level ${lvl}`);
const featureBoxes = list.locator('label:has(input[type=checkbox])').filter({ hasText: /new|improves/ });
if (await featureBoxes.count()) {
  const abilityRows = page.locator('[data-section=classAbilities] input[aria-label="Ability name"]');
  await goTab('Character');
  const before = await abilityRows.count();
  await featureBoxes.first().locator('input').check();
  check('ticking a feature adds a class ability', (await abilityRows.count()) === before + 1, `${before} → ${await abilityRows.count()}`);
} else check('checklist lists fighter features', false, 'none listed');
check('checklist stays open across tabs', await list.isVisible());
await closeChecklist();
await goTab('Core');
await toggleEdit('classes');

// Printing from a tab other than Core: the Core grid used to be laid out while
// hidden (every height 0), so the sheet spilled onto a blank extra page.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  await seedCharacter(p, fixture);
  await p.goto(`${args.url}/#character`);
  await p.waitForTimeout(300);
  console.log('— print from another tab');
  await p.evaluate(() => dispatchEvent(new Event('beforeprint')));
  const pdf = await p.pdf({ format: 'Letter', printBackground: true, preferCSSPageSize: true });
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
  check('printing from the Character tab makes 2 pages (Core, Character; Notes off)', pages === 2, String(pages));
  await ctx.close();
}

// A fresh copy of the fixture, so these don't depend on the edits above.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await seedCharacter(p, fixture);
  await p.goto(`${args.url}/#core`);
  const edit = (section: string) => p.locator(`[data-section=${section}] .section-head`).getByRole('button', { name: /^(Edit|Done editing) / }).click();
  const choose = async (combo: Locator, option: string) => {
    await combo.click();
    await p.locator('.select-list:popover-open').getByRole('option', { name: option, exact: true }).click();
  };
  const total = (name: string) => p.locator('[data-section=skills] table').last().locator('tr', { hasText: name }).locator('td').nth(4);
  const num = async (loc: Locator) => Number((await loc.innerText()).match(/[+-]?\d+/)![0]);
  const addMacro = async (name: string) => {
    await choose(p.getByLabel('Add macro from library'), name);
    await p.getByLabel(`Activate ${name}`, { exact: true }).check({ force: true });
  };

  console.log('— macro library: Tears to Wine, Inspiration, Blur');
  const perception = await num(total('Perception'));
  const climb = await num(total('Climb'));
  await edit('macros');
  await addMacro('Tears to Wine');
  check('Tears to Wine raises Wis skills', (await num(total('Perception'))) === perception + 2, `${perception} → ${await num(total('Perception'))}`);
  check('Tears to Wine leaves Str skills', (await num(total('Climb'))) === climb);
  await addMacro('Inspiration');
  await expectText('skill shows inspiration die', total('Perception'), /\+1d6$/);
  await total('Perception').locator('[role=button]').click();
  await p.getByRole('button', { name: /^Roll log/ }).click();
  const entries = p.locator('[data-roll]');
  await entries.first().waitFor();
  await expectText('skill roll adds the die', entries.last(), /inspiration/i);
  const n = await entries.count();
  await entries.last().getByRole('button', { name: /^Reroll/ }).click();
  await p.waitForFunction((k) => document.querySelectorAll('[data-roll]').length === k, n + 1);
  check('reroll adds a log entry', (await entries.count()) === n + 1);
  await p.getByRole('button', { name: 'Close', exact: true }).click();
  await addMacro('Blur');
  await expectText('blur conceals', p.locator('[data-section=defense]').getByTitle(/Miss chance/).first(), /Concealed\s+20%/i);
  await edit('macros');

  console.log('— natural armor and resources');
  await edit('defense');
  await p.getByLabel('Natural armor bonus').fill('2');
  await p.getByLabel('Natural armor bonus').blur();
  await edit('defense');
  await expectStat('AC', '23', p);
  await expectStat('Touch', '13', p);
  await p.getByRole('button', { name: 'Spend one Grit' }).click();
  await expectText('resource current = max − used', p.locator('[data-section=readiness] td[data-label=Current]').first(), /^0$/);

  console.log('— pool costs');
  // An ability spends from a Readiness pool: Use is off while the pool is empty, New day refills it, Use spends it.
  const special = p.locator('[data-section=special]');
  await edit('special');
  await special.getByRole('button', { name: '+ pool cost' }).first().click();
  await edit('special');
  const useBtn = special.getByRole('button', { name: 'Use', exact: true });
  await expectText('cost shows the pool and what is left', special.getByText(/· \d+\/\d+ left/).first(), /^· 0\/1 left$/);
  check('Use is off while the pool is empty', await useBtn.isDisabled());
  await special.getByRole('button', { name: 'New day' }).click();
  check('New day refills the pool', await useBtn.isEnabled());
  await useBtn.click();
  await expectText('Use spends from the pool in Readiness', p.locator('[data-section=readiness] td[data-label=Current]').first(), /^0$/);
  await p.getByRole('button', { name: 'Regain one Grit' }).click();
  await expectText('regaining in Readiness shows on the ability', special.getByText(/· \d+\/\d+ left/).first(), /^· 1\/1 left$/);

  console.log('— textarea sizes persist');
  await p.goto(`${args.url}/#character`);
  const story = p.locator('[data-section=bio] textarea').last();
  const before = await story.evaluate((el) => el.offsetHeight);
  await story.dispatchEvent('pointerdown');
  await story.evaluate((el) => (el.style.height = '150px'));
  await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup')));
  await p.waitForTimeout(600); // saved with the character (debounced)
  await p.reload();
  check('resized textarea keeps its height after reload', (await story.evaluate((el) => el.offsetHeight)) === 150, String(await story.evaluate((el) => el.offsetHeight)));
  await p.getByRole('button', { name: /^Reset text box sizes/ }).click();
  check('reset sizes restores the default height', (await story.evaluate((el) => el.offsetHeight)) === before, `${before} vs ${await story.evaluate((el) => el.offsetHeight)}`);
  check('reset button hides after reset', (await p.getByRole('button', { name: /^Reset text box sizes/ }).count()) === 0);

  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await seedCharacter(p, fixture);
  console.log('— item and macro bonuses under their lists');
  await p.goto(`${args.url}/#core`);
  const defenseText = await p.locator('[data-section=defense]').innerText();
  check('worn ring and cloak list under AC / save bonuses', /Ring of Protection \+1/.test(defenseText) && /Cloak of Resistance \+1/.test(defenseText), defenseText.replace(/\s+/g, ' ').slice(-160));
  check('Strength has no sourced rows by default', (await p.locator('[data-section=abilities]').getByText('Ability bonuses').count()) === 0);

  console.log('— drag items');
  await p.goto(`${args.url}/#character`);
  await p.locator('[data-section=equipment] .section-head').getByRole('button', { name: /^Edit / }).click();
  const eqNames = () => p.locator('[data-section=equipment] input[aria-label="Item name"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  const gripsAt = p.locator('[data-section=equipment] [data-sort-handle]');
  const from = await eqNames();
  const g0 = await gripsAt.nth(3).boundingBox();
  const g1 = await gripsAt.nth(4).boundingBox();
  await p.mouse.move(g0!.x + 5, g0!.y + 5);
  await p.mouse.down();
  await p.mouse.move(g1!.x + 5, g1!.y + 8, { steps: 8 });
  await p.mouse.up();
  const after = await eqNames();
  await p.locator('[data-section=equipment] .equip-table').getByRole('button', { name: /^Settings for / }).first().click();
  const itemDlg = p.getByRole('dialog').filter({ hasText: 'Item settings' });
  const slotSelects = itemDlg.getByRole('combobox', { name: 'Magic item slot' });
  const slotsBefore = await slotSelects.count();
  await itemDlg.getByRole('checkbox', { name: 'Magic', exact: true }).check();
  check('Magic reveals the slot and effects fields', (await slotSelects.count()) === slotsBefore + 1, `${slotsBefore} → ${await slotSelects.count()}`);
  await itemDlg.getByRole('checkbox', { name: 'Magic', exact: true }).uncheck();
  await itemDlg.getByRole('button', { name: 'Close' }).click();
  check('dragging an item swaps it with the next', after[3] === from[4] && after[4] === from[3], `${from.slice(3, 5)} → ${after.slice(3, 5)}`);

  console.log('— race dialog');
  // A fresh Valeros (human, +2 Str): picking Dwarf opens its traits; applying swaps the racial modifiers.
  await p.goto(`${args.url}/#core`);
  const race = p.getByLabel('Race', { exact: true });
  await race.fill('dwar');
  await p.getByRole('option', { name: 'Dwarf', exact: true }).click();
  const dlg = p.getByRole('dialog', { name: 'Dwarf' });
  await dlg.waitFor();
  check('race list closes behind the dialog', (await p.locator('[data-section=info] [role=listbox]:popover-open').count()) === 0);
  await dlg.getByRole('button', { name: 'Apply to sheet' }).click();
  check('dialog shows the sheet matches', (await dlg.getByText('The sheet matches ✓').count()) === 1);
  // Every trait is a card: standard ones start selected, and one confirm button pinned to the bottom applies the picks.
  const card = (name: string) => dlg.getByRole('button', { name, exact: true });
  const pressed = async (name: string) => (await card(name).getAttribute('aria-pressed')) === 'true';
  check('standard traits start selected', (await pressed('Hardy')) && (await pressed('Darkvision')));
  check('each alternate is listed once', (await card('Minesight').count()) === 1);
  await card('Surface Survivalist').click();
  check('picking an alternate deselects the trait it replaces', !(await pressed('Darkvision')));
  await card('Minesight').click();
  check('picking a clashing alternate swaps the other out', (await pressed('Minesight')) && !(await pressed('Surface Survivalist')) && !(await pressed('Darkvision')));
  await card('Minesight').click();
  check('unpicking an alternate brings the trait back', (await pressed('Darkvision')) && !(await pressed('Minesight')));
  await card('Minesight').click();
  const confirm = dlg.getByRole('button', { name: /^Add \d+ traits? to the sheet$/ });
  const foot = await dlg.locator('footer').boundingBox();
  const dlgBox = await dlg.boundingBox();
  check('confirm sits in a footer flush with the dialog bottom', Math.abs(foot!.y + foot!.height - (dlgBox!.y + dlgBox!.height)) < 2);
  check('nothing changes before confirming', (await dlg.getByText('Replaced by Minesight').count()) === 1 && (await dlg.getByText('− Darkvision').count()) === 0);
  await confirm.click();
  check('sheet changes drop the replaced sense', (await dlg.getByText('− Darkvision').count()) === 1);
  await dlg.getByRole('button', { name: 'Apply to sheet' }).click();
  await dlg.getByRole('button', { name: 'Close', exact: true }).click();
  const scores = async () => (await p.locator('[data-section=abilities] tbody tr').allInnerTexts()).map((t) => t.split(/\s+/).slice(0, 2).join(' '));
  check('dwarf modifiers replace the human +2 Str', JSON.stringify((await scores()).slice(0, 6)) === JSON.stringify(['STR 15', 'DEX 14', 'CON 16', 'INT 12', 'WIS 12', 'CHA 6']), (await scores()).join(', '));
  console.log('— situational notes');
  // Dwarf notes sit beside their stats (†, tooltip, Defense's list) without changing the totals.
  const defense = p.locator('[data-section=defense]');
  const acStat = defense.locator('.stat').filter({ has: p.locator('.field-label', { hasText: /^AC$/ }) });
  check('AC is marked as having situational notes', (await acStat.locator('sup', { hasText: '†' }).count()) === 1);
  check('Defense lists the dodge-vs-giants note', (await defense.getByText('+4 Dodge vs Giants').count()) === 1);
  const willTip = (await defense.locator('.stat').filter({ has: p.locator('.field-label', { hasText: /^Will/ }) }).getAttribute('title')) ?? '';
  check('Will tooltip lists the note as not included', /Situational \(not included\):\n[\s\S]*\+2 Racial vs Poisons/.test(willTip), willTip.split('\n').slice(-2).join(' | '));
  const macroEdit = p.locator('[data-section=macros] .section-head').getByRole('button', { name: /^(Edit|Done editing) / });
  await macroEdit.click();
  await p.getByLabel('Add macro from library').click();
  await p.locator('.select-list:popover-open').getByRole('option', { name: 'Bless', exact: true }).click();
  await p.getByLabel('Activate Bless', { exact: true }).check({ force: true });
  await macroEdit.click();
  check('an active macro adds its note, marked as a macro', (await defense.getByText('+1 morale vs fear').count()) === 1 && (await defense.locator('.chip', { hasText: 'macro' }).count()) >= 1);

  await p.goto(`${args.url}/#character`);
  const traitNames = await p.locator('[data-section=traits] input[aria-label="Trait name"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  check('racial traits added', traitNames.includes('Hardy'));
  check('alternate in, replaced trait out', traitNames.includes('Minesight') && !traitNames.includes('Darkvision'), traitNames.join(', '));

  console.log('— traits spill over the portrait');
  // The Core tab's spillover: Traits stays beside the portrait while it's still going, and spans both columns once it has ended.
  const traitsWide = () => p.locator('[data-section=traits]').evaluate((el) => el.classList.contains('core-wide'));
  check('traits sits beside a tall portrait', !(await traitsWide()));
  await p.locator('[data-section=portrait] .section-head > button').first().click();
  await p.waitForTimeout(100);
  check('traits spans both columns under a collapsed portrait', await traitsWide());
  await p.locator('[data-section=portrait] .section-head > button').first().click();

  console.log('— spell-like racial traits');
  // Drow: the trait goes in Traits, and each of its spells becomes its own Special Ability with one use per day.
  await p.goto(`${args.url}/#core`);
  await race.fill('Drow');
  await p.getByRole('option', { name: 'Drow', exact: true }).first().click();
  const drow = p.getByRole('dialog', { name: 'Drow', exact: true });
  await drow.waitFor();
  check('a card says which abilities it adds', (await drow.getByText('Also adds to Abilities & Consumables: Dancing Lights, Darkness, Faerie Fire').count()) >= 1);
  await drow.getByRole('button', { name: /^Add \d+ traits? to the sheet$/ }).click();
  await drow.getByRole('button', { name: 'Close', exact: true }).click();
  const specialValues = await p.locator('[data-section=special] input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  check('each spell is its own Special Ability', ['Dancing Lights', 'Darkness', 'Faerie Fire'].every((n) => specialValues.includes(n)), specialValues.filter((v) => v.length > 3).join(', '));
  check('there is no combined spell-like Special Ability', !specialValues.some((v) => /^Spell-Like Abilit/i.test(v)));
  await p.goto(`${args.url}/#character`);
  const drowTraits = await p.locator('[data-section=traits] input[aria-label="Trait name"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  check('the spell-like trait is in Traits too', drowTraits.includes('Spell-Like Abilities (Su)'), drowTraits.join(', '));

  console.log('— pick-one race callout');
  await p.goto(`${args.url}/#core`);
  await race.fill('Human');
  await race.press('Escape');
  await race.blur();
  await p.locator('[data-section=abilities] .section-head').getByRole('button', { name: /^Edit / }).click();
  for (const a of ['con', 'wis']) await p.getByLabel(`${a} racial`).fill('0');
  await p.getByLabel('cha racial').fill('0');
  await p.getByLabel('cha racial').blur();
  check('humans without a +2 get a callout', (await p.getByText(/Humans get \+2 to one ability score/).count()) === 1);
  await p.getByLabel('dex racial').fill('2');
  await p.getByLabel('dex racial').blur();
  check('callout goes once one is chosen', (await p.getByText(/Humans get \+2 to one ability score/).count()) === 0);
  await ctx.close();
}

// Selling and stashing, on a fresh copy of the fixture.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await seedCharacter(p, fixture);
  await p.goto(`${args.url}/#character`);
  const editEq = () => p.locator('[data-section=equipment] .section-head').getByRole('button', { name: /^(Edit|Done editing) / }).click();
  const carriedGp = () => p.locator('[data-section=equipment]').getByLabel('gp carried', { exact: true }).inputValue();
  const names = () => p.locator('[data-section=equipment] input[aria-label="Item name"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  /** An item's main row, found by its name (the value is a property, so no attribute selector). */
  const itemRows = p.locator('[data-section=equipment] tbody tr', { has: p.locator('input[aria-label="Item name"]') });
  const row = async (name: string) => itemRows.nth((await names()).indexOf(name));

  console.log('— selling');
  await editEq();
  await (await row('Silk rope (50 ft)')).getByLabel('Value each in gp').fill('10');
  await (await row('Trail rations')).getByLabel('Value each in gp').fill('0.5');
  await p.locator('[data-section=equipment] .equip-table tbody').first().click({ position: { x: 1, y: 1 } });
  await editEq();
  const gpBefore = await carriedGp();
  // Outside edit mode: the row's ⋯ menu.
  await (await row('Silk rope (50 ft)')).getByRole('button', { name: /^Actions for / }).click();
  await p.getByRole('menuitem', { name: 'Sell…' }).click();
  const dlg = p.getByRole('dialog', { name: 'Sell Silk rope (50 ft)' });
  await expectText('sale is half the value', dlg.getByText(/^You get/), /^You get 5 gp\.$/);
  await dlg.getByRole('button', { name: 'Sell', exact: true }).click();
  check('sold item leaves the gear', !(await names()).includes('Silk rope (50 ft)'));
  check('the gold goes into carried coins', Number(await carriedGp()) === Number(gpBefore) + 5, `${gpBefore} → ${await carriedGp()}`);
  await p.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  check('Undo brings the item and the gold back', (await names()).includes('Silk rope (50 ft)') && (await carriedGp()) === gpBefore);
  // Edit mode: the gp button; part of a stack.
  await editEq();
  await (await row('Trail rations')).getByRole('button', { name: 'Sell Trail rations' }).click();
  const rations = p.getByRole('dialog', { name: 'Sell Trail rations' });
  await rations.getByLabel('How many to sell').fill('2');
  await rations.getByLabel('How many to sell').blur();
  await expectText('part of a stack', rations.getByText(/^You get/), /^You get 0\.5 gp\.$/);
  await rations.getByRole('button', { name: 'Sell', exact: true }).click();
  check('three rations left', (await (await row('Trail rations')).getByLabel('Quantity').inputValue()) === '3');
  check('half a gold piece comes as 5 sp', (await p.locator('[data-section=equipment]').getByLabel('sp carried', { exact: true }).inputValue()) === '23');
  await editEq();

  console.log('— weapons and armor in Equipment');
  const gearRow = (name: string) => p.locator('[data-section=equipment] li', { has: p.getByRole('button', { name, exact: true }) });
  check('weapons and armor are listed under the gear', (await gearRow('Longsword').count()) === 1 && (await gearRow('Breastplate').count()) === 1);
  const gpBeforeSword = Number(await carriedGp());
  await gearRow('Longsword').getByRole('button', { name: /^Actions for / }).click();
  await p.getByRole('menuitem', { name: 'Sell…' }).click();
  await p.getByRole('dialog', { name: 'Sell Longsword' }).getByRole('button', { name: 'Sell', exact: true }).click();
  check('a sold weapon leaves Offense and pays into coins', (await gearRow('Longsword').count()) === 0 && Number(await carriedGp()) > gpBeforeSword, `${gpBeforeSword} → ${await carriedGp()}`);
  await gearRow('Breastplate').getByRole('button', { name: /^Actions for / }).click();
  await p.getByRole('menuitem', { name: 'Drop' }).click();
  check('armor left behind is marked away', (await gearRow('Breastplate').getByText('away').count()) === 1);
  await gearRow('Breastplate').getByRole('button', { name: 'Breastplate', exact: true }).click();
  await p.waitForTimeout(400);
  check('clicking a name goes to Defense', p.url().endsWith('#core') && (await p.locator('[data-section=defense]').isVisible()));
  await p.goto(`${args.url}/#character`);
  await gearRow('Breastplate').getByRole('button', { name: /^Actions for / }).click();
  await p.getByRole('menuitem', { name: 'Pick up' }).click();

  console.log('— stashing armor');
  await p.goto(`${args.url}/#core`);
  // Bringing armor back doesn't put it on again: wear it first.
  await p.locator('[data-section=defense]').getByLabel('Equipped').first().check();
  const acBefore = await p.locator('[data-section=defense] .stat').filter({ has: p.locator('.field-label', { hasText: /^AC$/ }) }).locator('.stat-value').innerText();
  await p.locator('[data-section=defense] .section-head').getByRole('button', { name: /^Edit / }).click();
  /** Open a weapon's or armor piece's settings from its card's gear button (edit mode). */
  const openGear = async (section: Locator, nth = 0) => {
    await section.getByRole('button', { name: 'Settings', exact: true }).nth(nth).click();
    return p.getByRole('dialog').filter({ hasText: /(Weapon|Armor) settings/ });
  };
  const closeGear = (dlg: Locator) => dlg.getByRole('button', { name: 'Close' }).click();
  {
    const dlg = await openGear(p.locator('[data-section=defense]'));
    await dlg.getByLabel('Away').check();
    await closeGear(dlg);
  }
  check('stashed armor is unequipped and can’t be worn', !(await p.locator('[data-section=defense]').getByLabel('Equipped').first().isChecked()) && (await p.locator('[data-section=defense]').getByLabel('Equipped').first().isDisabled()));
  const acAfter = await p.locator('[data-section=defense] .stat').filter({ has: p.locator('.field-label', { hasText: /^AC$/ }) }).locator('.stat-value').innerText();
  check('AC drops without it', parseInt(acAfter) < parseInt(acBefore), `${acBefore} → ${acAfter}`);

  console.log('— buffs as macros');
  const macroEdit2 = p.locator('[data-section=macros] .section-head').getByRole('button', { name: /^(Edit|Done editing) / });
  await macroEdit2.click();
  await p.getByRole('button', { name: '⌕ Find buff' }).click();
  await p.getByLabel('Find buff', { exact: true }).fill('shield of faith');
  await p.locator('[role=listbox]:not(.select-list) [role=option]', { hasText: /^Shield of Faith/ }).first().click();
  await macroEdit2.click();
  const acNow = async () => Number(await p.locator('[data-section=defense] .stat').filter({ has: p.locator('.field-label', { hasText: /^AC$/ }) }).locator('.stat-value').innerText().then((t) => t.replace(/\D+$/, '')));
  const acBeforeBuff = await acNow();
  await p.getByLabel('Activate Shield of Faith', { exact: true }).check({ force: true });
  // +2 deflection replaces the Ring of Protection's +1 (same type, no stacking).
  check('a buff from the data works as a macro (Shield of Faith over a ring +1)', (await acNow()) === acBeforeBuff + 1, `${acBeforeBuff} → ${await acNow()}`);
  await p.getByLabel('Activate Shield of Faith', { exact: true }).uncheck({ force: true });

  console.log('— potion switches its buff on');
  await p.goto(`${args.url}/#character`);
  await editEq();
  await p.getByLabel('What to search for').click();
  await p.locator('.select-list:popover-open').getByRole('option', { name: 'Potions (by spell)', exact: true }).click();
  await p.getByRole('button', { name: '⌕ Find potion spell' }).click();
  await p.getByLabel('Find potion spell').fill("bull's strength");
  await p.locator('[role=listbox]:not(.select-list) [role=option]', { hasText: /^Bull's Strength/ }).first().click();
  await editEq();
  await p.goto(`${args.url}/#core`);
  const strBefore = await p.locator('[data-section=abilities] tbody tr').first().innerText();
  await p.getByRole('button', { name: /^Use Potion of Bull's Strength.* and switch on Bull's Strength$/ }).click();
  const strAfter = await p.locator('[data-section=abilities] tbody tr').first().innerText();
  // Macro bonuses are temporary: they show in the Temp column (17 → 21).
  check('Use + on spends the potion and switches on its macro', (await p.getByLabel("Activate Bull's Strength", { exact: true }).isChecked()) && /\b21\b/.test(strAfter) && !/\b21\b/.test(strBefore), `${strBefore.replace(/\s+/g, ' ')} → ${strAfter.replace(/\s+/g, ' ')}`);
  check('the potion is used up', (await p.getByRole('list', { name: 'Consumables' }).getByText('×0').count()) === 1);

  console.log('— switched item effects');
  const fort = async () => Number((await p.locator('[data-section=defense] .stat').filter({ has: p.locator('.field-label', { hasText: /^Fortitude/ }) }).locator('.stat-value').innerText()).replace(/[^\d+-]/g, ''));
  const fortBefore = await fort();
  await p.goto(`${args.url}/#character`);
  await (await row('Cloak of Resistance +1')).getByRole('button', { name: /^Settings for / }).click();
  const cloakDetail = p.getByRole('dialog', { name: 'Cloak of Resistance +1' });
  await cloakDetail.getByLabel('Switched on and off').check();
  await cloakDetail.getByRole('button', { name: 'Close' }).click();
  await p.goto(`${args.url}/#core`);
  check('a switched effect stops applying on its own', (await fort()) === fortBefore - 1, `${fortBefore} → ${await fort()}`);
  await p.getByLabel('Activate Cloak of Resistance +1', { exact: true }).check({ force: true });
  check('its macro switches it on', (await fort()) === fortBefore, String(await fort()));

  console.log('— ammunition weight and value');
  const weaponsWeight = async () => {
    await p.goto(`${args.url}/#character`);
    const t = await p.getByRole('table', { name: 'Carried weight and value' }).locator('tr', { hasText: 'Gear' }).locator('td').nth(1).innerText();
    return Number(t.replace(/[^\d.]/g, ''));
  };
  const wBefore = await weaponsWeight();
  await p.goto(`${args.url}/#core`);
  const offenseEdit = p.locator('[data-section=offense] .section-head').getByRole('button', { name: /^(Edit|Done editing) / });
  await offenseEdit.click();
  await p.getByRole('button', { name: '⌕ Find ammo' }).first().click();
  await p.getByLabel('Find ammo', { exact: true }).fill('arrow');
  await p.locator('[role=listbox]:not(.select-list) [role=option]', { hasText: /^Arrow\b/ }).first().click();
  await p.getByLabel('Arrow count', { exact: true }).fill('20');
  await p.getByLabel('Arrow count', { exact: true }).blur();
  await p.getByRole('button', { name: 'Settings for Arrow', exact: true }).click();
  const arrowDlg = p.getByRole('dialog', { name: 'Arrow' });
  check('a picked ammo brings its price and weight', (await arrowDlg.getByLabel('Value of one in gp').inputValue()) === '0.05' && (await arrowDlg.getByLabel('Weight of one in lb').inputValue()) === '0.15');
  await arrowDlg.getByRole('button', { name: 'Close' }).click();
  // A special ability is priced as extra enhancement and brings its damage dice.
  const offense = p.locator('[data-section=offense]');
  const firstWeapon = await offense.getByLabel('Weapon name').first().inputValue();
  const specialDlg = await openGear(offense);
  check('the gear button opens that weapon', (await specialDlg.getByRole('heading', { name: firstWeapon }).count()) === 1);
  const valueBefore = Number(await specialDlg.getByLabel('Value in gp').inputValue());
  await specialDlg.getByRole('combobox', { name: 'Add a special ability' }).click();
  await p.getByRole('option', { name: /^Flaming \(\+1\)/ }).click();
  check('a picked special ability is listed with its bonus', (await specialDlg.getByLabel('Flaming bonus equivalent').inputValue()) === '+1', await specialDlg.getByLabel('Flaming bonus equivalent').inputValue());
  const valueAfter = Number(await specialDlg.getByLabel('Value in gp').inputValue());
  await closeGear(specialDlg);
  check('flaming raises the value as one more point of enhancement', valueAfter > valueBefore, `${valueBefore} → ${valueAfter}`);
  check('flaming adds its fire dice to the weapon', (await offense.locator('input[value="fire (flaming)"], input').evaluateAll((els) => els.filter((e) => (e as HTMLInputElement).value === 'fire (flaming)').length)) === 1);
  await offenseEdit.click();
  check('20 arrows add 3 lb to the gear carried (ammunition is kept in Equipment)', Math.abs((await weaponsWeight()) - wBefore - 3) < 0.01, `${wBefore} → ${await weaponsWeight()}`);
  await p.goto(`${args.url}/#core`);

  console.log('— special materials');
  const defense = p.locator('[data-section=defense]');
  const maxDexNow = async () => Number((await defense.locator('span', { has: p.locator('.field-label', { hasText: /^Max Dex$/ }) }).first().innerText()).replace(/\D+/g, ''));
  /** Put Defense in or out of edit mode, whatever state the checks above left it in. */
  const defenseEditing = async (on: boolean) => {
    const btn = defense.locator('.section-head').getByRole('button', { name: on ? /^Edit / : /^Done editing / });
    if (await btn.count()) await btn.click();
  };
  // The stash check above left the breastplate away: bring it back and wear it.
  await defenseEditing(true);
  {
    const dlg = await openGear(defense);
    await dlg.getByLabel('Away').uncheck();
    await closeGear(dlg);
  }
  await defense.getByLabel('Equipped').first().check();
  await defenseEditing(false);
  const dexBefore = await maxDexNow();
  await defenseEditing(true);
  {
    const dlg = await openGear(defense);
    await dlg.getByLabel('Special material').click();
    await p.locator('.select-list:popover-open').getByRole('option', { name: 'Mithral', exact: true }).click();
    await closeGear(dlg);
  }
  const mithralTip = (await defense.locator('.chip', { hasText: /^mithral$/ }).first().getAttribute('title')) ?? '';
  check('the material chip says what mithral does', /15 lb · counts as light · max Dex \d+ · ACP -1 · spell failure 15%/.test(mithralTip), mithralTip);
  await defenseEditing(false);
  check('mithral raises max Dex by 2', (await maxDexNow()) === dexBefore + 2, `${dexBefore} → ${await maxDexNow()}`);

  console.log('— broken weapons');
  // The longsword was sold above; the longbow is a projectile weapon: hardness 5, 5 hp, broken at 2 or fewer.
  await p.goto(`${args.url}/#core`);
  const bow = 'Composite longbow (+2)';
  const bowAttack = async () => (await p.locator('[data-section=offense] .weapon-grid', { has: p.locator('input[aria-label="Weapon name"]') }).first().innerText()).replace(/Str \+\d+/, '').match(/[+-]\d+/)![0];
  const atkBefore = Number(await bowAttack());
  const offEdit = p.locator('[data-section=offense] .section-head').getByRole('button', { name: /^(Edit|Done editing) / });
  await offEdit.click();
  const bowDlg = await openGear(p.locator('[data-section=offense]'));
  check('a weapon gets hardness and hp from the table (bow: 5 / 5)', (await bowDlg.getByLabel(`${bow} hardness`).getAttribute('placeholder')) === '5' && (await bowDlg.getByLabel(`${bow} maximum hit points`).getAttribute('placeholder')) === '5');
  await bowDlg.getByLabel(`${bow} hit points left`).fill('2');
  await bowDlg.getByLabel(`${bow} hit points left`).blur();
  await closeGear(bowDlg);
  await offEdit.click();
  check('a broken weapon takes −2 on attacks', Number(await bowAttack()) === atkBefore - 2, `${atkBefore} → ${await bowAttack()}`);
  await expectText('and is marked broken', p.locator('[data-section=offense]').getByText(/^broken 2\/5$/), /broken 2\/5/);

  console.log('— item-granted abilities');
  await p.goto(`${args.url}/#character`);
  await editEq();
  await p.getByLabel('What to search for').click();
  await p.locator('.select-list:popover-open').getByRole('option', { name: 'Gear & magic items', exact: true }).click();
  await p.getByRole('button', { name: '⌕ Find gear or magic item' }).click();
  await p.getByLabel('Find gear or magic item').fill('bag of tricks, rust');
  await p.locator('[role=listbox]:not(.select-list) [role=option]', { hasText: /^Bag of Tricks, Rust/ }).first().click();
  await editEq();
  const specialNames = async () => {
    await p.goto(`${args.url}/#core`);
    return p.locator('[data-section=special] input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  };
  check('a picked item with uses brings its power to Abilities & Consumables', (await specialNames()).includes('Bag of Tricks, Rust'));
  await p.goto(`${args.url}/#character`);
  await (await row('Bag of Tricks, Rust')).getByRole('button', { name: /^Actions for / }).click();
  await p.getByRole('menuitem', { name: 'Sell…' }).click();
  await p.getByRole('dialog', { name: 'Sell Bag of Tricks, Rust' }).getByRole('button', { name: 'Sell', exact: true }).click();
  // Switch tabs in-app (a reload would drop the Undo toast).
  await p.locator('nav').getByRole('button', { name: 'Core', exact: true }).click();
  const namesNow = () => p.locator('[data-section=special] input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  check('selling the item takes its power', !(await namesNow()).includes('Bag of Tricks, Rust'));
  await p.getByRole('status').getByRole('button', { name: 'Undo' }).click();
  check('Undo brings the item’s power back too', (await namesNow()).includes('Bag of Tricks, Rust'));

  console.log('— class features with uses');
  // Picking a class opens its progression; Ki Pool goes to Resources, Stunning Fist to Abilities & Consumables.
  const classesEdit = p.locator('[data-section=classes] .section-head').getByRole('button', { name: /^(Edit|Done editing) / });
  await classesEdit.click();
  await p.getByRole('button', { name: '+ Class' }).click();
  await p.getByLabel('Class name').last().fill('Monk');
  await p.getByLabel('Class name').last().blur();
  const monk = p.getByRole('dialog', { name: 'Monk progression' });
  await monk.locator('tbody tr').first().waitFor();
  await monk.locator('tbody tr').nth(3).getByRole('button', { name: 'Ki Pool', exact: true }).click();
  await monk.getByRole('button', { name: '+ Resources' }).click();
  check('Ki Pool is in Resources, not a special ability', (await monk.getByText('In Resources ✓').count()) === 1);
  await monk.locator('tbody tr').first().getByRole('button', { name: 'Stunning Fist', exact: true }).click();
  await monk.getByRole('button', { name: '+ Abilities & Consumables' }).click();
  await monk.getByRole('button', { name: 'Close' }).click();
  const weaponNames = () => p.locator('[data-section=offense] input[aria-label="Weapon name"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  check('picking Monk adds an unarmed strike to Offense', (await weaponNames()).includes('Unarmed strike'), String(await weaponNames()));
  const poolNames = await p.locator('[data-section=readiness] input[aria-label="Pool name"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  const abilityNames = await p.locator('[data-section=special] input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  check('pool and ability are on the sheet', poolNames.includes('Ki Pool') && abilityNames.includes('Stunning Fist') && !abilityNames.includes('Ki Pool'), `${poolNames} / ${abilityNames.filter((n) => n.length > 2)}`);
  await p.getByLabel('Remove class').last().click();
  await p.getByRole('status').getByRole('button', { name: 'Remove all 3' }).click();
  check('removing the class can take its unarmed strike too', !(await weaponNames()).includes('Unarmed strike'));
  const poolsAfter = await p.locator('[data-section=readiness] input[aria-label="Pool name"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  check('removing the class can take its pool and ability too', !poolsAfter.includes('Ki Pool') && (await p.locator('[data-section=special] input').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).every((v) => v !== 'Stunning Fist'));
  await classesEdit.click();
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  // Valeros retrained as an 8th-level monk.
  const k = { ...fixture.classes[0], name: 'Monk', presetId: 'monk', bab: '3/4', archetypes: [] };
  const haste = { id: 'haste-1', name: 'Haste', category: 'spell', libraryId: 'haste', active: false, effects: [{ id: 'h1', key: 'attack.extra', value: '1', type: 'untyped' }], damageDice: [], situational: [], notes: '' };
  const monk = { ...fixture, macros: [...fixture.macros, haste], classes: [k], favoredClassIds: [k.id], levels: Array.from({ length: 8 }, (_, i) => ({ ...fixture.levels[0], id: `monk-${i}`, classId: k.id, gestaltClassId: '' })) };
  await seedCharacter(p, monk);
  console.log('— unarmed strike and flurry');
  await p.goto(`${args.url}/#core`);
  const offense = p.locator('[data-section=offense]');
  const editOffense = () => offense.locator('.section-head').getByRole('button', { name: /^(Edit|Done editing) / }).click();
  await editOffense();
  await offense.getByRole('button', { name: '+ Unarmed strike' }).click();
  await editOffense();
  await expectText('an 8th-level monk strikes for 1d10', offense.getByText(/^1d10/).first(), /^1d10/);
  await p.goto(`${args.url}/#character`);
  check('the unarmed strike is not listed as gear', (await p.locator('[data-section=equipment]').getByText('Unarmed strike').count()) === 0);
  await p.goto(`${args.url}/#core`);
  await expectText('flurry of blows shows four attacks', offense.getByText('Flurry of Blows', { exact: true }).locator('..'), /Flurry of Blows\s*[+-]\d+\/[+-]\d+\/[+-]\d+\/[+-]\d+$/i);
  check('only the unarmed strike flurries', (await offense.getByText('Flurry of Blows', { exact: true }).count()) === 1);
  // Haste: one more attack at the highest bonus, on the Melee stat and on each weapon.
  const meleeLine = offense.locator('.stat', { has: p.locator('.field-label', { hasText: /^Melee$/ }) }).locator('.stat-value');
  const hasteBefore = (await meleeLine.innerText()).trim();
  await p.goto(`${args.url}/#core`);
  await p.getByLabel('Activate Haste').check({ force: true });
  const hasteAfter = (await meleeLine.innerText()).trim();
  const pieces = (t: string) => t.split('/').length;
  check('Haste adds an attack at the highest bonus', pieces(hasteAfter) === pieces(hasteBefore) + 1 && hasteAfter.split('/')[0] === hasteAfter.split('/')[1], `${hasteBefore} → ${hasteAfter}`);
  await p.getByLabel('Activate Haste').uncheck({ force: true });
  await editOffense();
  await offense.getByRole('button', { name: '− Unarmed strike' }).click();
  check('the button removes it again', (await offense.getByRole('button', { name: '+ Unarmed strike' }).count()) === 1);
  await editOffense();
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  // Valeros as an 8th-level warpriest, then a sacred fist.
  const k = { ...fixture.classes[0], name: 'Warpriest', presetId: 'warpriest', bab: '3/4', archetypes: [] };
  const wp = { ...fixture, classes: [k], favoredClassIds: [k.id], levels: Array.from({ length: 8 }, (_, i) => ({ ...fixture.levels[0], id: `wp-${i}`, classId: k.id, gestaltClassId: '' })) };
  await seedCharacter(p, wp);
  console.log('— archetype unarmed strikes');
  await p.goto(`${args.url}/#core`);
  const offense = p.locator('[data-section=offense]');
  check('a plain warpriest has no flurry', (await offense.getByText('Flurry of Blows', { exact: true }).count()) === 0);
  await p.getByRole('button', { name: 'Warpriest progression table' }).click();
  const prog = p.getByRole('dialog', { name: 'Warpriest progression' });
  await prog.getByLabel('Add an archetype').fill('Sacred Fist');
  await p.locator('.select-list:popover-open').getByRole('option', { name: 'Sacred Fist', exact: true }).click();
  await prog.getByRole('button', { name: 'Close' }).click();
  await expectText('Sacred Fist adds an unarmed strike at the monk table', offense.getByText(/^1d10/).first(), /^1d10/);
  await expectText('and flurries on the warpriest BAB', offense.getByText('Flurry of Blows', { exact: true }).locator('..'), /Flurry of Blows\s*[+-]\d+\/[+-]\d+\/[+-]\d+\/[+-]\d+$/i);
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await seedCharacter(p, JSON.parse(readFileSync('scripts/fixtures/valeros.json', 'utf8')));
  console.log('— trait lookup and compendium');
  await p.goto(`${args.url}/#character`);
  const traits = p.locator('[data-section=traits]');
  await traits.locator('.section-head').getByRole('button', { name: /^Edit / }).click();
  const traitNames = () => traits.getByLabel('Trait name').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  await p.getByRole('button', { name: '⌕ Find trait' }).click();
  await p.getByLabel('Find trait', { exact: true }).fill('indomitable faith');
  await p.locator('[role=listbox]:not(.select-list) [role=option]', { hasText: /^Indomitable Faith/ }).first().click();
  check('a picked trait is added with its category', (await traitNames()).includes('Indomitable Faith') && (await traits.getByLabel('Category').last().inputValue()) === 'Faith', (await traitNames()).join(', '));
  await p.goto(`${args.url}/#settings`);
  const comp = p.locator('[data-section=settings-compendium]');
  await comp.getByLabel('Search the compendium').fill('fireball');
  const results = comp.getByRole('list', { name: 'Search results' });
  await expectText('the compendium finds a spell by name', results.locator('li').first(), /Fireball[\s\S]*Spell/i);
  await results.locator('li').first().getByRole('button').click();
  const entry = p.getByRole('dialog', { name: 'Fireball' });
  await expectText('and shows it in full', entry, /Range[\s\S]*long/i);
  await entry.getByRole('button', { name: 'Close' }).click();
  await comp.getByLabel('Search the compendium').fill('stunning fist');
  await expectText('one search covers feats and class features', results, /Feat[\s\S]*Class feature/i);
  await comp.getByRole('button', { name: 'Feats', exact: true }).click();
  check('a kind can be left out of the search', (await results.locator('li', { hasText: /Stunning Fist\s*Feat\b/i }).count()) === 0);
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await seedCharacter(p, JSON.parse(readFileSync('scripts/fixtures/valeros.json', 'utf8')));
  console.log('— crafting');
  await p.goto(`${args.url}/#settings`);
  check('the Crafting tab is off until it is turned on', (await p.locator('nav').getByRole('button', { name: 'Crafting', exact: true }).count()) === 0);
  await p.getByLabel(/Crafting tab/).check();
  await p.locator('nav').getByRole('button', { name: 'Crafting', exact: true }).click();
  const craft = p.locator('[data-section=crafting]');
  const stat = async (section: Locator, label: RegExp) => (await section.locator('.stat', { has: p.locator('.field-label', { hasText: label }) }).first().locator('.stat-value').innerText()).trim();
  check('the base pace is 1,000 gp per 8 hours', (await stat(craft, /^gp per 8 hours$/i)) === '1,000', await stat(craft, /^gp per 8 hours$/i));
  await craft.locator('.section-head').getByRole('button', { name: /^Edit / }).click();
  await craft.getByRole('button', { name: '+ Common steps' }).click();
  await craft.getByLabel('Use Working faster').check();
  await craft.getByLabel('Favored class bonus amount').fill('1000');
  await craft.getByLabel('Favored class bonus amount').blur();
  await craft.getByLabel('Use Favored class bonus').check();
  check('working faster then +1,000 gives 3,000', (await stat(craft, /^gp per 8 hours$/i)) === '3,000', await stat(craft, /^gp per 8 hours$/i));
  await craft.getByRole('button', { name: 'Move Favored class bonus up' }).click();
  check('reordering the steps changes the pace: +1,000 then doubled is 4,000', (await stat(craft, /^gp per 8 hours$/i)) === '4,000', await stat(craft, /^gp per 8 hours$/i));
  const projects = p.locator('[data-section=craftProjects]');
  await projects.locator('.section-head').getByRole('button', { name: /^Edit / }).click();
  await projects.getByRole('button', { name: '+ Magic item' }).click();
  await projects.getByLabel('Item being crafted').fill('Cloak of Elvenkind');
  await projects.getByLabel('Market price in gp').fill('200');
  await projects.getByLabel('Caster level').fill('3');
  await projects.getByLabel('Caster level').blur();
  check('the DC is 5 + caster level + 5 for working faster', (await stat(projects, /^DC$/)) === '13', await stat(projects, /^DC$/));
  check('materials cost half the price', (await stat(projects, /^Materials$/i)) === '100 gp', await stat(projects, /^Materials$/i));
  await projects.getByRole('button', { name: /^Pay materials/ }).click();
  await p.goto(`${args.url}/#core`);
  check('paying takes the gold from carried coins', (await p.locator('[data-section=currency]').getByLabel('gp carried', { exact: true }).inputValue()) === '43');
  await p.locator('nav').getByRole('button', { name: 'Crafting', exact: true }).click();
  await projects.getByRole('button', { name: /^Log 8 hours/ }).click();
  await projects.getByRole('button', { name: 'Add to Equipment' }).click();
  await p.goto(`${args.url}/#character`);
  const names = await p.locator('[data-section=equipment] input[aria-label="Item name"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
  check('the finished item lands in Equipment', names.includes('Cloak of Elvenkind'), names.join(', '));
  // A custom item is priced from what it does; an existing one comes from the rules data.
  await p.locator('nav').getByRole('button', { name: 'Crafting', exact: true }).click();
  await projects.getByRole('button', { name: '+ Custom magic item' }).click();
  const builder = p.getByRole('dialog').filter({ hasText: 'Price builder' });
  await builder.getByLabel('Bonus', { exact: true }).fill('4');
  await builder.getByLabel('Bonus', { exact: true }).blur();
  await expectText('a +4 ability bonus is priced at 16,000 gp', builder.locator('footer'), /16,000 gp/);
  await builder.getByRole('button', { name: '+ Effect' }).click();
  await expectText('a second, lesser bonus counts at 1½: 22,000 gp', builder.locator('footer'), /22,000 gp[\s\S]*11,000 gp/);
  await builder.getByRole('button', { name: 'Done' }).click();
  check('the project takes the built price', (await projects.getByLabel('Market price in gp').last().inputValue()) === '22000', await projects.getByLabel('Market price in gp').last().inputValue());
  await projects.getByRole('button', { name: '⌕ Find item to craft' }).click();
  await p.getByLabel('Find item to craft', { exact: true }).fill('cloak of resistance +1');
  await p.locator('[role=listbox]:not(.select-list) [role=option]', { hasText: /^Cloak of Resistance \+1/ }).first().click();
  check('an item from the rules data starts a project at its price', (await projects.getByLabel('Item being crafted').last().inputValue()) === 'Cloak of Resistance +1' && (await projects.getByLabel('Market price in gp').last().inputValue()) === '1000', await projects.getByLabel('Market price in gp').last().inputValue());
  await ctx.close();
}

{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await seedCharacter(p, JSON.parse(readFileSync('scripts/fixtures/valeros.json', 'utf8')));
  console.log('— NPC sheet');
  await p.goto(`${args.url}/#settings`);
  const nav = p.locator('nav');
  check('there is no Stat Block tab on a player character', (await nav.getByRole('button', { name: 'Stat Block', exact: true }).count()) === 0);
  await p.getByLabel(/NPC sheet/).check();
  await nav.getByRole('button', { name: 'Stat Block', exact: true }).click();
  const block = p.getByRole('article', { name: 'Stat block' });
  {
    // The Foundry export downloads an actor file.
    await nav.getByRole('button', { name: 'Settings', exact: true }).click();
    const [download] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Export for Foundry VTT' }).click()]);
    const actor = JSON.parse(readFileSync(await download.path(), 'utf8'));
    check('the Foundry export is an npc actor with its classes and gear', download.suggestedFilename() === 'Valeros.foundry-pf1.json' && actor.type === 'npc' && actor.system.abilities.str.value === 17 && actor.items.some((i: { name: string; type: string }) => i.name === 'Fighter' && i.type === 'class') && actor.items.some((i: { name: string; type: string }) => i.name === 'Longsword' && i.type === 'weapon'), `${download.suggestedFilename()} ${actor.type} ${actor.items.length} items`);
    await nav.getByRole('button', { name: 'Stat Block', exact: true }).click();
  }
  await expectText('the stat block names the NPC and its challenge rating', block, /Valeros\s*CR 4[\s\S]*XP 1,200/i);
  await expectText('and writes out its defenses and attacks', block, /AC 21, touch 13, flat-footed 19[\s\S]*Melee \+1 longsword \+4 \(1d8\+8\/19–20\)/);
  const sbSection = p.locator('[data-section=statBlock]');
  await sbSection.locator('.section-head').getByRole('button', { name: /^Edit / }).click();
  await sbSection.getByLabel('Challenge rating').fill('6');
  await sbSection.getByLabel('Challenge rating').blur();
  await expectText('a typed challenge rating replaces the worked-out one', block, /CR 6[\s\S]*XP 2,400/i);
  await nav.getByRole('button', { name: 'Core', exact: true }).click();
  const classes = p.locator('[data-section=classes]');
  await expectText('Class Info shows the challenge rating instead of experience', classes.locator('.stat', { has: p.locator('.field-label', { hasText: /^CR/ }) }), /6[\s\S]*2,400 XP/i);
  check('the experience field is gone on an NPC sheet', (await classes.getByLabel('Current experience').count()) === 0);
  await ctx.close();
}

if (errors.length) {
  failed += errors.length;
  console.log('page errors:', errors);
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
await browser.close();
process.exit(failed ? 1 : 0);
