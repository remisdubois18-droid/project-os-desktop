/**
 * Fenêtre « Vers un autre projet… » (D-637 ; UC-04, UC-16), depuis la fiche et la liste : déplacer ou copier, le projet d'arrivée, ce que devient
 * chaque type quand les deux méthodes n'ont pas les mêmes. Ce qui ne suivra pas est dit avant le clic.
 */
import { useState } from 'react';
import { copyableTypes } from '../../../../core/domain/project-copy';
import { findType } from '../../../../core/domain/method-model';
import { projectWritable } from '../../../../core/domain/project-writable';
import { suggestedType, withDescendants, type TransferMode, type TransferPlan } from '../../../../core/transfer/project-transfer';
import { useNavigation } from '../../../shell/navigation';
import type { Atomic } from '../../../api/atomic';
import { call, withBatch } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { QueryView } from '../../../components/query-state';
import { plural } from '../../../components/text';
import { useToast } from '../../../components/toast';
import { Button, FormField, Modal } from '../../../components/ui';
import { leftOutSentences, runsheetsRefusedText } from '../project-copy/project-copy-messages';
import type { CopyCall } from '../project-copy/project-copy-run';
import { RepeatNotice } from '../status-repeat/RepeatNotice';
import { TimerNotice } from '../time/StopTimer';
import { tellMyDay } from '../time/my-day-store';
import { MARKS_LEFT } from './carry-over';
import { moveRefusal, performTransfer, readTransferSource, sourceTransferRefusal, transferPlan, undoTransfer, type TransferDone, type TransferSource } from './transfer-run';

export const TRANSFER_ENTRY = 'Vers un autre projet…';
const callAny = call as unknown as CopyCall;
const atomic = withBatch as unknown as Atomic<CopyCall>;

export interface TransferDialogProps {
  projectId: string;
  itemIds: readonly string[];
  onClose: () => void;
  onMoved?: (() => void) | undefined;
  /** Depuis la fiche : un élément déplacé s'ouvre dans son nouveau projet. */
  openMoved?: boolean | undefined;
}

export function TransferDialog(p: TransferDialogProps) {
  const source = useQuery(() => readTransferSource(callAny, p.projectId), [p.projectId], () => false);
  const refusal = source.data ? sourceTransferRefusal(source.data) : null;
  if (source.data && !refusal) return <TransferForm {...p} source={source.data} />;
  return (
    <Modal title="Vers un autre projet" onClose={p.onClose} footer={<Button onClick={p.onClose}>Fermer</Button>}>
      <QueryView q={source} what="ce projet">
        {() => <p>{refusal}</p>}
      </QueryView>
    </Modal>
  );
}

/** Ce qui ne suit pas, dit avant le clic : toujours, puis pour ce choix. */
export function transferNotes(mode: TransferMode, t: TransferPlan | null): string[] {
  const s = t?.plan.skipped;
  return [
    mode === 'move'
      ? 'Les commentaires, les pièces jointes, le temps passé, l’historique et ses dates dans les variantes du planning restent avec l’élément d’origine, dans la corbeille de ce projet.'
      : 'Les commentaires, les pièces jointes, le temps passé et l’historique ne sont pas copiés. Chaque copie commence au statut de départ, cases décochées.',
    ...(t && t.lost.length > 0 ? [`Sans place dans l’autre projet, donc non repris : ${t.lost.map((l) => `« ${l} »`).join(', ')}.`] : []),
    ...(s && s.linksOutside > 0 ? [`${plural(s.linksOutside, 'dépendance', 'dépendances')} avec des éléments qui ne partent pas : non ${s.linksOutside > 1 ? 'reprises' : 'reprise'}.`] : []),
    ...(s && s.linksOtherKind > 0 ? [`${plural(s.linksOtherKind, 'autre lien non repris', 'autres liens non repris')}.`] : []),
    ...(s && s.refsCleared > 0 ? [`${plural(s.refsCleared, 'information désigne un élément qui ne part pas : elle sera vide', 'informations désignent un élément qui ne part pas : elles seront vides')}.`] : []),
    ...(t && t.plan.runsheets.length > 0 ? [`${plural(t.plan.runsheets.length, 'déroulé suit', 'déroulés suivent')}, avec ${t.plan.runsheets.length > 1 ? 'leurs' : 'ses'} étapes et sans aucune heure réelle.${mode === 'move' ? ` L’original reste ici, avec l’élément mis à la corbeille.` : ''}`] : []),
    ...(t && t.runsheetsRefused > 0 ? [`${plural(t.runsheetsRefused, 'déroulé ne suivra pas', 'déroulés ne suivront pas')} : dans l’autre projet, vous ne pouvez pas écrire les déroulés.`] : []),
    ...(t && t.runsheetsStay > 0 ? [`${plural(t.runsheetsStay, 'déroulé déjà lancé reste', 'déroulés déjà lancés restent')} dans ce projet : ${t.runsheetsStay > 1 ? 'ils racontent' : 'il raconte'} ce qui s’est passé.`] : []),
    ...(t && t.bookings.length > 0 ? [`${plural(t.bookings.length, 'réservation suit', 'réservations suivent')}, à la même heure.`] : []),
    ...(t && t.bookingsStay > 0 ? [mode === 'copy' ? `${plural(t.bookingsStay, 'réservation reste', 'réservations restent')} à l’élément d’ici : la copie n’en a pas.` : `${plural(t.bookingsStay, 'réservation reste', 'réservations restent')} au nom de ce projet : vous ne pouvez pas ${t.bookingsStay > 1 ? 'les' : 'la'} changer.`] : []),
    ...(t && t.sharesLeft > 0 ? [`${plural(t.sharesLeft, 'élément est partagé', 'éléments sont partagés')} entre plusieurs personnes : l’autre projet ne garde que ${t.sharesLeft > 1 ? 'leur' : 'son'} responsable.`] : []),
    ...(t && t.archivedLeft > 0 ? [`${plural(t.archivedLeft, 'sous-élément archivé n’est pas copié', 'sous-éléments archivés ne sont pas copiés')}.`] : []),
    ...(t && t.pointing > 0 ? [`${plural(t.pointing, 'élément qui reste ici désigne un élément qui part : ce lien sera perdu', 'éléments qui restent ici désignent un élément qui part : ces liens seront perdus')}.`] : []),
    ...(t && t.statusReset > 0 ? [`${plural(t.statusReset, 'élément reprendra', 'éléments reprendront')} au statut de départ : l’autre projet n’a pas ce statut.`] : []),
  ];
}

export function doneText(done: TransferDone, projectName: string): string {
  const first = done.made[0]!;
  const what = done.made.length === 1 ? `« ${first.title} »` : plural(done.made.length, 'élément', 'éléments');
  const verb = done.mode === 'move' ? (done.made.length === 1 ? 'est maintenant' : 'sont maintenant') : done.made.length === 1 ? 'est copié' : 'sont copiés';
  return [
    `${what} ${verb} dans « ${projectName} »${done.made.length === 1 ? ` (${first.ref})` : ''}.`,
    done.statusLeft > 0 ? `${plural(done.statusLeft, 'statut n’a pas pu être remis', 'statuts n’ont pas pu être remis')} : l’autre projet demande un motif ou une information.` : '',
    runsheetsRefusedText(done.plan.runsheetsRefused),
    done.bookingsLeft > 0 ? `${plural(done.bookingsLeft, 'réservation est restée', 'réservations sont restées')} au nom du projet de départ.` : '',
    done.marksLeft > 0 ? MARKS_LEFT : '',
    ...leftOutSentences(done.peopleLeftOut),
  ].filter(Boolean).join(' ');
}

function TransferForm({ projectId, itemIds, onClose, onMoved, openMoved, source }: TransferDialogProps & { source: TransferSource }) {
  const toast = useToast();
  const { navigate } = useNavigation();
  const def = source.detail.method.definition;
  const stays = moveRefusal(source, itemIds);
  const [mode, setMode] = useState<TransferMode>(stays ? 'copy' : 'move');
  const [targetId, setTargetId] = useState('');
  const [chosen, setChosen] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const projects = useQuery(async () => (await call('projects.list', { status: ['active'] })).filter((x) => x.id !== projectId && projectWritable(x)), [projectId], () => false);
  const target = useQuery(() => (targetId ? call('projects.get', { id: targetId }) : Promise.resolve(null)), [targetId], () => false);
  const detail = target.data?.project.id === targetId ? target.data : null;

  const ids = withDescendants(source.items, itemIds, mode === 'copy' ? source.input.archivedItemIds : undefined);
  const below = ids.size - itemIds.filter((id) => ids.has(id)).length;
  const typeKeys = [...new Set(source.items.filter((i) => ids.has(i.id)).map((i) => i.typeKey))];
  const to = detail?.method.definition ?? null;
  const types = Object.fromEntries(typeKeys.map((k) => [k, k in chosen ? chosen[k]! : to ? suggestedType(findType(def, k)!, to) : null]));
  const planned = detail ? transferPlan(source, detail, { mode, itemIds, types }) : null;
  const verb = mode === 'move' ? 'Déplacer' : 'Copier';

  const undo = (done: TransferDone) => void undoTransfer(atomic, done).then(
    () => {
      tellMyDay();
      toast.success('C’est annulé.');
    },
    (e: unknown) => toast.error('Rien n’a été annulé', [(e as Error).message]),
  );
  const submit = async () => {
    if (!detail || !planned?.ok || busy) return;
    setBusy(true);
    setError('');
    try {
      const done = await performTransfer(callAny, atomic, projectId, targetId, { mode, itemIds, types });
      tellMyDay();
      const open = () => navigate({ kind: 'project', projectId: targetId, itemId: done.made[0]!.id });
      onClose();
      if (mode === 'move') onMoved?.();
      const follow = mode === 'move' && openMoved === true;
      toast.success(doneText(done, detail.project.name), { actions: [...(follow ? [] : [{ label: 'Ouvrir', run: open }]), { label: 'Annuler', run: () => undo(done) }], about: [...done.sourceIds, ...done.made.map((i) => i.id)] });
      if (follow) open();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };
  const problem = error || (planned && !planned.ok ? planned.message : '');
  return (
    <Modal
      title="Vers un autre projet"
      onClose={busy ? () => undefined : onClose}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form="transfer-form" disabled={!planned?.ok || busy} aria-busy={busy}>
            {verb}
          </Button>
        </>
      }
    >
      <form
        id="transfer-form"
        className="list-bulk-form"
        data-testid="transfer"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <p className="muted">
          {plural(ids.size, 'élément', 'éléments')}
          {below > 0 ? `, dont ${plural(below, 'sous-élément qui suit', 'sous-éléments qui suivent')}` : ''}.
        </p>
        <div className="list-bulk-modes" role="radiogroup" aria-label="Ce qu’il faut faire">
          {(['move', 'copy'] as const).map((m) => (
            <label className="checkbox" key={m}>
              <input type="radio" name="transfer-mode" checked={mode === m} disabled={m === 'move' && stays !== null} onChange={() => setMode(m)} />
              {m === 'move' ? 'Déplacer' : 'Copier'}
            </label>
          ))}
        </div>
        {stays && <p className="small muted">{stays}</p>}
        <QueryView q={projects} what="vos projets">
          {(list) =>
            list.length === 0 ? (
              <p>Aucun autre projet actif que vous puissiez modifier.</p>
            ) : (
              <FormField label="Projet d’arrivée" htmlFor="transfer-project" required>
                <select
                  id="transfer-project"
                  data-autofocus
                  value={targetId}
                  onChange={(e) => {
                    setTargetId(e.target.value);
                    setChosen({});
                    setError('');
                  }}
                >
                  <option value="">Choisir…</option>
                  {list.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </FormField>
            )
          }
        </QueryView>
        {to &&
          typeKeys.filter((k) => k in chosen || types[k] === null || findType(to, types[k]!)?.label !== findType(def, k)!.label).map((k) => (
            <FormField key={k} label={`« ${findType(def, k)!.label} » devient`} htmlFor={`transfer-type-${k}`} required>
              <select id={`transfer-type-${k}`} value={types[k] ?? ''} onChange={(e) => setChosen({ ...chosen, [k]: e.target.value || null })}>
                <option value="">Choisir…</option>
                {copyableTypes(to.objectTypes).map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </FormField>
          ))}
        {detail && planned?.ok !== false && (
          <ul className="small muted" data-testid="transfer-notes">
            {transferNotes(mode, planned?.ok ? planned.transfer : null).map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        {mode === 'move' && <TimerNotice scope={{ itemIds: [...ids] }} once="ces éléments déplacés" />}
        {mode === 'move' && <RepeatNotice projectId={projectId} itemIds={[...ids]} />}
        {problem && (
          <p className="error small" role="alert">
            {problem}
          </p>
        )}
      </form>
    </Modal>
  );
}
