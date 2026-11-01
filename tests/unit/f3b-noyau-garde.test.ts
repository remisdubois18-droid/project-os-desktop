/**
 * F3B (UC-42 partiel) — noyau pur du garde d'un projet donné. Note honnête : ces essais et le code de `relay-guard.ts` ont été écrits dans la même passe, sans constat rouge préalable.
 */
import { describe, expect, it } from 'vitest';
import { lentVerdict, type LentLine } from '../../src/core/domain/relay-guard';
import { displayText } from '../../src/core/domain/project-file';
import { lentFallbackText, lentWindowText } from '../../src/core/domain/relay-text';

const base: LentLine = { role: 'gave', kind: 'lend', state: 'open', counterpartName: 'Marie', until: '2026-11-14', openedAt: '2026-11-12T08:00:00.000Z' };

describe('lentVerdict', () => {
  it('ne demande rien sans ligne, pour celui qui tient, pour une ligne fermée', () => {
    expect(lentVerdict(null, '2026-11-13').kind).toBe('none');
    expect(lentVerdict({ ...base, role: 'holds' }, '2026-11-13').kind).toBe('none');
    expect(lentVerdict({ ...base, state: 'closed' }, '2026-11-13').kind).toBe('none');
  });
  it('demande pour un prêt et pour un don définitif, avec le jour de début et de fin', () => {
    const lend = lentVerdict(base, '2026-11-13');
    expect(lend).toMatchObject({ kind: 'ask', relayKind: 'lend', since: '2026-11-12', until: '2026-11-14', overdueDays: 0 });
    const give = lentVerdict({ ...base, kind: 'transfer', until: null }, '2026-11-13');
    expect(give).toMatchObject({ kind: 'ask', relayKind: 'transfer', until: null });
  });
  it('un prêt en retard demande encore, et le dit', () => {
    const v = lentVerdict(base, '2026-11-17');
    expect(v).toMatchObject({ kind: 'ask', overdueDays: 3 });
    expect(lentWindowText(v as never).body).toContain('devait être rendu le 14/11/2026');
  });
  it('nettoie un nom hostile (contrôles, direction d’écriture, très long) et reste idempotent', () => {
    const hostile = `Mar\u0000ie‮${'x'.repeat(500)}`;
    const v = lentVerdict({ ...base, counterpartName: hostile }, '2026-11-13');
    if (v.kind !== 'ask') throw new Error('ask attendu');
    expect(v.counterpartName).not.toMatch(/[\u0000‮]/);
    expect(v.counterpartName.length).toBeLessThanOrEqual(200);
    expect(displayText(v.counterpartName)).toBe(v.counterpartName);
  });
  it('sans nom : « une autre personne »', () => {
    const v = lentVerdict({ ...base, counterpartName: null }, '2026-11-13');
    if (v.kind !== 'ask') throw new Error('ask attendu');
    expect(lentWindowText(v).title).toBe('Ce projet est chez une autre personne');
  });
  it('phrases par genre, sans mots interdits', () => {
    const lend = lentVerdict(base, '2026-11-13');
    const give = lentVerdict({ ...base, kind: 'transfer', until: null }, '2026-11-13');
    if (lend.kind !== 'ask' || give.kind !== 'ask') throw new Error('ask attendu');
    expect(lentWindowText(lend)).toMatchObject({ title: 'Ce projet est chez Marie' });
    expect(lentWindowText(lend).body).toContain('Vous l’avez prêté le 12/11/2026, jusqu’au 14/11/2026.');
    expect(lentWindowText(lend).body).toContain('peut ne plus pouvoir s’appliquer');
    expect(lentWindowText(give).title).toBe('Vous avez donné ce projet à Marie');
    expect(lentWindowText(give).body).toContain('Vous l’avez donné le 12/11/2026.');
    // D-91 : la phrase dit ce que la confirmation vaut, en mots simples, pour le prêt comme pour le don.
    expect(lentWindowText(lend).body).toMatch(/Valable 2 minutes pour ce projet\.$/);
    expect(lentWindowText(give).body).toMatch(/Valable 2 minutes pour ce projet\.$/);
    expect(lentFallbackText(lend)).toBe('Ce projet est chez Marie : confirmez la modification dans l’application. Rien n’a été modifié.');
    for (const t of [lentWindowText(lend), lentWindowText(give)]) expect(`${t.title} ${t.body}`).not.toMatch(/verrou|bloqu|gel|relais|paquet|empreinte|accord/i);
  });
  it('ne compare aucune date de l’autre poste : le verdict ne lit que la ligne de ce poste', () => {
    const v = lentVerdict(base, '2026-11-13');
    expect(JSON.stringify(v)).not.toMatch(/counterpartClock|remote/);
  });
});
