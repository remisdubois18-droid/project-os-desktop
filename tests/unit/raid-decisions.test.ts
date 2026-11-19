/**
 * BAO-11, étape 3 — décisions : « pourquoi » montré ; décision ouverte ou close sans « pourquoi » signalée, seulement si
 * le bloc désigne le champ ; réunion liée lue dans les liens `decided_in` (déjà posés quand une décision naît d'une
 * réunion) ; réunions proposables : éléments de trait `meeting` du projet seulement. Valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { Item, Link } from '../../src/core/contracts/entities';
import { resolveRaidConfig } from '../../src/core/raid/config';
import { computeDecisions, DECIDED_IN, meetingChoices } from '../../src/core/raid/decisions';
import { item, raidItems, raidMethod } from '../fixtures/raid/projet';

const def = raidMethod({ decisions: [{ typeKey: 'decision', reasonField: 'pourquoi' }] });
const cfg = () => resolveRaidConfig(def).config;
const items = (): Item[] => {
  const all = raidItems();
  all.find((i) => i.ref === 'D-2')!.fields.pourquoi = 'Le fournisseur livre en retard.';
  all.push(item('reunion', 'R-2', 'Réunion de chantier', 'tenue', { date_reunion: '2026-11-05' }), item('decision', 'D-3', 'Décision abandonnée', 'abandonnee', { pourquoi: '  ' }));
  return all;
};
const link = (id: string, fromId: string, toId: string, kind = DECIDED_IN, extra: Partial<Link> = {}): Link => ({ id, projectId: 'p1', fromId, toId, kind, createdAt: '2026-11-05T10:00:00.000Z', createdBy: 'Essai', ...extra });

describe('décisions : pourquoi et réunion', () => {
  it('« pourquoi » montré, absence signalée pour une décision ouverte, close ou abandonnée', () => {
    const d = computeDecisions(def, cfg(), items(), []);
    expect(d.reasonLabel).toBe('Pourquoi');
    expect(d.rows.map((r) => [r.ref, r.reason, r.missingReason])).toEqual([
      ['D-1', null, true],
      ['D-2', 'Le fournisseur livre en retard.', false],
      ['D-3', null, true],
    ]);
    expect(d.missing).toBe(2);
  });

  it('bloc sans champ du « pourquoi » : rien n’est signalé', () => {
    const plain = raidMethod(true);
    const d = computeDecisions(plain, resolveRaidConfig(plain).config, items(), []);
    expect(d.reasonLabel).toBeNull();
    expect(d.rows.every((r) => r.reason === null && !r.missingReason)).toBe(true);
    expect(d.missing).toBe(0);
  });

  it('réunion liée par decided_in (décision → réunion) ; autres genres et autres sens ignorés ; extrémité de remplacement', () => {
    const links = [
      link('l1', 'id-D-2', 'id-R-1'),
      link('l2', 'id-D-1', 'id-R-1', 'relates_to'),
      link('l3', 'id-R-2', 'id-D-1'),
      link('l4', 'id-D-1', 'id-absente', DECIDED_IN, { toEnd: { itemId: 'id-absente', projectId: 'p1', ref: 'R-9', title: 'Réunion hors copie', stateLabel: null, category: null, deleted: false, computedAt: '' } as never }),
    ];
    const d = computeDecisions(def, cfg(), items(), links);
    expect(d.rows.find((r) => r.ref === 'D-2')!.meetings).toEqual([{ linkId: 'l1', meetingId: 'id-R-1', ref: 'R-1', title: 'Comité de pilotage', date: '2026-11-27', known: true }]);
    expect(d.rows.find((r) => r.ref === 'D-1')!.meetings).toEqual([{ linkId: 'l4', meetingId: 'id-absente', ref: 'R-9', title: 'Réunion hors copie', date: null, known: false }]);
    expect(d.rows.find((r) => r.ref === 'D-3')!.meetings).toEqual([]);
    expect(d.linksRead).toBe(true);
  });

  it('liens non lus (droit absent) : aucune réunion, et l’écran le sait', () => {
    const d = computeDecisions(def, cfg(), items(), null);
    expect(d.linksRead).toBe(false);
    expect(d.rows.every((r) => r.meetings.length === 0)).toBe(true);
  });

  it('réunions proposables : trait meeting, non supprimées, plus récentes d’abord, sans celles déjà liées', () => {
    const all = items();
    all.push(item('reunion', 'R-3', 'Réunion supprimée', 'planifiee', { date_reunion: '2026-12-01' }, { deletedAt: '2026-11-02T00:00:00.000Z' }));
    expect(meetingChoices(def, all, []).map((m) => [m.ref, m.date])).toEqual([
      ['R-1', '2026-11-27'],
      ['R-2', '2026-11-05'],
    ]);
    expect(meetingChoices(def, all, ['id-R-1']).map((m) => m.ref)).toEqual(['R-2']);
  });
});
