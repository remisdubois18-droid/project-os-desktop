/**
 * Module d'interface « providers » — responsable : Chantier M — Fournisseurs (UC-39 outils, UC-40, UC-41).
 * Section d'espace « Services d’IA » (catalogue et états, connexions, clé dans le coffre du poste, test, activation
 * après accord sur les données envoyées). Onglet de projet « Assistants » seulement si un assistant est activé ou si le
 * projet a déjà des envois (`hasProjectData` du module backend) : la liste des onglets figée par
 * `tests/e2e/tranche1.spec.ts` ne change pas tant qu'aucun assistant n'est activé. Panneau des propositions d'IA de la
 * réunion dans l'écran de la réunion (`meetingPanels`). La fenêtre « à côté » (D-1393) n'a ni assistant ni réglage de l'IA : tout s'y écrit ou s'envoie.
 */
import type { FeatureModule } from '../types';
import { besideBridge } from '../../api/beside';
import { AssistantFillPanel, FieldFillMark } from './AssistantFillPanel';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const AssistantsTab = lazyScreen(() => import('./AssistantsTab'), 'AssistantsTab');
import { FormulaByAssistant } from './FormulaByAssistant';
import { ProjectAiRulesCard } from './ProjectAiRulesCard';
const MeetingProposalsPanel = lazyScreen(() => import('./MeetingProposalsPanel'), 'MeetingProposalsPanel');
const ProvidersPage = lazyScreen(() => import('./ProvidersPage'), 'ProvidersPage');
const AssistantPage = lazyScreen(() => import('./AssistantPage'), 'AssistantPage');
const ReadingPage = lazyScreen(() => import('./ReadingPage'), 'ReadingPage');
import './providers.css';
import './sent-text.css';
import './assistant.css';
import './project-ai-rules.css';
import { lazyScreen } from '../../components/lazy-screen';

export const providersFeature: FeatureModule = {
  id: 'providers',
  sections: [
    // Chantier ASSISTANT-IA-CLAUDE : brancher Claude et interroger un projet, en une page.
    { key: 'assistant-ia', label: 'Assistant IA', order: 3, render: () => <AssistantPage /> },
    { key: 'providers', label: 'Services d’IA', order: 16, render: () => <ProvidersPage /> },
    // D-740 : l'application Claude ou ChatGPT de ce poste lit les projets choisis.
    { key: 'lecture-ia', label: 'Lecture par une IA', order: 16.5, render: () => <ReadingPage /> },
  ],
  projectTabs: [
    {
      key: 'assistants',
      label: 'Assistant IA',
      order: 96,
      group: 'projet',
      isAvailable: (ctx) => ctx.moduleData.providers === true && !besideBridge(),
      render: (ctx) => <AssistantsTab ctx={ctx} />,
    },
  ],
  // Propositions d'IA de la réunion, dans l'écran de la réunion (P3-3 ; révision de D3-6 c).
  // Chantier IA-ANON (étape 5) : formule proposée par l'assistant, dans l'onglet « Types d'objets » du brouillon du Studio.
  studioInserts: [{ key: 'providers-formula', target: 'types', order: 30, render: (ctx) => <FormulaByAssistant {...ctx} /> }],
  // Chantier IA-ANON (étape 3) : remplir un champ avec l'assistant et annuler, dans la fiche d'un élément.
  itemFieldMarks: [{ key: 'providers-fill', order: 10, render: (ctx) => (besideBridge() ? null : <AssistantFillPanel ctx={ctx} />), renderField: (ctx) => <FieldFillMark ctx={ctx} /> }],
  // D-1010 à D-1012 : ce qu'une IA en ligne peut recevoir de ce projet, dans sa fiche.
  projectSheetPanels: [{ key: 'provider-project-rules', order: 20, render: (ctx) => (besideBridge() ? null : <ProjectAiRulesCard projectId={ctx.project.project.id} />) }],
  meetingPanels: [{ key: 'providers-proposals', order: 20, render: (ctx) => <MeetingProposalsPanel ctx={ctx} /> }],
};
