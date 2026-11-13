/**
 * AUD-6 : les textes de l’écran « Documents » ne portent plus de pluriel entre parenthèses (« écart(s) », « valeur(s) »),
 * règle R10 de l’interface (`src/renderer/components/text.ts`, `plural`). Essai **de texte sur les sources** des écrans
 * du domaine (ils appellent l’API du poste et ne se rendent pas seuls) ; les commentaires sont écartés.
 */
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob('../../src/renderer/features/documents/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

describe('pluriel des textes de l’écran Documents (AUD-6)', () => {
  it('les sources sont bien lues', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
  });

  it('aucun texte ne contient « mot(s) »', () => {
    const fautes: string[] = [];
    for (const [file, text] of Object.entries(sources)) {
      text.split('\n').forEach((line, i) => {
        if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
        if (/[A-Za-zÀ-ÿ]\(s\)/.test(line.replace(/\b(scalarSelect|listEditor)\(s\)/g, ''))) fautes.push(`${file.split('/').pop()}:${i + 1}: ${line.trim()}`);
      });
    }
    expect(fautes).toEqual([]);
  });
});
