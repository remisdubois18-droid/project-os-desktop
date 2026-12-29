/**
 * Contrat `assistantPropose.*` (D-719 à D-721, D-1014 à D-1016 ; UC-41) : la personne décrit son besoin, l'IA propose un plan de projet, un schéma, une
 * méthode, un automatisme, un formulaire ou les encarts d'un rapport.
 *
 * - `preview` : rien n'est envoyé ni écrit ; rend le texte exact qui partirait et une empreinte.
 * - `propose` : envoie sur confirmation de cet aperçu, une seule fois, et rend la proposition lue. **Rien n'est écrit** : l'écran la montre, et la
 *   personne la crée par les gestes ordinaires (créer un projet, un modèle, un schéma, un brouillon de méthode, enregistrer un automatisme, un formulaire ou un rapport).
 * - `cancel` : arrête la demande en cours sur une connexion.
 * - `runs` : envois faits depuis ce poste, sans aucun contenu.
 */
import { z } from 'zod';
import type { FormDefinition } from '../../forms';
import type { DiagramModel } from '../../diagrams';
import type { ProjectTemplateContent } from '../../project-templates';
import { PROPOSE_NEED_MAX } from '../../providers/propose/common';
import type { WizardAnswers } from '../../studio/wizard-model';
import type { FillPreview } from './assistantFill';
import type { FlowSpec } from './flows';
import { idSchema, type ModuleApi } from './common';
import type { ReportWidget } from '../report-widget';

const need = z.string().trim().min(1).max(PROPOSE_NEED_MAX);
/** `projectId` : projet dont les noms connus sont masqués en plus ; rien d'autre de ce projet n'est lu, et rien n'en part. */
const project = { projectId: idSchema.optional() };
const variants = {
  plan: { kind: z.literal('plan'), configId: idSchema, need, methodKey: z.string().min(1).max(120), methodVersion: z.string().min(1).max(32) },
  diagram: { kind: z.literal('diagram'), configId: idSchema, need, diagram: z.enum(['mindmap', 'procedure', 'orgchart']), ...project },
  method: { kind: z.literal('method'), configId: idSchema, need },
  flow: { kind: z.literal('flow'), configId: idSchema, need, projectId: idSchema },
  /** `projectId` nul : le formulaire des demandes. */
  form: { kind: z.literal('form'), configId: idSchema, need, projectId: idSchema.nullable() },
  report: { kind: z.literal('report'), configId: idSchema, need },
} as const;
const fingerprint = z.string().min(1).max(128);

export const assistantProposeParams = {
  'assistantPropose.preview': z.discriminatedUnion('kind', [z.strictObject(variants.plan), z.strictObject(variants.diagram), z.strictObject(variants.method), z.strictObject(variants.flow), z.strictObject(variants.form), z.strictObject(variants.report)]),
  'assistantPropose.propose': z.discriminatedUnion('kind', [
    z.strictObject({ ...variants.plan, fingerprint }),
    z.strictObject({ ...variants.diagram, fingerprint }),
    z.strictObject({ ...variants.method, fingerprint }),
    z.strictObject({ ...variants.flow, fingerprint }),
    z.strictObject({ ...variants.form, fingerprint }),
    z.strictObject({ ...variants.report, fingerprint }),
  ]),
  'assistantPropose.cancel': z.strictObject({ configId: idSchema }),
  'assistantPropose.runs': z.strictObject({}).optional(),
};

export type ProposeInput = z.infer<(typeof assistantProposeParams)['assistantPropose.preview']>;

export interface ProposePreview {
  config: FillPreview['config'];
  request: FillPreview['request'];
  notices: string[];
  size: number;
  fingerprint: string;
}

export type Proposed =
  | { kind: 'plan'; title: string; content: ProjectTemplateContent; warnings: string[] }
  /** Sans place : l'écran range les éléments. */
  | { kind: 'diagram'; title: string; content: DiagramModel; warnings: string[] }
  | { kind: 'method'; answers: WizardAnswers; warnings: string[] }
  /** `isReady` faux : il reste un choix à faire dans la fenêtre avant d'enregistrer. */
  | { kind: 'flow'; name: string; spec: FlowSpec; isReady: boolean; warnings: string[] }
  | { kind: 'form'; definition: FormDefinition; warnings: string[] }
  | { kind: 'report'; title: string; widgets: ReportWidget[]; warnings: string[] };

export interface ProposeResult {
  proposed: Proposed | null;
  /** Texte fixe de l'échec ; `null` si une proposition est rendue. */
  error: string | null;
}

/** Envoi fait depuis ce poste : jamais de contenu. */
export interface ProposeRun {
  id: string;
  kind: Proposed['kind'];
  configLabel: string;
  model: string;
  destination: string;
  at: string;
  byName: string;
  sentChars: number;
  outcome: 'proposed' | 'unreadable' | 'failed';
  errorKind: string | null;
}

interface AssistantProposeResults {
  'assistantPropose.preview': ProposePreview;
  'assistantPropose.propose': ProposeResult;
  'assistantPropose.cancel': { cancelled: boolean };
  'assistantPropose.runs': ProposeRun[];
}

export type AssistantProposeApi = ModuleApi<typeof assistantProposeParams, AssistantProposeResults>;
