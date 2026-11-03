/**
 * T12a (UC-37, leçon 1, leçon 7) — textes des règles : chaque phrase de la liste fermée du Journal sans titre, nom ni nombre, essayée sur des
 * noms piégés (« 12 », « Budget 2026 », émoji) ; la phrase « Quand… alors… » cite colonne et étiquette par la seule coupe du noyau.
 */
import { describe, expect, it } from 'vitest';
import { RULE_SUMMARY, SKIP_TEXT, CAP_SENTENCE, ruleSentence, skippedSummary } from '../../src/core/domain/automation-rule-text';
import { SKIP_REASONS, type RuleSpec } from '../../src/core/domain/automation-rules';
import { cutColumnName } from '../../src/core/domain/board';

const C = '00000000-0000-4000-8000-000000000001';
const D = '00000000-0000-4000-8000-000000000002';
const L = '00000000-0000-4000-8000-0000000000a1';

describe('T12a : phrases du Journal (liste fermée)', () => {
  it('aucune phrase ne contient de chiffre, de guillemet ni de nom', () => {
    const all = [...Object.values(RULE_SUMMARY), ...SKIP_REASONS.map((r) => skippedSummary(r)), CAP_SENTENCE];
    for (const s of all) {
      expect(s, s).not.toMatch(/\d/);
      expect(s, s).not.toMatch(/[«»"]/);
      expect(s.length).toBeGreaterThan(5);
    }
  });
  it('chaque raison a sa phrase et le résumé de saut la reprend', () => {
    for (const r of SKIP_REASONS) expect(skippedSummary(r)).toBe(`Une règle automatique n’a pas pu agir : ${SKIP_TEXT[r]}`);
    expect(Object.keys(SKIP_TEXT).sort()).toEqual([...SKIP_REASONS].sort());
  });
  it('pas de jargon : ni « déclencheur », ni « événement », ni « workflow »', () => {
    const all = JSON.stringify([RULE_SUMMARY, SKIP_TEXT, CAP_SENTENCE]);
    expect(all).not.toMatch(/déclencheur|trigger|événement|webhook|workflow/i);
  });
});

describe('T12a : phrase « Quand… alors… »', () => {
  const names = (cols: Record<string, string>, labels: Record<string, string>) => ({ column: (id: string) => cols[id] ?? null, label: (id: string) => labels[id] ?? null });
  const spec: RuleSpec = { when: { kind: 'arrives', column: C }, only: [{ kind: 'label', label: L, has: false }], then: [{ kind: 'label', mode: 'add', label: L }, { kind: 'move', column: D }, { kind: 'comment', text: 'Bonjour' }] };
  it('cite les colonnes et étiquettes, dans l’ordre', () => {
    expect(ruleSentence(spec, names({ [C]: 'À faire', [D]: 'Fait' }, { [L]: 'Urgent' }))).toBe(
      'Quand une carte arrive dans « À faire », seulement si elle n’a pas l’étiquette « Urgent », alors poser l’étiquette « Urgent », la ranger dans « Fait » puis ajouter un commentaire',
    );
  });
  it('noms piégés : « 12 », « Budget 2026 », émoji, nom très long coupé une seule fois', () => {
    for (const n of ['12', 'Budget 2026', '😀 Fait', 'x'.repeat(200)]) {
      const s = ruleSentence(spec, names({ [C]: n, [D]: n }, { [L]: n }));
      expect(s).toContain(`« ${cutColumnName(n)} »`);
      expect(cutColumnName(cutColumnName(n))).toBe(cutColumnName(n));
    }
  });
  it('colonne ou étiquette disparue : la phrase le dit sans inventer de nom', () => {
    const s = ruleSentence(spec, names({}, {}));
    expect(s).toContain('une colonne disparue');
    expect(s).toContain('une étiquette disparue');
  });
  it('le texte d’un commentaire fixe ne paraît jamais dans la phrase', () => {
    expect(ruleSentence({ when: { kind: 'done' }, only: [], then: [{ kind: 'comment', text: 'SECRET-9912' }] }, names({}, {}))).not.toContain('SECRET');
  });
});
