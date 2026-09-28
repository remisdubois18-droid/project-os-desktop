/**
 * Module d'interface « providers » — responsable : Chantier M — Fournisseurs (UC-39 outils, UC-40, UC-41).
 * Section d'espace « Fournisseurs » (catalogue et états, connexions, clé dans le coffre du poste, test, activation
 * après accord sur les données envoyées). Onglet de projet « Assistants » seulement si un assistant est activé ou si le
 * projet a déjà des envois (`hasProjectData` du module backend) : la liste des onglets figée par
 * `tests/e2e/tranche1.spec.ts` ne change pas tant qu'aucun assistant n'est activé.
 */
import type { FeatureModule } from '../types';
import { AssistantsTab } from './AssistantsTab';
import { ProvidersPage } from './ProvidersPage';
import './providers.css';

export const providersFeature: FeatureModule = {
  id: 'providers',
  sections: [{ key: 'providers', label: 'Fournisseurs', order: 16, render: () => <ProvidersPage /> }],
  projectTabs: [
    {
      key: 'assistants',
      label: 'Assistants',
      order: 96,
      group: 'projet',
      isAvailable: (ctx) => ctx.moduleData.providers === true,
      render: (ctx) => <AssistantsTab ctx={ctx} />,
    },
  ],
};
