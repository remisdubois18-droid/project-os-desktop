/** automatismes-12 : Ctrl + N trouve le bouton de création de chaque écran qui en a un ; Ctrl + S enregistre un automatisme. */
import { describe, expect, it } from 'vitest';

const SOURCES = import.meta.glob('../../src/renderer/features/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

/** Balise ouvrante du ou des boutons qui portent ce texte. */
function buttons(file: string, label: string): string[] {
  const s = SOURCES[`../../src/renderer/features/${file}`]!;
  return s.split('<Button').slice(1).filter((x) => x.slice(0, x.indexOf('</Button>')).includes(label)).map((x) => x.slice(0, x.indexOf(label)));
}

describe('automatismes-12 — créer et enregistrer au clavier', () => {
  it.each([
    ['finance/BudgetTab.tsx', '+ {t.label}', 2],
    ['meetings/MeetingsTab.tsx', 'Planifier une réunion', 1],
    ['decisions/DecisionsTab.tsx', '+ {t.label}', 1],
    ['surveys/SurveysTab.tsx', 'Nouveau sondage', 1],
    ['flows/FlowsTab.tsx', 'Nouvel automatisme', 1],
    ['communications/CommunicationPlan.tsx', '+ {type.label}', 1],
    ['communications/CommunicationsTab.tsx', 'Nouvelle communication', 1],
    ['connectors/ConnectorsPage.tsx', 'Nouvelle connexion', 1],
    ['diagrams/DiagramsTab.tsx', 'Nouveau schéma', 1],
    ['my-work/MyWorkPage.tsx', 'Créer mon premier projet', 1],
    ['portfolio/programs/ProgramsPanel.tsx', 'Nouveau programme', 2],
    ['portfolio/reports/ReportsPage.tsx', 'Nouveau rapport', 1],
    ['portfolio/requests/RequestsPage.tsx', 'Nouvelle demande', 1],
    ['projects/BaselinesTab.tsx', 'Créer une référence…', 1],
    ['reports/ReportsTab.tsx', '+ Point d’avancement', 1],
    ['stakeholders/StakeholdersTab.tsx', '+ {type.label}', 1],
    ['studio/ElementPacksPage.tsx', 'Créer un ensemble…', 1],
    ['team/ProfilesPart.tsx', 'Nouveau profil…', 1],
  ])('%s : « %s »', (file, label, count) => {
    const found = buttons(file, label);
    expect(found).toHaveLength(count);
    for (const b of found) expect(b).toMatch(/data-shortcut=("new"|\{[^}]*'new'[^}]*\})/);
  });

  it('documents : Ctrl + N ouvre la liste du bouton « Ajouter »', () => {
    expect(SOURCES['../../src/renderer/features/documents/DocumentsTab.tsx']).toMatch(/<MenuButton[^>]*shortcut="new" label="Ajouter"/);
  });

  it('achats : le premier type à créer, jamais les autres', () => {
    expect(buttons('procurement/ProcurementTab.tsx', '+ {t.label}').map((b) => b.includes("data-shortcut={i === 0 ? 'new' : undefined}"))).toEqual([false, false, true, false]);
  });

  it('fenêtre d’un automatisme : un seul « Enregistrer », servi par Ctrl + S', () => {
    const found = buttons('flows/FlowEditor.tsx', 'Enregistrer');
    expect(found).toHaveLength(1);
    expect(found[0]).toContain('data-shortcut="save"');
  });
});
