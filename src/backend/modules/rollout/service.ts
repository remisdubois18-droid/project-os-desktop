/**
 * Vagues déplacées ici (D-864, UC-16) : une vague qui change de date ne déplace aucune ligne. Ce service retient seulement le déplacement, le temps
 * que l'écran propose de décaler les dates restées en arrière. Rien n'est écrit : l'Espace de travail refermé, il n'y a plus rien à proposer.
 */
import type { Item } from '../../../core/contracts/entities';
import { dayNumber } from '../../../core/domain/dates';
import { pushTo } from '../../../core/domain/grouping';
import { waveTypeOf } from '../../../core/rollout/config';
import { rowsLeft, waveDay, waveSpan, type MovedWave, type WaveSpan } from '../../../core/rollout/waves';
import type { WorkspaceSession } from '../../workspace/session';

export class RolloutService {
  /**
   * Par vague : ses dates d'avant ; `older` : pour une ligne qui n'avait pas suivi un déplacement plus ancien, les dates d'alors ; `told` : déjà proposé
   * à l'écran.
   */
  private readonly moved = new Map<string, { from: WaveSpan; older: ReadonlyMap<string, WaveSpan>; to: string; told: boolean }>();

  constructor(private readonly s: WorkspaceSession) {}

  follow(item: Item, before: Item): void {
    if (this.s.rehearsing) return; // un essai d'automatisme : la vague ne bouge pas
    const def = this.s.projects.methodOf(this.s.projects.get(item.projectId));
    if (waveTypeOf(def) !== item.typeKey) return;
    const [was, now] = [waveSpan(def, before), waveSpan(def, item)];
    const [from, to] = [waveDay(was), waveDay(now)];
    if (from === null || to === null || from === to || (was.start === null) !== (now.start === null)) return;
    const last = this.moved.get(item.id);
    // Deux déplacements de suite : une ligne qui n'a pas suivi le premier se décale du premier jour au dernier, une ligne qui l'a suivi du second seulement.
    const origin = (id: string): WaveSpan => last!.older.get(id) ?? last!.from;
    const behind = last?.to === from ? rowsLeft(def, this.s.items.listReadable({ projectId: item.projectId }), item.id, origin, was) : [];
    this.moved.set(item.id, { from: was, older: new Map(behind.map((id) => [id, origin(id)])), to, told: false });
    this.s.notify({ entityKind: 'item', entityId: item.id, projectId: item.projectId, action: 'rollout.waveMoved' });
  }

  takeMoved(): MovedWave[] {
    return [...this.moved].flatMap(([id, m]) => {
      if (m.told) return [];
      m.told = true;
      const row = this.s.db.get<{ project_id: string }>('SELECT project_id FROM items WHERE id = ? AND deleted_at IS NULL', id);
      if (!row) return [];
      const wave = this.s.items.get(id);
      const def = this.s.projects.methodOf(this.s.projects.get(wave.projectId));
      const now = waveSpan(def, wave);
      // Geste refusé en entier, ou vague changée depuis : plus rien à proposer.
      if (waveDay(now) !== m.to) return [];
      const origin = (row: string): WaveSpan => m.older.get(row) ?? m.from;
      const byDays = new Map<number, string[]>();
      for (const row of rowsLeft(def, this.s.items.listReadable({ projectId: wave.projectId }), id, origin, now)) {
        const from = waveDay(origin(row));
        const days = from === null ? 0 : dayNumber(m.to) - dayNumber(from);
        if (days !== 0) pushTo(byDays, days, row);
      }
      return [...byDays].map(([days, rowIds]) => ({ id, projectId: wave.projectId, title: wave.title, days, day: m.to, rowIds }));
    });
  }
}
