import { loadDb } from '../../lib/db';
import type { DbRace } from '../../lib/db/types';

class RaceDialog {
  open = $state(false);
  name = $state('');
  races = $state<DbRace[]>([]);

  async load() {
    if (!this.races.length) this.races = await loadDb('races');
    return this.races;
  }

  find(name: string): DbRace | undefined {
    const n = name.trim().toLowerCase();
    return this.races.find((r) => r.name.toLowerCase() === n);
  }

  async show(name: string) {
    (document.activeElement as HTMLElement | null)?.blur();
    await this.load();
    this.name = this.find(name)?.name ?? '';
    this.open = true;
  }
}

export const raceDialog = new RaceDialog();
