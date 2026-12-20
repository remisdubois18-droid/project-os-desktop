/**
 * MOT-08 (audit du 18/12/2026) — phrases courtes : une phrase affichée tient en 20 mots au plus (règle du lexique,
 * `docs/guide/LEXIQUE.md`, « Façon d'écrire »). L'essai lit les fichiers de phrases de l'écran (`*-messages.ts`,
 * `*-text.ts` sous `src/renderer`), hors commentaires et imports, coupe chaque texte en phrases (après « . », « ! », « ? ») et
 * compte les mots (une valeur insérée `${…}` compte pour un mot).
 *
 * Les phrases plus longues écrites avant la règle sont tolérées fichier par fichier (`PLAFONDS`), le temps de les réécrire :
 * un plafond ne peut que baisser. Un fichier qui dépasse son plafond, ou un fichier neuf avec une phrase de plus de 20 mots,
 * fait échouer l'essai ; un plafond plus haut que le compte réel aussi, pour que la liste suive chaque réécriture.
 * Certaines de ces phrases sont reprises mot pour mot du guide (jours de travail, guide 13) : les réécrire demande de
 * changer le guide et ses essais en même temps.
 */
import { describe, expect, it } from 'vitest';
import { cheminDe } from './chemin-fichier';

const nodeFs = 'node:fs';
const fs = (await import(nodeFs)) as { readFileSync(p: string, e: string): string; readdirSync(p: string, o: { recursive: true }): string[] };
const racine = cheminDe(new URL('../../src/renderer/', import.meta.url));

export const MOTS_MAX = 20;

/** Phrases de plus de 20 mots tolérées, par fichier (chemin sous src/renderer) : à faire baisser, jamais monter. */
const PLAFONDS: Record<string, number> = {
  'components/export-project-messages.ts': 2,
  'features/analyses/analyses-text.ts': 5,
  'features/complements/leveling-messages.ts': 2,
  'features/people/people-messages.ts': 6,
  'features/projects/calendar-move/calendar-move-messages.ts': 1,
  'features/projects/card-notes-text.ts': 1,
  'features/projects/checklist-text.ts': 2,
  'features/projects/gantt/gantt-messages.ts': 10,
  'features/projects/project-copy/project-copy-messages.ts': 2,
  'features/projects/status-repeat/status-repeat-messages.ts': 6,
  'features/projects/views/automation-due-messages.ts': 4,
  'features/projects/views/automation-messages.ts': 1,
  'features/projects/views/automation-repeat-messages.ts': 9,
  'features/projects/views/kanban-archive-messages.ts': 1,
  'features/projects/views/kanban-arrange-messages.ts': 1,
  'features/projects/views/kanban-board-copy-messages.ts': 1,
  'features/projects/views/kanban-card-copy-messages.ts': 2,
  'features/projects/views/kanban-columns-messages.ts': 4,
  'features/projects/views/kanban-filter-messages.ts': 2,
  'features/projects/views/kanban-print-messages.ts': 1,
  'features/projects/views/kanban-rules-messages.ts': 3,
  'features/projects/views/kanban-status-messages.ts': 3,
  'features/projects/views/kanban-template-messages.ts': 2,
  'features/projects/views/timeline-messages.ts': 3,
  'features/projects/views/timeline-print-messages.ts': 1,
  'features/resources/resources-messages.ts': 4,
  'features/sharing/relay-messages.ts': 6,
  'features/sharing/sharing-messages.ts': 2,
  'features/sharing/signature-messages.ts': 7,
  'features/workdays/people-workdays-messages.ts': 1,
  'features/workdays/team-rhythm-messages.ts': 1,
  'features/workdays/workdays-messages.ts': 2,
};

const CHAINE = /'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g;

/** Nombre de mots d'une phrase : suites séparées par des blancs qui contiennent au moins une lettre ou un chiffre. */
export const motsDe = (phrase: string): number => phrase.split(/\s+/).filter((m) => /[\p{L}\p{N}]/u.test(m)).length;

/** Phrases des chaînes d'un fichier source, hors commentaires et imports. */
export function phrasesDe(source: string): string[] {
  const code = source
    .split('\n')
    .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l) && !/^\s*import /.test(l))
    .join('\n');
  const phrases: string[] = [];
  for (const m of code.matchAll(CHAINE)) phrases.push(...(m[1] ?? m[2] ?? '').replace(/\$\{[^}]*\}/g, 'X').split(/(?<=[.!?])\s+/));
  return phrases;
}

const fichiers = fs
  .readdirSync(racine, { recursive: true })
  .map((f) => f.replace(/\\/g, '/'))
  .filter((f) => /-(messages|text)\.ts$/.test(f))
  .sort();

const longues = (f: string): string[] => phrasesDe(fs.readFileSync(`${racine}${f}`, 'utf8')).filter((p) => motsDe(p) > MOTS_MAX);

describe('MOT-08 : phrases de 20 mots au plus dans les fichiers de phrases de l’écran', () => {
  it('le compte de mots et le découpage en phrases', () => {
    expect(motsDe('Rangez ici les fichiers du projet.')).toBe(6);
    expect(motsDe('Total « Montant prévu » sur 3 lignes')).toBe(6);
    expect(phrasesDe("export const A = 'Une phrase. Une autre !';\n// 'commentaire ignoré'")).toEqual(['Une phrase.', 'Une autre !']);
  });

  it('des fichiers sont bien lus', () => {
    expect(fichiers.length).toBeGreaterThan(40);
  });

  it.each(fichiers)('%s : pas plus de phrases longues que son plafond', (f) => {
    const trop = longues(f);
    expect(trop.length, `Phrases de plus de ${MOTS_MAX} mots :\n${trop.join('\n')}`).toBeLessThanOrEqual(PLAFONDS[f] ?? 0);
  });

  it('chaque plafond est le compte réel (il baisse avec chaque réécriture) et vise un fichier existant', () => {
    for (const [f, n] of Object.entries(PLAFONDS)) {
      expect(fichiers, f).toContain(f);
      expect(longues(f).length, `${f} : abaissez son plafond`).toBe(n);
    }
  });
});
