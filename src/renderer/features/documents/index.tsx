/**
 * Module d'interface « documents » — responsable : Chantier D — Documents (UC-23 à UC-28).
 * Sections d'espace « Modèles de documents » et « Types de fichiers lus » (lot FMT-0), et onglet de projet « Documents », disponible si la méthode du projet
 * a un type d'objet de trait `document`, ou si le projet a déjà des documents (écart EC-21 : méthode qui ne les gère
 * plus après une migration).
 * Fournisseur de la fenêtre de génération (`documentGenerator`, D-274, demande 5 de BAO-14) : la page projet la rend quand un
 * onglet appelle `ProjectContext.generateDocument` (bouton « Procès-verbal » de l'onglet « Recette ») ; la fenêtre garde ses
 * contrôles et le serveur les siens (`documents.generate`).
 */
import { typesWithTrait } from '../../../core/domain/method-model';
import type { FeatureModule } from '../types';
import { CitedIn } from './CitedIn';
import { DocumentsCockpitCard } from './DocumentsCockpitCard';
// Écran chargé à la demande (US-018, D-327) : déclaré à la place de son import, pour garder l'ordre des feuilles de style.
const DocumentsTab = lazyScreen(() => import('./DocumentsTab'), 'DocumentsTab');
import { ExportViewAction } from './ExportViewAction';
import { FolderSettings } from './FolderSettings';
const FormatsPage = lazyScreen(() => import('./FormatsPage'), 'FormatsPage');
import { GenerateDialog } from './GenerateDialog';
const TemplatesPage = lazyScreen(() => import('./TemplatesPage'), 'TemplatesPage');
const PageTemplateEditor = lazyScreen(() => import('./page-template/PageTemplateEditor'), 'PageTemplateEditor');
const CharterPage = lazyScreen(() => import('./charter/CharterPage'), 'CharterPage');
import './documents.css';
import { lazyScreen } from '../../components/lazy-screen';
import { call, withBatch, type Atomic } from '../../api/client';
import { createDeliverable } from './create-deliverable-steps';
import type { StepCall } from './example-model-steps';

const stepCall: StepCall = (method, params) => (call as unknown as (m: string, p: unknown) => Promise<never>)(method, params);

export const documentsFeature: FeatureModule = {
  id: 'documents',
  sections: [
    { key: 'documents', label: 'Modèles de documents', order: 20, render: () => <TemplatesPage /> },
    // D-690 : dans le Studio, après les modèles.
    { key: 'charter', label: 'Charte', order: 20.8, render: () => <CharterPage /> },
    // Lot FMT-0 : matrice des formats en lecture seule (mêmes données que docs/formats/MATRICE.md).
    { key: 'documents-formats', label: 'Types de fichiers lus', order: 21, render: () => <FormatsPage /> },
    // P4B : « Dossier des documents » de ce poste (documents rangés dans un dossier partagé de l'entreprise).
    { key: 'documents-folder', label: 'Dossier des documents', order: 22, render: () => <FolderSettings /> },
  ],
  projectTabs: [
    {
      key: 'documents',
      label: 'Documents',
      order: 20,
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'document').length > 0 || ctx.moduleData.documents === true,
      // S2 (audit de simplicité) : la page porte son propre bouton de création ; pas de second bouton bleu dans l'en-tête du projet.
      render: (ctx) => <DocumentsTab ctx={ctx} />,
    },
  ],
  // Mission 3 de L (point 4) : « Exporter » dans la barre des vues de la méthode (point d'extension P3-4).
  viewActions: [{ key: 'documents.exportView', order: 50, render: (ctx) => <ExportViewAction ctx={ctx} /> }],
  cockpitCards: [
    {
      key: 'documents',
      order: 40,
      isAvailable: (ctx) => typesWithTrait(ctx.method.definition, 'document').length > 0 || ctx.moduleData.documents === true,
      render: (ctx) => <DocumentsCockpitCard ctx={ctx} />,
    },
  ],
  // D-1081 : les pages qui citent la fiche ouverte.
  itemFieldMarks: [{ key: 'documents-cited', order: 40, render: ({ projectId, item, sheet }) => (item.deletedAt ? null : <CitedIn key={item.id} projectId={projectId} itemId={item.id} onOpen={sheet?.openItem} />) }],
  pageTemplateEditor: (props) => <PageTemplateEditor {...props} />,
  documentGenerator: {
    render: (ctx, request, close) => (
      <GenerateDialog ctx={ctx} templateId={request.templateId ?? null} restrictLists={request.restrictLists} restrictNotes={request.restrictNotes} onClose={close} onDone={() => close()} />
    ),
    // D-386 (FUN-N18) : modèle fourni (procès-verbal de recette) préparé à la demande, par le geste de « Créer un livrable… ».
    prepareTemplate: (def, libraryKey, docTypeKey) => createDeliverable(stepCall, { libraryKey, def, docTypeKey, atomic: withBatch as unknown as Atomic<StepCall> }),
  },
};
