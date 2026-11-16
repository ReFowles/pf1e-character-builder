// The race dialog is mounted once in App.svelte; the race field and the
// ability scores callout open it.
import { loadDb } from '../../lib/db';
import type { DbRace } from '../../lib/db/types';

class RaceDialog {
  open = $state(false);
  /** Race shown in the dialog (a name from races.json). */
  name = $state('');
  races = $state<DbRace[]>([]);

  /** Fetch the race list once (lazily; the service worker keeps it offline). */
  async load() {
    if (!this.races.length) this.races = await loadDb('races');
    return this.races;
  }

  find(name: string): DbRace | undefined {
    const n = name.trim().toLowerCase();
    return this.races.find((r) => r.name.toLowerCase() === n);
  }

  async show(name: string) {
    // Let go of the race field first so its suggestion list closes under the dialog.
    (document.activeElement as HTMLElement | null)?.blur();
    await this.load();
    this.name = this.find(name)?.name ?? '';
    this.open = true;
  }
}

export const raceDialog = new RaceDialog();
