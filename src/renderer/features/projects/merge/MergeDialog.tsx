/**
 * Fenêtre « Fusionner deux éléments » (D-681 ; UC-16), depuis la liste (deux lignes choisies) et la fiche (l'autre se choisit ici) : lequel reste, ce
 * que les deux disent différemment, et ce qui ne suivra pas. Tout est dit avant le clic.
 */
import { useState } from 'react';
import type { Item } from '../../../../core/contracts/entities';
import { itemNames } from '../../../../core/domain/fields';
import { foldText } from '../../../../core/domain/text';
import { defaultKeep, dropRefusal, mergeDifferences, pairRefusal, replannedBy, type MergePick, type MergePlan } from '../../../../core/merge/item-merge';
import type { Atomic } from '../../../api/atomic';
import { call, withBatch } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { QueryView } from '../../../components/query-state';
import { plural } from '../../../components/text';
import { useToast } from '../../../components/toast';
import { Button, FormField, Modal } from '../../../components/ui';
import type { CopyCall } from '../project-copy/project-copy-run';
import { RepeatNotice } from '../status-repeat/RepeatNotice';
import { useLateSuccessors } from '../tasks/use-late-successors';
import { tellMyDay } from '../time/my-day-store';
import { TimerNotice } from '../time/StopTimer';
import { MARKS_LEFT } from '../transfer/carry-over';
import { mergePlan, performMerge, readMergeSource, undoMerge, type MergeDone, type MergeSource } from './merge-run';
import './merge.css';

export const MERGE_ENTRY = 'Fusionner les deux…';
export const MERGE_CARD_ENTRY = 'Fusionner avec un doublon…';
const TITLE = 'Fusionner deux éléments';
const callAny = call as unknown as CopyCall;
const atomic = withBatch as unknown as Atomic<CopyCall>;

export interface MergeDialogProps {
  projectId: string;
  ids: readonly [string, string];
  onClose: () => void;
  onMerged?: ((keptId: string) => void) | undefined;
}

export function MergeDialog(p: MergeDialogProps) {
  const source = useQuery(() => readMergeSource(callAny, p.projectId, p.ids), [p.projectId, ...p.ids], () => false);
  const refusal = source.data ? pairRefusal(source.data.def, ...source.data.sides) : null;
  if (source.data && !refusal) return <MergeForm {...p} source={source.data} />;
  return (
    <Modal title={TITLE} onClose={p.onClose} footer={<Button onClick={p.onClose}>Fermer</Button>}>
      <QueryView q={source} what="ces deux éléments">
        {() => <p>{refusal}</p>}
      </QueryView>
    </Modal>
  );
}

/** Depuis la fiche : l'autre élément d'abord, les titres identiques en tête. */
export function MergeWithDialog({ item, items, onClose, onMerged }: { item: Item; items: readonly Item[]; onClose: () => void; onMerged: (keptId: string) => void }) {
  const [other, setOther] = useState('');
  const [chosen, setChosen] = useState(false);
  if (chosen) return <MergeDialog projectId={item.projectId} ids={[item.id, other]} onClose={onClose} onMerged={onMerged} />;
  const same = foldText(item.title);
  const choices = items.filter((i) => !i.deletedAt && i.id !== item.id && i.typeKey === item.typeKey).sort((a, b) => Number(foldText(b.title) === same) - Number(foldText(a.title) === same));
  return (
    <Modal
      title={TITLE}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={!other} onClick={() => setChosen(true)}>
            Comparer
          </Button>
        </>
      }
    >
      {choices.length === 0 ? (
        <p>Ce projet n’a aucun autre élément de ce type.</p>
      ) : (
        <FormField label={`Doublon de « ${item.title} »`} htmlFor="merge-other" required>
          <select id="merge-other" data-autofocus value={other} onChange={(e) => setOther(e.target.value)}>
            <option value="">Choisir…</option>
            {choices.map((i) => (
              <option key={i.id} value={i.id}>
                {i.ref} {i.title}
              </option>
            ))}
          </select>
        </FormField>
      )}
    </Modal>
  );
}

const many = (n: number, one: string, more: string): string[] => (n > 0 ? [plural(n, one, more)] : []);

/** Ce que l'élément gardé reçoit, en une phrase ; vide : rien de plus que ses propres informations. */
export function mergeGains(plan: MergePlan): string {
  const cases = plan.lists.reduce((n, l) => n + l.add.length, 0);
  const list = [
    ...many(Object.values(plan.fields).filter((v) => v !== null).length, 'information', 'informations'),
    ...many(plan.labelIds.length, 'étiquette', 'étiquettes'),
    ...many(cases, 'case à cocher', 'cases à cocher'),
    ...many(plan.comments.reduce((n, t) => n + t.texts.length, 0), 'commentaire', 'commentaires'),
    ...many(plan.files.length, 'pièce jointe', 'pièces jointes'),
    ...many(plan.parts.length, 'personne affectée', 'personnes affectées'),
    ...many(plan.links.length, 'lien', 'liens'),
    ...many(plan.marks.reminders.length, 'rappel', 'rappels'),
    ...many(plan.runsheets.length, 'déroulé', 'déroulés'),
    ...many(plan.bookings.length, 'réservation', 'réservations'),
    ...many(plan.children.length, 'sous-élément', 'sous-éléments'),
  ];
  return list.length === 0 ? '' : list.length === 1 ? list[0]! : `${list.slice(0, -1).join(', ')} et ${list.at(-1)!}`;
}

/** Ce qui se passe et ce qui ne suit pas. */
export function mergeNotes(plan: MergePlan, keep: Item, drop: Item): string[] {
  const gains = mergeGains(plan);
  const { files, links, fields, other, runsheets, bookings } = plan.left;
  return [
    gains ? `${keep.ref} reçoit de ${drop.ref} : ${gains}.` : `${drop.ref} n’apporte rien de plus à ${keep.ref}.`,
    ...(plan.refs.length > 0 ? [`${plural(new Set(plan.refs.map((r) => r.itemId)).size, 'élément qui désignait', 'éléments qui désignaient')} ${drop.ref} ${new Set(plan.refs.map((r) => r.itemId)).size > 1 ? 'désigneront' : 'désignera'} ${keep.ref}.`] : []),
    `${drop.ref} part à la corbeille avec son historique, son avancement, son reste à faire, sa couverture, ses points de réunion et ses dates dans les variantes du planning.`,
    `${keep.ref} garde son statut et son avancement.`,
    ...(files.length > 0 ? [`${files.length > 1 ? 'Non reprises, car absentes de ce poste ou modifiées hors de l’application' : 'Non reprise, car absente de ce poste ou modifiée hors de l’application'} : ${files.map((f) => `« ${f} »`).join(', ')}.`] : []),
    ...(links > 0 ? [`${plural(links, 'lien non repris', 'liens non repris')} : venu d’un autre projet, ou qui tournerait en rond.`] : []),
    ...(runsheets > 0 ? [`${plural(runsheets, 'déroulé reste', 'déroulés restent')} avec ${drop.ref} : dans ce projet partagé, vous ne pouvez pas écrire les déroulés.`] : []),
    ...(bookings > 0 ? [`${plural(bookings, 'réservation reste', 'réservations restent')} avec ${drop.ref} : vous ne pouvez pas ${bookings > 1 ? 'les' : 'la'} changer.`] : []),
    ...(fields.length > 0 ? [`Vide ou non repris, car le choix ne va pas avec le reste de la fiche : ${fields.map((f) => `« ${f} »`).join(', ')}.`] : []),
    ...(other.length > 0 ? [`${keep.ref} a déjà les siens, donc restent avec ${drop.ref} : ${other.join(' ; ')}.`] : []),
  ];
}

export const mergedText = (done: MergeDone): string =>
  `${done.drop.ref} est fusionné dans ${done.keep.ref} « ${done.keep.title} ».${done.linksRefused > 0 ? ` ${plural(done.linksRefused, 'lien refusé par le projet n’a pas été repris', 'liens refusés par le projet n’ont pas été repris')}.` : ''}${done.filesLeft.length > 0 ? ` Pièce jointe modifiée hors de l’application, restée avec ${done.drop.ref} : ${done.filesLeft.map((f) => `« ${f} »`).join(', ')}.` : ''}${done.marksLeft > 0 ? ` ${MARKS_LEFT}` : ''}`;

const PICKS: readonly MergePick[] = ['keep', 'drop', 'both'];

function MergeForm({ projectId, source, onClose, onMerged }: MergeDialogProps & { source: MergeSource }) {
  const toast = useToast();
  const { sides, items, def } = source;
  const sayLate = useLateSuccessors(projectId, def);
  const [keepId, setKeepId] = useState(() => defaultKeep(items, ...sides));
  const [picks, setPicks] = useState<Record<string, MergePick>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [keep, drop] = sides[0].item.id === keepId ? sides : [sides[1], sides[0]];
  const differences = mergeDifferences(def, keep, drop, itemNames(items));
  const planned = mergePlan(source, { keepId, picks });

  const undo = (done: MergeDone) => void undoMerge(callAny, atomic, done).then(
    (stuck) => {
      tellMyDay();
      if (stuck > 0) toast.error('Fusion annulée, sauf les pièces jointes', [`${plural(stuck, 'pièce copiée reste', 'pièces copiées restent')} sur ${done.keep.ref} : retirez-${stuck > 1 ? 'les' : 'la'} à la main.`]);
      else toast.success('C’est annulé.');
    },
    (e: unknown) => toast.error('Rien n’a été annulé', [(e as Error).message]),
  );
  const submit = async () => {
    if (!planned.ok || busy) return;
    setBusy(true);
    setError('');
    try {
      const done = await performMerge(callAny, atomic, source, { keepId, picks });
      onClose();
      tellMyDay();
      onMerged?.(done.keep.id);
      toast.success(mergedText(done), { actions: [{ label: 'Annuler', run: () => undo(done) }], about: [done.keep.id, done.drop.id] });
      sayLate(replannedBy(def, done.keep, done.plan));
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  // Changer celui qui reste inverse les deux colonnes : les choix déjà faits suivent la valeur, pas la colonne.
  const swap = (id: string) => {
    if (id === keepId) return;
    setKeepId(id);
    setError('');
    setPicks(Object.fromEntries(differences.map((d) => [d.key, picks[d.key] === 'both' ? 'both' : picks[d.key] === 'drop' ? 'keep' : d.key in picks ? 'drop' : 'keep'])));
  };
  const problem = error || (planned.ok ? '' : planned.message);
  return (
    <Modal
      title={TITLE}
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form="merge-form" disabled={!planned.ok || busy} aria-busy={busy}>
            Fusionner
          </Button>
        </>
      }
    >
      <form
        id="merge-form"
        className="list-bulk-form"
        data-testid="merge"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset className="merge-choice">
          <legend>Lequel garder ?</legend>
          {sides.map((s, n) => {
            const why = dropRefusal(items, s, sides[1 - n]!);
            return (
              <label className="checkbox" key={s.item.id}>
                <input type="radio" name="merge-keep" checked={keepId === s.item.id} disabled={busy || (why !== null && keepId !== s.item.id)} onChange={() => swap(s.item.id)} />
                <span>
                  {s.item.ref} {s.item.title}
                  {why && <span className="muted small"> : {why}</span>}
                </span>
              </label>
            );
          })}
        </fieldset>
        {differences.map((d) => (
          <fieldset className="merge-choice" key={d.key} data-merge-difference={d.key}>
            <legend>{d.label}</legend>
            {PICKS.filter((k) => k !== 'both' || d.both).map((k) => (
              <label className="checkbox" key={k}>
                <input type="radio" name={`merge-${d.key}`} checked={(picks[d.key] ?? 'keep') === k} disabled={busy} onChange={() => setPicks({ ...picks, [d.key]: k })} />
                <span className="merge-value">{k === 'both' ? 'Garder les deux' : d[k]}</span>
              </label>
            ))}
          </fieldset>
        ))}
        {planned.ok && (
          <ul className="small muted" data-testid="merge-notes">
            {mergeNotes(planned.plan, keep.item, drop.item).map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        <TimerNotice scope={{ itemIds: [drop.item.id] }} once="cet élément fusionné" />
        <RepeatNotice projectId={projectId} itemIds={[drop.item.id]} />
        {problem && (
          <p className="error small" role="alert">
            {problem}
          </p>
        )}
      </form>
    </Modal>
  );
}
