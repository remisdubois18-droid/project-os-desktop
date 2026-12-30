/**
 * C2 (UC-31) — la procédure de l'essai réel et la partie du guide que ce chantier écrit : chaque texte entre « » qu'elles
 * citent se retrouve dans les sources de l'écran (sinon rouge), comme le fait le contrôle du guide. Un texte d'écran cité
 * ne peut donc ni dériver du code ni être inventé.
 */
import { describe, expect, it } from 'vitest';
import guide from '../../docs/guide/09-reunions-enregistrements.md?raw';
import procedure from '../../docs/qualite/ESSAI_REEL_TRANSCRIPTION.md?raw';

/** Sources de l'écran et des messages du produit (lues en texte par Vite : le projet des essais web n'a pas les types de Node). */
const SOURCES = import.meta.glob(
  [
    '../../src/renderer/**/*.{ts,tsx}',
    '../../src/core/recordings/*.ts',
    '../../src/core/journal/action-labels.ts',
    '../../src/core/providers/catalog.ts',
    '../../src/backend/modules/recordings/service*.ts',
    '../../src/backend/modules/providers/service*.ts',
    '../../src/core/surveys/*.ts',
    '../../src/core/team/profiles.ts',
    '../../src/core/ui/spaces.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;

const norm = (t: string) => t.replace(/[’']/g, '’').replace(/\s+/g, ' ');
const corpus = norm(Object.values(SOURCES).join('\n'));

/** Citations entre « » ; un extrait qui se termine par « … » (valeur variable) est cherché jusque-là. */
function quotes(text: string): string[] {
  return [...text.matchAll(/«\s*([^»]+?)\s*»/g)].map((m) => m[1]!).map((q) => norm(q.split('…')[0]!.replace(/\*\*/g, '')).trim());
}

/** Textes en gras du guide : ses libellés d'écran, puis ses propres intertitres et repères, listés ci-dessous. */
const bolds = (text: string): string[] => [...text.replace(/\s+/g, ' ').matchAll(/\*\*([^*]+)\*\*/g)].map((m) => norm(m[1]!.split('…')[0]!).trim());
const REPERES_DU_GUIDE = new Set([
  'Attendez d’avoir assez de réponses.',
  'Ce qui est garanti :',
  'De votre côté',
  'Du côté de la personne :',
  'Les passages manqués.',
  'Pour changer d’avis',
  'D’où part la durée',
  'Pour vérifier le moteur',
  'Proposer une action ou une exigence',
  'Retrouver un enregistrement coupé.',
  'Sans internet',
  'Si une personne demande l’effacement de sa voix',
  'Sondage anonyme',
  'Sondage anonyme.',
  'Sondage nominatif',
  'Sondage nominatif.',
  'Trois précautions :',
  '6 mois après le compte rendu (proposé)',
]);

/** Exemples écrits à titre d'illustration (rapport calculé, valeur de l'essai) et titre du guide cité par lui-même : jamais recopiés d'un écran. */
const ILLUSTRATIONS = new Set(['2 fois plus vite que le son', '1 jour', 'Transcrire depuis l’écran de la réunion']);

const section = (from: string, to: string | null) => {
  const a = guide.indexOf(from);
  expect(a, from).toBeGreaterThanOrEqual(0);
  const b = to ? guide.indexOf(to, a) : guide.length;
  return guide.slice(a, b);
};

describe('C2 — textes cités par la procédure et le guide', () => {
  it('le contrôle voit les sources et les citations (garde contre un essai qui ne vérifierait rien)', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(100);
    expect(quotes(procedure).length).toBeGreaterThan(25);
    expect(corpus).toContain('Moteur de transcription non installé : voici comment faire');
    expect(corpus).not.toContain('un texte de l’écran qui n’existe pas du tout');
  });

  it('procédure : chaque texte entre « » se retrouve dans les sources de l’écran', () => {
    const missing = quotes(procedure).filter((q) => q && !ILLUSTRATIONS.has(q) && !corpus.includes(q));
    expect(missing).toEqual([]);
  });

  it('guide, « Enregistrer une réunion (facultatif) » et « Transcrire depuis l’écran de la réunion » : idem', () => {
    const mine = [section('## Enregistrer une réunion (facultatif)', '## Transcrire depuis l’écran de la réunion'), section('## Transcrire depuis l’écran de la réunion', null)].join('\n');
    expect(quotes(mine).length).toBeGreaterThan(10);
    expect(bolds(mine).length).toBeGreaterThan(150);
    const missing = [...quotes(mine), ...bolds(mine)].filter((q) => q && !ILLUSTRATIONS.has(q) && !REPERES_DU_GUIDE.has(q) && !corpus.includes(q));
    expect([...new Set(missing)]).toEqual([]);
  });

  it('la procédure suit la fiche : huit étapes numérotées, mesure, notes à la main, variante longue, limites', () => {
    const steps = procedure.match(/^[1-8]\. \*\*/gm) ?? [];
    expect(steps).toHaveLength(8);
    for (const part of ['Mesure (facultatif)', 'Copier le résumé', 'cent mots', 'noms propres', 'variante « longue »', 'Ce que cet essai ne prouve pas', 'Une seule voix', 'Un seul poste', 'accord écrit']) {
      expect(procedure, part).toContain(part);
    }
  });
});
