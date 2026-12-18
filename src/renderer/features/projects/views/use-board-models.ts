/**
 * Modèles de tableau du poste et du compte (T9b, UC-04, UC-05) : liste (actifs et archivés), garder, archiver, restaurer. Appels directs (V1 sans
 * comptes ni droits, D-428). Aucun modèle ne se supprime : il s'archive. Un modèle ne
 * porte aucun identifiant (voir `core/domain/board-model.ts`) ; il est un repère du poste, que rien du projet ne lit (D-66).
 */
import type { BoardModelRecord } from '../../../../core/contracts/api/boardmodels';
import type { ObjectTypeDef } from '../../../../core/contracts/method';
import { boardContentFromSource } from '../../../../core/domain/board-copy';
import { modelContentProblem, modelNameProblem } from '../../../../core/domain/board-model';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { readBoardSource } from './board-copy-run';
import { MODEL_NAME_REQUIRED, MODEL_NAME_TOO_LONG } from './board-models-messages';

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

/** Lit le tableau (lectures seulement) et garde son contenu comme modèle. Rend la phrase d'un refus, ou `null`. Ne lève jamais. */
export async function saveBoardAsModel(args: { name: string; projectId: string; viewKey: string; typeKeys: readonly string[]; types: readonly ObjectTypeDef[]; withCards: boolean }): Promise<string | null> {
  try {
    const name = checkModelName(args.name);
    if (!name.ok) return name.message;
    const read = await readBoardSource((m, params) => (call as unknown as (m: string, p: unknown) => Promise<unknown>)(m, params), { projectId: args.projectId, viewKey: args.viewKey, typeKeys: args.typeKeys, types: args.types, withCards: args.withCards });
    const made = boardContentFromSource(read);
    if (!made.ok) return made.message;
    const problem = modelContentProblem(made.content);
    if (problem) return problem;
    await call('boardmodel.save', { name: name.name, content: made.content });
    return null;
  } catch (e) {
    return (e as { message?: string })?.message ?? 'Le modèle n’a pas pu être gardé.';
  }
}

/** Garde le contenu d'un modèle fourni comme le sien. */
export async function keepContentAsModel(name: string, content: unknown): Promise<string | null> {
  try {
    await call('boardmodel.save', { name, content });
    return null;
  } catch (e) {
    return (e as { message?: string })?.message ?? 'Le modèle n’a pas pu être gardé.';
  }
}

export async function setModelArchived(id: string, archived: boolean): Promise<string | null> {
  try {
    const method = archived ? 'boardmodel.archive' : 'boardmodel.restore';
    await call(method, { id });
    return null;
  } catch (e) {
    return (e as { message?: string })?.message ?? 'Le modèle n’a pas pu être changé.';
  }
}
