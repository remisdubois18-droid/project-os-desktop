/**
 * Logique pure de synchronisation (chantier K, mission 2, UC-42) : horodatage logique hybride et ordre des opérations.
 */
import { describe, expect, it } from 'vitest';
import { compareHlc, formatHlc, initialHlc, MAX_COUNTER, orderOperations, parseHlc, receive, tick, type Hlc, type SyncOperation } from '../../src/core/sync';

describe('horodatage logique hybride', () => {
  it('le nœud est un paramètre validé ; rien n’est généré', () => {
    expect(initialHlc('poste-a')).toEqual({ wall: 0, counter: 0, node: 'poste-a' });
    expect(() => initialHlc('')).toThrow(/nœud invalide/);
    expect(() => initialHlc('a:b')).toThrow(/nœud invalide/);
  });

  it('événements locaux strictement croissants, même quand l’horloge du poste recule ou stagne', () => {
    let h = initialHlc('a');
    const seen: Hlc[] = [];
    for (const now of [1000, 1000, 1000, 900, 2000, 1500]) {
      h = tick(h, now);
      seen.push(h);
    }
    for (let i = 1; i < seen.length; i++) expect(compareHlc(seen[i - 1]!, seen[i]!)).toBe(-1);
    expect(seen.map((x) => `${x.wall}.${x.counter}`)).toEqual(['1000.0', '1000.1', '1000.2', '1000.3', '2000.0', '2000.1']);
  });

  it('réception : l’horloge avance au-delà de l’horodatage reçu (causalité) ; dérive excessive refusée', () => {
    const local = { wall: 1000, counter: 4, node: 'a' };
    const remote = { wall: 5000, counter: 2, node: 'b' };
    const after = receive(local, remote, 3000);
    expect(after).toEqual({ wall: 5000, counter: 3, node: 'a' });
    expect(compareHlc(remote, after)).toBe(-1);
    expect(receive({ wall: 5000, counter: 7, node: 'a' }, { wall: 5000, counter: 9, node: 'b' }, 4000)).toEqual({ wall: 5000, counter: 10, node: 'a' });
    expect(receive(local, { wall: 10, counter: 0, node: 'b' }, 8000)).toEqual({ wall: 8000, counter: 0, node: 'a' });
    expect(() => receive(local, { wall: 10 * 60_000, counter: 0, node: 'b' }, 1000)).toThrow(/Horloge distante en avance/);
  });

  it('compteur épuisé : erreur explicite, jamais un horodatage répété', () => {
    expect(() => tick({ wall: 10, counter: MAX_COUNTER, node: 'a' }, 10)).toThrow(/compteur logique épuisé/);
  });

  it('forme texte triable dans l’ordre des horodatages ; lecture stricte', () => {
    const list: Hlc[] = [
      { wall: 2, counter: 0, node: 'a' },
      { wall: 1, counter: 16, node: 'b' },
      { wall: 1, counter: 16, node: 'a' },
      { wall: 1_727_000_000_000, counter: 1, node: 'z' },
    ];
    const texts = list.map(formatHlc);
    expect([...texts].sort()).toEqual([...list].sort(compareHlc).map(formatHlc));
    for (const t of texts) expect(formatHlc(parseHlc(t))).toBe(t);
    expect(() => parseHlc('1:2:3')).toThrow(/illisible/);
  });
});

describe('ordre des opérations', () => {
  const op = (id: string, hlc: Hlc, title = id): SyncOperation => ({ id, hlc: formatHlc(hlc), entity: { kind: 'item', id: 'x' }, baseRev: 1, changes: [{ field: 'title', before: null, after: title }], accountId: 'acc' });
  it('ordre total déterministe, quel que soit l’ordre d’arrivée ; doublons gardés une fois ; illisibles écartés', () => {
    const a = op('01', { wall: 5, counter: 0, node: 'b' });
    const b = op('02', { wall: 5, counter: 0, node: 'a' });
    const c = op('03', { wall: 4, counter: 9, node: 'z' });
    const bad = { ...op('04', { wall: 1, counter: 0, node: 'a' }), hlc: 'n’importe quoi' };
    const r1 = orderOperations([a, b, c, a, bad]);
    const r2 = orderOperations([c, bad, b, a]);
    expect(r1.ordered.map((o) => o.id)).toEqual(['03', '02', '01']);
    expect(r2.ordered.map((o) => o.id)).toEqual(['03', '02', '01']);
    expect(r1.duplicates).toEqual(['01']);
    expect(r1.rejected).toEqual([expect.objectContaining({ id: '04' })]);
    expect(orderOperations([a, { ...a, changes: [] }]).duplicates).toEqual(['01 (contenu différent)']);
  });
});
