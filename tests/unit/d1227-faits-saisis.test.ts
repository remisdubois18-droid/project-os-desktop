/**
 * D-1227 (FO-03) : une copie ne reprend ni motif, ni résultat, ni bilan. Chaque champ des dernières versions des méthodes fournies est rangé dans
 * `tests/fixtures/faits-par-type.json` : `vide` (la copie repart sans) ou `reste`. Un champ nouveau fait échouer cet essai : rangez-le, et s'il dit ce qui est
 * arrivé, ajoutez-le aussi à `BY_HAND` (`src/core/domain/happened-fields.ts`).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { asNew, happenedFields, happenedTypes } from '../../src/core/domain/happened-fields';
import { compareSemver } from '../../src/core/domain/semver';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { item } from '../fixtures/bao14/items';

const latest = [...new Map([...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)].sort((a, b) => compareSemver(a.version, b.version)).map((d) => [d.key, d])).values()] as MethodDefinition[];
const method = (key: string) => latest.find((d) => d.key === key)!;
/** `champ@autre` : vide seulement si le type a aussi cet autre champ. */
const sorted = JSON.parse(readFileSync(join(__dirname, '../fixtures/faits-par-type.json'), 'utf8')) as Record<string, { vide: string[]; reste: string[] }>;

describe('D-1227 — ce qui part vide dans une copie', () => {
  it.each(latest.map((d) => [d.key, d] as const))('%s : chaque champ est rangé, et la règle suit ce rangement', (_key, def) => {
    const events = happenedTypes(def);
    const wrong = def.objectTypes.filter((t) => !events.has(t.key)).flatMap((t) => {
      const facts = happenedFields(def, t.key);
      return t.fields.flatMap((f) => {
        const list = sorted[t.key];
        const cond = list?.vide.find((v) => v.startsWith(`${f.key}@`))?.split('@')[1];
        const empty = list?.vide.includes(f.key) || (cond !== undefined && t.fields.some((x) => x.key === cond));
        const known = empty || cond !== undefined || list?.reste.includes(f.key);
        return !known ? [`${t.key}.${f.key} : à ranger`] : empty !== facts.has(f.key) ? [`${t.key}.${f.key} : ${empty ? 'devrait partir vide' : 'devrait rester'}`] : [];
      });
    });
    expect(wrong).toEqual([]);
  });

  it('une décision copiée est à prendre de nouveau : ni motif, ni conséquences, ni date', () => {
    const taken = item('D1', 'decision', 'prise', { description: 'Choisir', decideur: 'Tia', date_limite: '2026-12-10', date_decision: '2026-12-08', motif: 'Le moins cher', consequences: 'Un mois de plus', options_etudiees: 'A, B' });
    expect(asNew(method('builtin.phases'), taken).fields).toEqual({ description: 'Choisir', decideur: 'Tia', date_limite: '2026-12-10', options_etudiees: 'A, B' });
    // Sans date limite dans la méthode, la date de décision sert aussi à prévoir.
    expect(asNew(method('pret.flux'), item('D2', 'decision', 'prise', { decideur: 'Tia', date_decision: '2026-12-08' })).fields).toEqual({ decideur: 'Tia', date_decision: '2026-12-08' });
  });

  it('une preuve copiée est à fournir de nouveau', () => {
    const proof = item('P1', 'preuve', 'acceptee', { attendue_le: '2026-01-10', valable_du: '2026-01-01', valable_au: '2026-12-31', preavis_jours: 30 });
    expect(asNew(method('pret.travaux'), proof).fields).toEqual({ attendue_le: '2026-01-10', preavis_jours: 30 });
  });

  it('la méthode d’une organisation : même clé ne veut pas dire même chose', () => {
    const field = (key: string, label: string, type: 'date' | 'text' = 'date') => ({ key, label, type });
    const own = (key: string, roles: Record<string, string>, fields: ReturnType<typeof field>[]) => ({ ...method('pret.flux'), key: 'perso', modules: {}, workflows: [], objectTypes: [{ key, label: 'x', labelPlural: 'x', refPrefix: 'X', traits: [], fields, roles }] }) as unknown as MethodDefinition;
    // « Fin » est ici l'échéance de la carte : elle reste.
    const card = own('carte', { due: 'fin' }, [field('fin', 'Fin'), field('echeance', 'Échéance')]);
    expect([...happenedFields(card, 'carte')]).toEqual([]);
    expect(asNew(card, item('C', 'carte', null, { fin: '2027-01-08' })).fields).toEqual({ fin: '2027-01-08' });
    // Seule date du type, sans rôle : rien ne dit qu'elle est passée.
    expect([...happenedFields(own('document', {}, [field('date_remise', 'Date de remise')]), 'document')]).toEqual([]);
    expect([...happenedFields(own('execution', { assignee: 'testeur' }, [field('testeur', 'Testeur', 'text')]), 'execution')]).toEqual([]);
    // Un autre libellé, une autre chose.
    expect([...happenedFields(own('engagement', {}, [field('mesure', 'Mesure', 'text')]), 'engagement')]).toEqual([]);
    expect([...happenedFields(own('engagement', {}, [field('mesure', 'Mesure constatée', 'text')]), 'engagement')]).toEqual(['mesure']);
  });
});
