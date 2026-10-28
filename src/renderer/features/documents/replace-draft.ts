/**
 * Corriger le fichier d'un brouillon de modèle (UC-23, B2) : le modèle est recréé à partir du fichier corrigé, ses liens
 * sont repris pour les emplacements conservés, puis l'ancien brouillon est abandonné. Chaque appel est une opération
 * ordinaire, déjà répliquée ; aucune opération de rejeu nouvelle. Ordre : inspection (rien n'est écrit), import d'un modèle
 * neuf, liens, abandon de l'ancien. Un échec avant l'import ne change rien ; après, les deux modèles restent.
 */
import type { Binding, TemplateSlot } from '../../../core/contracts/api/documents';
import { keptBindings } from '../../../core/documents/auto-bindings';
import type { ApiMethod, ApiParams, ApiResult } from '../../../core/contracts/api';
import { MOTS } from './mots-modeles';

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

export async function replaceDraft(call: ApiCall, input: ReplaceInput): Promise<ReplaceOutcome> {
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
  let created;
  try {
    created = await call('documents.importTemplate', {
      sourcePath,
      name: template.name,
      description: template.description,
      ...(template.scope === 'library' ? { library: true } : template.methodKey && template.typeKey ? { methodKey: template.methodKey, typeKey: template.typeKey } : {}),
      ...(acceptActiveContent && inspected.activeContent.length > 0 ? { acceptActiveContent: true } : {}),
    });
  } catch (e) {
    return { ok: false, stage: 'import', message: `Le fichier n’a pas pu être importé : ${messageOf(e)} Le brouillon est resté tel quel, ${MOTS.recreeSansRien}.` };
  }
  const fresh = created.versions[0]!;
  const bothExist = (what: string) => `Le nouveau modèle « ${created.name ?? template.name} » a été créé, mais ${what} : ${MOTS.deuxModeles}`;
  // 3. Liens des emplacements conservés (même nom, même nature).
  const links = keptBindings(draft.bindings, fresh.slots as TemplateSlot[]);
  try {
    if (links.length > 0) await call('documents.setBindings', { versionId: fresh.id, bindings: links });
  } catch (e) {
    return { ok: false, stage: 'after-import', templateId: created.id, message: bothExist(`ses liens n’ont pas pu être repris (${messageOf(e)})`) };
  }
  // 4. Abandon de l'ancien brouillon (supprime le modèle d'origine, qui n'a jamais été publié).
  try {
    await call('documents.discardTemplateDraft', { versionId: draft.id });
  } catch (e) {
    return { ok: false, stage: 'after-import', templateId: created.id, message: bothExist(`l’ancien brouillon n’a pas pu être abandonné (${messageOf(e)})`) };
  }
  return { ok: true, templateId: created.id, versionId: fresh.id, keptLinks: links.length };
}
