/** D-478 — historique lisible quand chaque champ s'enregistre seul : séries réunies à l'affichage, rien n'est retiré (`history-groups.ts`). */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { HistoryEvent, MethodVersionRecord } from '../../src/core/contracts/entities';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { historySeries } from '../../src/renderer/features/projects/history-groups';
import { describeItemEvent } from '../../src/renderer/features/projects/history-text';
import { ItemHistoryList } from '../../src/renderer/features/projects/item-history-list';

let seq = 100;
const event = (minute: number, changes: [string, unknown, unknown][], over: Partial<HistoryEvent> = {}): HistoryEvent => {
  seq -= 1;
  return {
    seq, id: `e${seq}`, at: new Date(2026, 11, 22, 14, minute).toISOString(), actorId: null, actorName: 'Alex', projectId: 'p1', entityKind: 'item', entityId: 'i1', action: 'updated',
    changes: changes.map(([field, before, after]) => ({ field, before, after })) as HistoryEvent['changes'], data: { ref: 'A-1' }, correlationId: null, ...over,
  };
};
const text = (ev: HistoryEvent) => ev.changes.map((c) => `${c.field} : ${String(c.before)} → ${String(c.after)}`).join(' ; ') || ev.action;

describe('séries de modifications', () => {
  it('dix champs modifiés à la suite : une ligne, dix changements, dix événements gardés', () => {
    const events = Array.from({ length: 10 }, (_, i) => event(30 - i, [[`fields.c${i}`, null, i]]));
    const series = historySeries(events);
    expect(series).toHaveLength(1);
    expect(series[0]!.shown.changes).toHaveLength(10);
    expect(series[0]!.events).toEqual(events);
    const html = renderToStaticMarkup(createElement(ItemHistoryList, { events, describe: text }));
    expect(html).toContain('10 modifications, une par une');
  });

  it('même champ plusieurs fois : première valeur → dernière valeur ; valeur remise : dite, et la valeur perdue reste dans le détail', () => {
    const [net] = historySeries([event(12, [['title', 'B', 'C']]), event(11, [['title', 'A', 'B']])]);
    expect(net!.shown.changes).toEqual([{ field: 'title', before: 'A', after: 'C' }]);
    const events = [event(12, [['title', 'Faute', 'A']]), event(11, [['title', 'A', 'Faute']])];
    expect(historySeries(events)[0]).toMatchObject({ backToStart: ['title'] });
    const html = renderToStaticMarkup(createElement(ItemHistoryList, { events, describe: text }));
    expect(html).toContain('1 champ remis à sa valeur de départ');
    expect(html).toContain('title : A → Faute');
  });

  it('jamais réunis : autre personne, autre élément, changement de statut, geste d’un module, lot, ou plus de dix minutes d’écart', () => {
    const base = event(30, [['title', 'A', 'B']]);
    for (const other of [
      event(29, [['title', 'Z', 'A']], { actorName: 'Léa' }),
      event(29, [['title', 'Z', 'A']], { entityId: 'i2' }),
      event(29, [['state', 'a', 'b']], { action: 'transitioned' }),
      event(29, [['title', 'Z', 'A']], { data: { summary: 'Rempli par l’assistant' } }),
      event(29, [['title', 'Z', 'A']], { correlationId: 'lot' }),
      event(19, [['title', 'Z', 'A']]),
    ]) {
      expect(historySeries([base, other])).toHaveLength(2);
    }
  });

  it('contenu effacé définitivement : jamais réuni, le libellé reste lisible', () => {
    const purged = { data: { purged: 'empreinte' } };
    const events = [event(30, [], purged), event(29, [], purged)];
    expect(historySeries(events)).toHaveLength(2);
  });
});

describe('retrouver un ancien choix', () => {
  it('champ « lien » et étape : l’élément et l’étape sont nommés, jamais leur identifiant', () => {
    const type = { key: 'action', label: 'Action', fields: [{ key: 'lot', label: 'Lot', type: 'reference', refType: 'lot' }] } as unknown as ObjectTypeDef;
    const method = { definition: { objectTypes: [type], workflows: [], phases: [{ key: 'cadrage', label: 'Cadrage' }, { key: 'realisation', label: 'Réalisation' }] } } as unknown as MethodVersionRecord;
    const ev = event(10, [['fields.lot', 'id-1', 'id-2'], ['phase', 'cadrage', 'realisation']]);
    expect(describeItemEvent(ev, type, method, 'action', new Map([['id-1', { ref: 'L-1', title: 'Réseau' }]]))).toBe('Lot : L-1 « Réseau » → un élément supprimé ; Étape : Cadrage → Réalisation');
  });
});
