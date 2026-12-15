/**
 * Copie d'une colonne du Kanban (« Copier la colonne… »), sans React : `board.copyColumn` (la colonne seule : nom, rang à droite de la source,
 * limite), puis, pour « avec ses cartes », le moteur de copie d'une carte de T5 (`copyCards`), carte par carte, vers la colonne neuve. Aucune
 * règle de copie de carte à part (bornes, contenu copié : ceux de T5).
 *
 * **En entier ou pas du tout** (DATA-01, D-351) : la colonne et ses cartes forment un seul lot (`atomic`, l'écran passe `withBatch`) ; une carte
 * incomplète, un refus ou une coupure n'écrit rien, pas même la colonne. Lève une erreur dont le message dit la carte en cause.
 */
import type { Item } from '../../../../core/contracts/entities';
import type { ObjectTypeDef } from '../../../../core/contracts/method';
import { copyCardRanks } from '../../../../core/domain/board-arrange';
import { notSavedSentence, runAtomically, type Atomic } from '../../../api/atomic';
import type { CopyCall, CopyResult, CopyRights } from './card-copy-run';
import { reasonOf } from './kanban-card-copy-messages';
import { cardCopyComplete, copyCards } from './use-card-copy';

export interface ColumnCopyArgs {
  projectId: string;
  viewKey: string;
  sourceId: string;
  label: string;
  rank: string;
  /** Cartes à copier, dans l'ordre, avec leur rang dans la colonne d'origine (vide : la colonne seule). */
  cards: readonly { item: Item; type: ObjectTypeDef; rank?: string | undefined }[];
  rights: CopyRights;
}

export async function copyColumn(call: CopyCall, atomic: Atomic<CopyCall>, a: ColumnCopyArgs): Promise<{ id: string; results: CopyResult[] }> {
  const ranks = copyCardRanks(a.cards.map((c) => ({ id: c.item.id, rank: c.rank })));
  const { result, rolledBack, why } = await runAtomically(
    atomic,
    call,
    async (c) => {
      const id = ((await c('board.copyColumn', { projectId: a.projectId, viewKey: a.viewKey, sourceId: a.sourceId, label: a.label, rank: a.rank })) as { id: string }).id;
      const plan = { byOriginal: new Map(a.cards.map((x) => [x.item.id, { viewKey: a.viewKey, columnId: id, rank: ranks.get(x.item.id) ?? null }])), overLimit: [] };
      // Dans le lot de la colonne : les cartes passent par son appel, sans second lot.
      const results = a.cards.length > 0 ? await copyCards(a.cards, plan, a.rights, undefined, c, undefined) : [];
      return { id, results };
    },
    (o) => o.results.length === a.cards.length && o.results.every(cardCopyComplete),
  );
  if (!rolledBack) return result;
  const at = result.results.findIndex((r) => !cardCopyComplete(r));
  const failure = at >= 0 ? result.results[at]!.failures.find((f) => f.stage !== 'place') : undefined;
  throw new Error(at >= 0 ? `la carte ${a.cards[at]!.item.ref} n’a pas pu être copiée (${failure ? reasonOf(failure) : 'échec inattendu'}). Rien n’a été créé.` : notSavedSentence(why ?? 'échec inattendu'));
}
