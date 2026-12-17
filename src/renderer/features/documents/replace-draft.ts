/**
 * Corriger le fichier d'un brouillon de modèle (UC-23, B2) : le modèle est recréé à partir du fichier corrigé, ses liens
 * sont repris pour les emplacements conservés, puis l'ancien brouillon est abandonné. Chaque appel est une opération
 * ordinaire, déjà répliquée ; aucune opération de rejeu nouvelle. Ordre : inspection (rien n'est écrit), import d'un modèle
 * neuf, liens, abandon de l'ancien. Un échec avant l'import ne change rien ; après, les deux modèles restent.
 *
 * DATA-N10 (D-395) : avec `atomic` (l'écran passe `withBatch`), l'import du modèle neuf et la reprise de ses liens forment un seul
 * lot (D-314) : un échec ou un arrêt entre les deux ne laisse plus un modèle neuf sans ses liens (rien n'est créé ; un fichier déjà
 * copié par l'import annulé est hors des sauvegardes et mis de côté plus tard, D-395). L'abandon de l'ancien brouillon reste
 * après la validation, hors du lot : il retire un fichier du disque, qu'une annulation du lot ne saurait pas remettre.
 */
import type { Binding, TemplateSlot } from '../../../core/contracts/api/documents';
import { keptBindings } from '../../../core/documents/auto-bindings';
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import { MOTS } from './mots-modeles';
import { atomicWhy, notSavedSentence, type Atomic } from '../../api/atomic';

/** Forme de `call` (`renderer/api/client.ts`), redite ici pour que l'orchestration se rejoue sur l'API réelle sans le pont de la fenêtre. */
type Args<M extends ApiMethod> = undefined extends ApiParams<M> ? [params?: ApiParams<M>] : [params: ApiParams<M>];
export type ApiCall = <M extends ApiMethod>(method: M, ...args: Args<M>) => Promise<ApiResult<M>>;

export interface ReplaceInput {
  template: { id: string; name: string; description: string; methodKey: string | null; typeKey: string | null; scope: 'private' | 'library' };
  draft: { id: string; bindings: Binding[] };
  sourcePath: string;
  /** Contenu actif accepté (case « Je connais l’origine de ce fichier… » cochée). */
  acceptActiveContent: boolean;
}

export type ReplaceOutcome =
  | { ok: true; templateId: string; versionId: string; keptLinks: number }
  | { ok: false; stage: 'inspect' | 'import'; message: string }
  | { ok: false; stage: 'after-import'; message: string; templateId: string };

const messageOf = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export async function replaceDraft(call: ApiCall, input: ReplaceInput, atomic?: Atomic<ApiCall>): Promise<ReplaceOutcome> {
  const { template, draft, sourcePath, acceptActiveContent } = input;
  // 1. Inspection : rien n'est écrit (fichier illisible, problème de syntaxe, contenu actif non accepté arrêtent tout ici).
  let inspected;
  try {
    inspected = await call('documents.inspectFile', { sourcePath });
  } catch (e) {
    return { ok: false, stage: 'inspect', message: messageOf(e) };
  }
  if (inspected.problems.length > 0) return { ok: false, stage: 'inspect', message: `Ce fichier a des problèmes à corriger avant de remplacer le brouillon : ${inspected.problems.join(' ; ')}` };
  if (inspected.activeContent.length > 0 && !acceptActiveContent) {
    return { ok: false, stage: 'inspect', message: `Ce fichier contient du contenu actif (${inspected.activeContent.join(' ; ')}) : confirmez que vous en connaissez l’origine pour continuer.` };
  }
  // 2. Modèle neuf : mêmes nom, description, méthode et type ; métadonnées identifiantes retirées comme à tout import.
  // 3. Liens des emplacements conservés (même nom, même nature). Les deux dans un seul lot quand `atomic` est donné.
  const importParams = {
    sourcePath,
    name: template.name,
    description: template.description,
    ...(template.scope === 'library' ? { library: true } : template.methodKey && template.typeKey ? { methodKey: template.methodKey, typeKey: template.typeKey } : {}),
    ...(acceptActiveContent && inspected.activeContent.length > 0 ? { acceptActiveContent: true } : {}),
  };
  type Step = { stage: 'import' | 'links'; error: unknown; templateId?: string; name?: string | null };
  let failed: Step | null = null;
  const importAndLink = async (c: ApiCall) => {
    let made;
    try {
      made = await c('documents.importTemplate', importParams);
    } catch (e) {
      failed = { stage: 'import', error: e };
      throw e;
    }
    const kept = keptBindings(draft.bindings, made.versions[0]!.slots as TemplateSlot[]);
    try {
      if (kept.length > 0) await c('documents.setBindings', { versionId: made.versions[0]!.id, bindings: kept });
    } catch (e) {
      failed = { stage: 'links', error: e, templateId: made.id, name: made.name };
      throw e;
    }
    return { created: made, links: kept };
  };
  let created;
  let links: Binding[];
  try {
    ({ created, links } = atomic ? await atomic(importAndLink) : await importAndLink(call));
  } catch (e) {
    const step = failed as Step | null;
    if (step?.stage === 'links' && !atomic) {
      return { ok: false, stage: 'after-import', templateId: step.templateId!, message: `Le nouveau modèle « ${step.name ?? template.name} » a été créé, mais ses liens n’ont pas pu être repris (${messageOf(step.error)}) : ${MOTS.deuxModeles}` };
    }
    if (step?.stage === 'links') {
      return { ok: false, stage: 'import', message: `Les liens du nouveau modèle n’ont pas pu être repris (${messageOf(step.error)}) : rien n’a été créé. Le brouillon est resté tel quel, ${MOTS.recreeSansRien}.` };
    }
    // Validation du lot refusée après les deux étapes (délai, espace fermé) : rien n'a été écrit.
    if (!step) return { ok: false, stage: 'import', message: `${notSavedSentence(atomicWhy(e))} Le brouillon est resté tel quel.` };
    return { ok: false, stage: 'import', message: `Le fichier n’a pas pu être importé : ${messageOf(step.error)} Le brouillon est resté tel quel, ${MOTS.recreeSansRien}.` };
  }
  const fresh = created.versions[0]!;
  const bothExist = (what: string) => `Le nouveau modèle « ${created.name ?? template.name} » a été créé, mais ${what} : ${MOTS.deuxModeles}`;
  // 4. Abandon de l'ancien brouillon (supprime le modèle d'origine, qui n'a jamais été publié).
  try {
    await call('documents.discardTemplateDraft', { versionId: draft.id });
  } catch (e) {
    return { ok: false, stage: 'after-import', templateId: created.id, message: bothExist(`l’ancien brouillon n’a pas pu être abandonné (${messageOf(e)})`) };
  }
  return { ok: true, templateId: created.id, versionId: fresh.id, keptLinks: links.length };
}
