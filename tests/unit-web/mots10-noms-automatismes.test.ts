/** mots-10 : « Automatismes » est le nom de la rubrique, et de rien d'autre ; une seule phrase pour la pause ; une règle s'archive. */
import { describe, expect, it } from 'vitest';
import { RULE_SUMMARY } from '../../src/core/domain/automation-rule-text';
import { AUTOMATIONS_ENTRY, AUTOMATIONS_TITLE, PROJECT_PAUSE, PROJECT_RESUME } from '../../src/renderer/features/projects/views/automation-messages';
import { PAUSE_OFF, PAUSE_ON, RULE_SET_ASIDE, RULE_STATE, RULES_ASIDE_TITLE, RULES_ENTRY, RULES_TITLE } from '../../src/renderer/features/projects/views/kanban-rules-messages';

const SOURCES = import.meta.glob('../../src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
/** Texte d'un fichier sans ses commentaires : ce qui peut se lire à l'écran. */
const code = (f: string) => SOURCES[`../../src/${f}`]!.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '');

describe('mots-10 — les noms autour des automatismes', () => {
  it('le menu du tableau et ses deux fenêtres disent ce qu’elles contiennent', () => {
    expect([AUTOMATIONS_ENTRY, AUTOMATIONS_TITLE]).toEqual(['Boutons et cartes qui se répètent…', 'Boutons et cartes qui se répètent']);
    expect([RULES_ENTRY, RULES_TITLE]).toEqual(['Règles des cartes sans statut…', 'Règles des cartes sans statut']);
  });

  it('la pause : la même phrase dans les deux fenêtres et dans la rubrique', () => {
    expect([PROJECT_PAUSE, PROJECT_RESUME]).toEqual(['Mettre les automatismes en pause', 'Reprendre les automatismes']);
    expect([PAUSE_ON, PAUSE_OFF]).toEqual([PROJECT_PAUSE, PROJECT_RESUME]);
    expect(code('renderer/features/flows/FlowsTab.tsx')).toContain('state.paused ? PROJECT_RESUME : PROJECT_PAUSE');
  });

  it('une règle s’archive, à l’écran comme au Journal', () => {
    expect([RULE_SET_ASIDE, RULE_STATE.aside, RULES_ASIDE_TITLE, RULE_SUMMARY.archived]).toEqual(['Archiver', 'Archivée', 'Règles archivées', 'Règle automatique archivée']);
  });

  it('aucun ancien nom ne reste dans le code', () => {
    const old = /automatisations?\b(?!`)|Règles automatiques…|Tout mettre en pause|[Rr]ègles?( automatique)? mises? de côté/i;
    // `description` d'une migration livrée : figée. `words` d'une fiche de l'Aide : ce que la personne peut taper, jamais affiché.
    const files = Object.keys(SOURCES).map((f) => f.replace('../../src/', '')).filter((f) => !f.endsWith('migrations.ts'));
    expect(files.length).toBeGreaterThan(500);
    expect(files.filter((f) => old.test(code(f).replace(/^ *words: '.*',$/gm, '')))).toEqual([]);
  });
});
