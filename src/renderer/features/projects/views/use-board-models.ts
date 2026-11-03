/**
 * Modèles de tableau du poste et du compte (T9b, UC-04, UC-05) : liste (actifs et archivés), garder, archiver, restaurer. Le droit est lu **sans trace**
 * (`decisionFor`), l'appel qui suit est épinglé au compte de la décision (`callFor`, D-121). Aucun modèle ne se supprime : il s'archive. Un modèle ne
 * porte aucun identifiant (voir `core/domain/board-model.ts`) ; il est un repère du poste, que rien du projet ne lit (D-66).
 */
import type { BoardModelRecord } from '../../../../core/contracts/api/boardmodels';
import type { ObjectTypeDef } from '../../../../core/contracts/method';
import { boardContentFromSource } from '../../../../core/domain/board-copy';
import { modelContentProblem, modelNameProblem } from '../../../../core/domain/board-model';
import { call, callFor } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { decisionFor } from '../../../components/permissions';
import { readBoardSource } from './board-copy-run';
import { MODEL_NAME_REQUIRED, MODEL_NAME_TOO_LONG, MODEL_NO_ACCOUNT, MODEL_NO_RIGHT } from './board-models-messages';

export interface BoardModelsList {
  /** `false` : la liste n'est pas (encore) lue ; `available` seul dit si un compte est choisi. */
  ready: boolean;
  available: boolean;
  active: BoardModelRecord[];
  archived: BoardModelRecord[];
  reload(): void;
}

/** Les modèles du compte. Aucun appel quand `enabled` est faux (équipe sans compte : l'accès refuserait et inscrirait un refus). */
export function useBoardModels(enabled: boolean): BoardModelsList {
  const q = useQuery(
    async () => {
      if (!enabled) return null;
      return call('boardmodel.list', {});
    },
    [enabled],
    () => false,
  );
  const models = q.data?.models ?? [];
  return {
    ready: q.data !== undefined,
    available: enabled && (q.data?.available ?? false),
    active: models.filter((m) => m.archivedAt === null),
    archived: models.filter((m) => m.archivedAt !== null),
    reload: q.reload,
  };
}

/** Le nom d'un modèle : rogné, 60 signes au plus (`ok:false` : la phrase à dire). */
export function checkModelName(raw: string): { ok: true; name: string } | { ok: false; message: string } {
  const name = raw.trim();
  if (name === '') return { ok: false, message: MODEL_NAME_REQUIRED };
  const problem = modelNameProblem(name);
  return problem === null ? { ok: true, name } : { ok: false, message: name.length > 60 ? MODEL_NAME_TOO_LONG : problem };
}

async function pinned(method: 'boardmodel.save' | 'boardmodel.archive' | 'boardmodel.restore'): Promise<{ account: Awaited<ReturnType<typeof decisionFor>>['account'] } | { refusal: string }> {
  const d = await decisionFor(method);
  if (d.account === null) return { refusal: MODEL_NO_ACCOUNT };
  if (d.permission !== 'yes') return { refusal: MODEL_NO_RIGHT };
  return { account: d.account };
}

/** Lit le tableau (lectures seulement) et garde son contenu comme modèle. Rend la phrase d'un refus, ou `null`. Ne lève jamais. */
export async function saveBoardAsModel(args: { name: string; projectId: string; viewKey: string; typeKeys: readonly string[]; types: readonly ObjectTypeDef[]; withCards: boolean }): Promise<string | null> {
  try {
    const name = checkModelName(args.name);
    if (!name.ok) return name.message;
    const p = await pinned('boardmodel.save');
    if ('refusal' in p) return p.refusal;
    const read = await readBoardSource((m, params) => (callFor as (a: unknown, m: string, p: unknown) => Promise<unknown>)(p.account, m, params), { projectId: args.projectId, viewKey: args.viewKey, typeKeys: args.typeKeys, types: args.types, withCards: args.withCards });
    const made = boardContentFromSource(read);
    if (!made.ok) return made.message;
    const problem = modelContentProblem(made.content);
    if (problem) return problem;
    await callFor(p.account, 'boardmodel.save', { name: name.name, content: made.content });
    return null;
  } catch (e) {
    return (e as { message?: string })?.message ?? 'Le modèle n’a pas pu être gardé.';
  }
}

/** Garde le contenu d'un modèle fourni comme le sien. */
export async function keepContentAsModel(name: string, content: unknown): Promise<string | null> {
  try {
    const p = await pinned('boardmodel.save');
    if ('refusal' in p) return p.refusal;
    await callFor(p.account, 'boardmodel.save', { name, content });
    return null;
  } catch (e) {
    return (e as { message?: string })?.message ?? 'Le modèle n’a pas pu être gardé.';
  }
}

export async function setModelArchived(id: string, archived: boolean): Promise<string | null> {
  try {
    const method = archived ? 'boardmodel.archive' : 'boardmodel.restore';
    const p = await pinned(method);
    if ('refusal' in p) return p.refusal;
    await callFor(p.account, method, { id });
    return null;
  } catch (e) {
    return (e as { message?: string })?.message ?? 'Le modèle n’a pas pu être changé.';
  }
}
