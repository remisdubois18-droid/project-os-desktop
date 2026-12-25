/**
 * Relecture de la version 2, documents-14 : une liste collée depuis Word ou LibreOffice reste une liste, à son niveau ; un tableau de
 * tableur reste un tableau, même numéroté. Avec lui, la cellule d'Excel écrite sur plusieurs lignes (entre guillemets).
 */
import { describe, expect, it } from 'vitest';
import type { NativeBlock } from '../../src/core/contracts/api/documents';
import { NATIVE_DEPTH_MAX } from '../../src/core/contracts/api/documents';
import { blocksOfText } from '../../src/renderer/components/rich-editor/page/ops';

const seen = (raw: string) =>
  blocksOfText(raw).map((b: NativeBlock) => (b.kind === 'text' ? [b.role ?? 'text', b.depth ?? 0, b.text] : b.kind === 'table' ? ['table', b.columns, ...b.rows.map((r) => r.cells)] : [b.kind]));

describe('documents-14 — listes collées', () => {
  it('Word : une puce ou un numéro, une tabulation, le texte ; la liste n’est pas un tableau', () => {
    expect(seen('•\tAccès\r\n•\tRecherche\r\n•\tAide\r\n1.\tCadrer\r\n2.\tConstruire\r\n')).toEqual([
      ['bullet', 0, 'Accès'], ['bullet', 0, 'Recherche'], ['bullet', 0, 'Aide'], ['number', 0, 'Cadrer'], ['number', 0, 'Construire'],
    ]);
    expect(seen('·\tUn\no\tDeux\n§\tTrois\n–\tQuatre\n-\tCinq')).toEqual(['Un', 'Deux', 'Trois', 'Quatre', 'Cinq'].map((t) => ['bullet', 0, t]));
    expect(seen('1)\tCadrer\n2)\tConstruire')).toEqual([['number', 0, 'Cadrer'], ['number', 0, 'Construire']]);
  });

  it('LibreOffice : le retrait se compte depuis la première ligne ; des éléments de même retrait ont le même niveau', () => {
    expect(seen('    • Accès\n    • Recherche\n    • Aide')).toEqual([['bullet', 0, 'Accès'], ['bullet', 0, 'Recherche'], ['bullet', 0, 'Aide']]);
    expect(seen('    • Accès\n        ◦ Badge\n        ◦ Clé\n            ▪ Double\n    • Aide')).toEqual([
      ['bullet', 0, 'Accès'], ['bullet', 1, 'Badge'], ['bullet', 1, 'Clé'], ['bullet', 2, 'Double'], ['bullet', 0, 'Aide'],
    ]);
    expect(seen('    1. Cadrer\n    2. Construire\n        ◦ Essais\n    3. Livrer')).toEqual([['number', 0, 'Cadrer'], ['number', 0, 'Construire'], ['bullet', 1, 'Essais'], ['number', 0, 'Livrer']]);
  });

  it('une première ligne plus en retrait que les autres ne crée pas de niveau ; le plus profond est borné', () => {
    expect(seen('  - a\n- b\n  - c').map((b) => b[1])).toEqual([0, 0, 1]);
    const deep = Array.from({ length: 14 }, (_, i) => `${'  '.repeat(i)}- n${i}`).join('\n');
    expect(Math.max(...seen(deep).map((b) => b[1] as number))).toBe(NATIVE_DEPTH_MAX);
  });

  it('cases « ☐ ☑ ☒ » : de vraies cases, avec une espace, une tabulation ou une puce devant', () => {
    expect(seen('☐ À faire\n☑ Vu\n☒ Fait\n- ☐ Suite')).toEqual([['todo', 0, 'À faire'], ['done', 0, 'Vu'], ['done', 0, 'Fait'], ['todo', 0, 'Suite']]);
    expect(seen('☐\tÀ faire\n☒\tFait')).toEqual([['todo', 0, 'À faire'], ['done', 0, 'Fait']]);
    expect(seen('☐ À faire\n    ☒ Détail')).toEqual([['todo', 0, 'À faire'], ['done', 1, 'Détail']]);
    expect(seen('☐ Seule')).toEqual([['todo', 0, 'Seule']]);
  });

  it('plusieurs cases sur une ligne, ou un tableau de cases : rien n’est effacé', () => {
    expect(seen('☐ Oui ☐ Non')).toEqual([['text', 0, '☐ Oui ☐ Non']]);
    expect(seen('Tâche\tFait\nCadrer\t☒\nLivrer\t☐')).toEqual([['table', ['Tâche', 'Fait'], ['Cadrer', '☒'], ['Livrer', '☐']]]);
  });

  it('un mot « o » ou un tiret long suivis d’une espace restent du texte', () => {
    expect(seen('o Accès\n– Oui, dit-elle.')).toEqual([['text', 0, 'o Accès'], ['text', 0, '– Oui, dit-elle.']]);
  });
});

describe('documents-14 — tableaux collés d’un tableur', () => {
  it('première colonne de nombres : un tableau', () => {
    expect(seen('1\tCadrer\n2\tConstruire')).toEqual([['table', ['1', 'Cadrer'], ['2', 'Construire']]]);
    expect(seen('N°\tÉtape\n1.\tCadrer\n2.\tConstruire')).toEqual([['table', ['N°', 'Étape'], ['1.', 'Cadrer'], ['2.', 'Construire']]]);
  });

  it('plus d’une tabulation après le repère, ou des lignes sans repère au milieu : un tableau', () => {
    expect(seen('1.\tCadrer\t3 j\n2.\tConstruire\t5 j')).toEqual([['table', ['1.', 'Cadrer', '3 j'], ['2.', 'Construire', '5 j']]]);
    expect(seen('-\t3\nB\t4')).toEqual([['table', ['-', '3'], ['B', '4']]]);
    expect(seen('1.\tCadrer\n2.\tConstruire\nTotal\t8 j')).toEqual([['table', ['1.', 'Cadrer'], ['2.', 'Construire'], ['Total', '8 j']]]);
  });

  it('une liste à puces suivie d’un tableau : les deux', () => {
    expect(seen('•\tAccès\n•\tAide\nNom\tÂge\nA\t3')).toEqual([['bullet', 0, 'Accès'], ['bullet', 0, 'Aide'], ['table', ['Nom', 'Âge'], ['A', '3']]]);
  });

  it('cellule d’Excel sur plusieurs lignes : une seule cellule, sans ses guillemets', () => {
    expect(seen('Étape\tNote\r\nCadrer\t"Voir ""Paul""\navant lundi"\r\nLivrer\tRien\r\n')).toEqual([['table', ['Étape', 'Note'], ['Cadrer', 'Voir "Paul"\navant lundi'], ['Livrer', 'Rien']]]);
    expect(seen('"Nom\ncomplet"\tÂge\nA\t3')).toEqual([['table', ['Nom complet', 'Âge'], ['A', '3']]]);
    expect(seen('Cadrer\t"Un\nDeux"')).toEqual([['text', 0, 'Cadrer\tUn\nDeux']]);
  });

  it('des guillemets qui ne sont pas ceux d’une cellule restent écrits', () => {
    expect(seen('"Bonjour\nà tous"')).toEqual([['text', 0, '"Bonjour'], ['text', 0, 'à tous"']]);
    expect(seen('Nom\tMot\nA\t"oui"\nB\t"non')).toEqual([['table', ['Nom', 'Mot'], ['A', '"oui"'], ['B', '"non']]]);
  });

  it('un très long collage se lit vite, guillemets jamais fermés compris', () => {
    const start = performance.now();
    for (const line of ['☐ x', '\t"a', 'x\t""a', '"a', '•\tx', '1.\tx', '  - x']) expect(blocksOfText(`${line}\n`.repeat(40_000)).length).toBeGreaterThan(0);
    expect(performance.now() - start).toBeLessThan(5_000);
  });
});
