/**
 * Module d'interface « documents » — responsable : Chantier D — Documents (UC-23 à UC-28).
 * Section d'espace « Modèles de documents » et onglet de projet « Documents », disponible si la méthode du projet
 * a un type d'objet de trait `document`, ou si le projet a déjà des documents (écart EC-21 : méthode qui ne les gère
 * plus après une migration).
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { FeatureModule } from '../types';
import { DocumentsCockpitCard } from './DocumentsCockpitCard';
import { DocumentsTab } from './DocumentsTab';
import { TemplatesPage } from './TemplatesPage';
import './documents.css';

export const documentsFeature: FeatureModule = {
  id: 'documents',
  sections: [{ key: 'documents', label: 'Modèles de documents', order: 20, render: () => <TemplatesPage /> }],
  projectTabs: [
    {
      key: 'documents',
      label: 'Documents',
      order: 20,
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'document').length > 0 || ctx.moduleData.documents === true,
      render: (ctx) => <DocumentsTab ctx={ctx} />,
    },
  ],
  cockpitCards: [
    {
      key: 'documents',
      order: 40,
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'document').length > 0 || ctx.moduleData.documents === true,
      render: (ctx) => <DocumentsCockpitCard ctx={ctx} />,
    },
  ],
};
