/**
 * Enchaînement « Créer ce livrable » (mandat D-288, tranche Doc-B2 ; L2.3-a, L2.3-l) : appels existants seulement, `call`
 * injecté (essai sans application), comme le modèle d'exemple (`example-model-steps.ts`).
 *
 * 1. Copie du livrable déjà prête pour la méthode du projet (publiée, même méthode, type Document du projet) : réutilisée telle
 *    quelle, rien n'est écrit.
 * 2. Sinon, copie déjà associée à cette méthode et non publiée : reprise là où elle s'est arrêtée ; sinon nouvelle copie
 *    (`documents.addFromLibrary`) associée au type Document (`documents.associateTemplate`). Une copie sans méthode ou d'une
 *    autre méthode n'est jamais modifiée : elle appartient à un autre usage.
 * 3. Correspondances proposées par la liaison par le nom (`proposeDeliverableBindings`) ; celles que la personne a déjà
 *    enregistrées ne sont jamais remplacées. La proposition est enregistrée (`documents.setBindings`) même incomplète : rien
 *    n'est perdu ; s'il reste des emplacements sans donnée, l'enchaînement s'arrête et les nomme (aucune publication, aucun
 *    document, aucune valeur inventée).
 * 4. Tout est relié : publication (`documents.publishTemplateVersion`, qui revalide) ; l'écran ouvre ensuite la génération.
 */
import type { Binding, TemplateDetail, TemplateSummary } from '../../../core/contracts/api/documents';
import type { MethodDefinition } from '../../../core/contracts/method';
import { proposeDeliverableBindings } from '../../../core/documents/library-deliverables';
import { findType } from '../../../core/domain/method-model';
import type { StepCall } from './example-model-steps';

export interface DeliverableEnv {
  libraryKey: string;
  def: MethodDefinition;
  /** Type Document du projet auquel le livrable est destiné. */
  docTypeKey: string;
  /**
   * Droits des écritures de modèles lus **sans trace** avant tout appel (`exampleModelRights`) : phrase du refus, ou `null`.
   * Une copie déjà prête n'en a pas besoin ; sinon l'enchaînement s'arrête avant toute écriture (en équipe, un appel refusé
   * s'inscrirait au Journal).
   */
  writeRefusal?: string | null;
}

export type DeliverableOutcome =
  | { ok: true; templateId: string; reused: boolean }
  | { ok: false; templateId: string | null; message: string; remaining: string[] };

/** Copie de ce livrable (référence « clé vN »), non archivée. */
const isCopyOf = (t: TemplateSummary, key: string) => t.origin === 'library' && (t.originRef === key || (t.originRef ?? '').startsWith(`${key} v`)) && !t.archived;

/** « a, b et c ». */
const joinFr = (words: readonly string[]): string => (words.length < 2 ? (words[0] ?? '') : `${words.slice(0, -1).join(', ')} et ${words.at(-1)}`);

/** Phrase de l'arrêt quand des emplacements restent sans donnée : ce qui est fait, ce qui manque, où le fournir. */
export function remainingMessage(name: string, remaining: readonly string[]): string {
  return (
    `« ${name} » est ajouté à vos modèles pour la méthode du projet, mais ${remaining.length > 1 ? 'ces champs à remplir n’ont' : 'ce champ à remplir n’a'} pas de donnée de même nom dans la méthode : ${joinFr(remaining)}. ` +
    'Rien n’a été généré et aucune valeur n’a été inventée. Reliez-les dans « Modèles de documents » (ou ajoutez au type Document des champs de même nom dans « Méthodes », sur une copie de la méthode), puis relancez « Créer ce livrable ».'
  );
}

function messageOf(e: unknown): string {
  const base = e instanceof Error ? e.message : String(e);
  const issues = (e as { issues?: { message: string }[] } | null)?.issues;
  return issues?.length ? `${base} ${issues.map((i) => i.message).join(' ')}` : base;
}

export async function createDeliverable(call: StepCall, env: DeliverableEnv): Promise<DeliverableOutcome> {
  let templateId: string | null = null;
  try {
    const docType = findType(env.def, env.docTypeKey);
    if (!docType) throw new Error('Le type Document du projet est introuvable dans sa méthode.');
    const copies = (await call<TemplateSummary[]>('documents.listTemplates', {})).filter((t) => isCopyOf(t, env.libraryKey) && t.methodKey === env.def.key && t.typeKey === env.docTypeKey);
    const ready = copies.find((t) => t.publishedVersion !== null);
    if (ready) return { ok: true, templateId: ready.id, reused: true };
    if (env.writeRefusal) return { ok: false, templateId: null, message: env.writeRefusal, remaining: [] };
    let detail = copies[0] ? await call<TemplateDetail>('documents.getTemplate', { templateId: copies[0].id }) : await call<TemplateDetail>('documents.addFromLibrary', { libraryKey: env.libraryKey });
    templateId = detail.id;
    if (detail.methodKey !== env.def.key || detail.typeKey !== env.docTypeKey) {
      detail = await call<TemplateDetail>('documents.associateTemplate', { templateId: detail.id, methodKey: env.def.key, typeKey: env.docTypeKey });
    }
    const draft = detail.versions.find((v) => v.status === 'draft');
    if (!draft) throw new Error('Ce modèle n’a pas de version à publier.');
    const proposal = proposeDeliverableBindings(env.libraryKey, draft.slots, draft.bindings, env.def, docType);
    if (proposal.bindings.length !== draft.bindings.length) await call('documents.setBindings', { versionId: draft.id, bindings: proposal.bindings as Binding[] });
    if (proposal.remaining.length > 0) return { ok: false, templateId, message: remainingMessage(detail.name, proposal.remaining), remaining: proposal.remaining };
    await call('documents.publishTemplateVersion', { versionId: draft.id });
    return { ok: true, templateId, reused: false };
  } catch (e) {
    return { ok: false, templateId, message: messageOf(e), remaining: [] };
  }
}
