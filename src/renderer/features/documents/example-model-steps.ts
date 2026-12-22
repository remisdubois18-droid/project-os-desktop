/**
 * Enchaînement « Ajouter le modèle d'exemple » (A2-METHODES-DOCUMENT) : cinq appels existants, `call` injecté (essai sans
 * application). Chaque appel reprend là où le précédent s'est arrêté (ajouté mais non associé, associé mais non relié,
 * relié mais non publié) : jamais deux modèles d'exemple.
 */
import type { Binding, TemplateDetail, TemplateSummary } from '../../../core/contracts/api/documents';
import { EXAMPLE_LIBRARY_KEY, EXAMPLE_MODEL_NAME } from '../../../core/documents/example-model';

/** Appel d'une méthode de l'API (forme de `call` de l'interface, resserrée pour l'essai). */
export type StepCall = <T = unknown>(method: string, params: unknown) => Promise<T>;

export interface ExampleEnv {
  methodKey: string;
  /** Type de document du projet auquel le modèle est destiné. */
  docTypeKey: string;
  bindings: Binding[];
}

export type ExampleOutcome = { ok: true; templateId: string } | { ok: false; templateId: string | null; message: string; done: string };

const DONE = {
  none: 'Rien n’a été ajouté.',
  added: 'Le modèle est ajouté, pas encore associé à la méthode.',
  associated: 'Le modèle est ajouté et associé à la méthode, pas encore relié aux données.',
  bound: 'Le modèle est ajouté, associé et relié aux données, pas encore publié.',
} as const;

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Modèle d'exemple déjà ajouté pour cette méthode : copie du modèle de la bibliothèque (référence « clé vN »), non archivée, à notre nom. */
function existing(all: TemplateSummary[], methodKey: string): TemplateSummary | undefined {
  const ours = all.filter((t) => t.origin === 'library' && (t.originRef === EXAMPLE_LIBRARY_KEY || t.originRef?.startsWith(`${EXAMPLE_LIBRARY_KEY} v`)) && t.name === EXAMPLE_MODEL_NAME && !t.archived && (t.methodKey === null || t.methodKey === methodKey));
  return ours.find((t) => t.methodKey === methodKey) ?? ours[0];
}

export async function addExampleModel(call: StepCall, env: ExampleEnv): Promise<ExampleOutcome> {
  let templateId: string | null = null;
  let done: string = DONE.none;
  try {
    const found = existing(await call<TemplateSummary[]>('documents.listTemplates', {}), env.methodKey);
    let detail = found ? await call<TemplateDetail>('documents.getTemplate', { templateId: found.id }) : await call<TemplateDetail>('documents.addFromLibrary', { libraryKey: EXAMPLE_LIBRARY_KEY, name: EXAMPLE_MODEL_NAME });
    templateId = detail.id;
    done = DONE.added;
    if (detail.methodKey !== env.methodKey || detail.typeKey !== env.docTypeKey) {
      detail = await call<TemplateDetail>('documents.associateTemplate', { templateId: detail.id, methodKey: env.methodKey, typeKey: env.docTypeKey });
    }
    done = DONE.associated;
    if (detail.publishedVersion === null) {
      const draft = detail.versions.find((v) => v.status === 'draft');
      if (!draft) throw new Error('Le modèle d’exemple n’a pas de version à publier.');
      if (draft.bindings.length === 0) await call('documents.setBindings', { versionId: draft.id, bindings: env.bindings });
      done = DONE.bound;
      await call('documents.publishTemplateVersion', { versionId: draft.id });
    }
    return { ok: true, templateId: detail.id };
  } catch (e) {
    return { ok: false, templateId, message: messageOf(e), done };
  }
}
