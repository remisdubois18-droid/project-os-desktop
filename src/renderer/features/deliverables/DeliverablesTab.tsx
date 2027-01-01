/**
 * Onglet « Suivi des livrables » (D-574, UC-09) : ce qui attend une validation d'abord, puis ce qui reste à produire. Remettre, valider,
 * valider avec réserves ou refuser, sans quitter la liste. Rien n'est validé sans un clic d'une personne.
 */
import { useMemo, useState } from 'react';
import { answerDeliverable, answerState, type DeliverableAnswer } from '../../../core/deliverables/answer';
import { resolveDeliverablesConfig, type DeliverableTypeConfig } from '../../../core/deliverables/config';
import { deliverableConfigOf, reserveTypeKey, deliverableCounts, deliverableMove, deliverableRows, deliverableSteps, RESERVE_LINK_KIND, type DeliverableRow, type DeliverableStep } from '../../../core/deliverables/follow-up';
import type { Item } from '../../../core/contracts/entities';
import { DELIVERABLE_LINK_KIND } from '../../../core/documents/deliverable-item';
import { toIsoDate } from '../../../core/domain/dates';
import { findWorkflow, typesWithTrait } from '../../../core/domain/method-model';
import { stateOrder, type SortColumns } from '../../../core/domain/table-sort';
import { hasItemRight, itemWritable, typesWritable } from '../../../core/domain/project-writable';
import { call, withBatch } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { LateNote } from '../../components/overdue';
import { formatDate, formatDateTime } from '../../components/dates';
import { rowGestureFocus } from '../../components/gesture-focus';
import { KeyFigures, type KeyFigure } from '../../components/KeyFigures';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { plural } from '../../components/text';
import { useLateCount } from '../../components/late-days';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { MethodUpdateNote } from '../projects/MethodUpdateNote';
import type { ProjectContext } from '../types';

const STEP_LABELS: Record<DeliverableStep['kind'], string> = { submitted: 'Remis', accepted: 'Validé', refused: 'Refusé' };
const TONES = { open: 'neutral', submitted: 'info', accepted: 'success', dropped: 'neutral' } as const;

function figures(rows: readonly DeliverableRow[], configured: boolean): KeyFigure[] {
  const c = deliverableCounts(rows);
  return [
    ...(configured ? [{ key: 'submitted', label: 'À valider', value: c.submitted }] : []),
    ...(c.late > 0 ? [{ key: 'late', label: 'En retard', value: c.late, tone: 'warning' as const }] : []),
    { key: 'accepted', label: 'Validés', value: `${c.accepted} sur ${c.total}` },
    ...(c.reserves > 0 ? [{ key: 'reserves', label: 'Réserves à lever', value: c.reserves, tone: 'warning' as const }] : []),
  ];
}

const ANSWERS: Record<DeliverableAnswer, { button: string; aria: (ref: string) => string; title: (ref: string) => string; label: string; hint: string; confirm: string; required: boolean }> = {
  submit: { button: 'Remettre', aria: (r) => `Remettre ${r} pour validation`, title: (r) => `Remettre ${r}`, label: 'Commentaire', hint: 'Il reste dans l’historique.', confirm: 'Remettre', required: true },
  accept: { button: 'Valider', aria: (r) => `Valider ${r}`, title: (r) => `Valider ${r}`, label: 'Commentaire', hint: 'Facultatif. Il reste dans l’historique.', confirm: 'Valider', required: false },
  reserves: { button: 'Avec réserves', aria: (r) => `Valider ${r} avec réserves`, title: (r) => `Valider ${r} avec réserves`, label: 'Réserves, une par ligne', hint: 'Chaque ligne crée une réserve à lever, reliée au livrable.', confirm: 'Valider avec réserves', required: true },
  refuse: { button: 'Refuser', aria: (r) => `Refuser ${r}`, title: (r) => `Refuser ${r}`, label: 'Ce qui doit être repris', hint: 'La personne qui produit le livrable lira ce texte.', confirm: 'Refuser', required: true },
};

function AnswerDialog({ ctx, row, item, cfg, first, onClose }: { ctx: ProjectContext; row: DeliverableRow; item: Item; cfg: DeliverableTypeConfig; first: DeliverableAnswer; /** `saved` : réponse enregistrée. */ onClose(saved: boolean): void }) {
  const [text, setText] = useState('');
  const { run, error, busy } = useRunner({ once: true });
  const a = ANSWERS[first];
  const required = a.required || deliverableMove(ctx.method.definition, item, answerState(cfg, first)) === 'comment';
  const send = async () => {
    const done = await run(
      () => withBatch((c) => answerDeliverable(c, ctx.method.definition, item, cfg, first, text)),
      (r) => (first === 'submit' ? `${row.ref} est remis, à valider.` : first === 'refuse' ? `${row.ref} est à reprendre.` : `${row.ref} est validé${r.reserves > 0 ? `, avec ${plural(r.reserves, 'réserve', 'réserves')}` : ''}.`),
    );
    if (done) onClose(true);
  };
  return (
    <Modal
      title={a.title(row.ref)}
      onClose={() => onClose(false)}
      footer={
        <>
          <Button onClick={() => onClose(false)}>Annuler</Button>
          <Button variant="primary" disabled={busy || (required && text.trim() === '')} onClick={() => void send()}>
            {a.confirm}
          </Button>
        </>
      }
    >
      <p>
        <strong>{row.title}</strong>
      </p>
      {row.criteria && (
        <p className="deliverables-criteria">
          <strong>Critères de validation :</strong> {row.criteria}
        </p>
      )}
      <FormField label={a.label} hint={required && !a.required ? 'Obligatoire. Il reste dans l’historique.' : a.hint} htmlFor="deliverable-answer" required={required}>
        {/* 1 900 : la mention « Validé avec réserves » s'ajoute au commentaire, borné à 2 000. */}
        <textarea id="deliverable-answer" rows={4} maxLength={1900} value={text} onChange={(e) => setText(e.target.value)} data-autofocus="" />
      </FormField>
      <ErrorBanner error={error} title="Rien n’a été enregistré." />
    </Modal>
  );
}

function Steps({ row, cfg }: { row: DeliverableRow; cfg: DeliverableTypeConfig }) {
  const q = useQuery(() => call('history.list', { entityId: row.id, kinds: ['item'], limit: 1000 }), [row.id, row.stateLabel]);
  if (q.failed) return <ErrorBanner error={q.error} title="Remises non lues." />;
  if (!q.data) return <Spinner />;
  const steps = deliverableSteps(cfg, q.data);
  if (steps.length === 0) return <p className="muted small">Pas encore remis.</p>;
  const refused = steps.filter((s) => s.kind === 'refused').length;
  return (
    <>
      <p className="small">
        {plural(steps.filter((s) => s.kind === 'submitted').length, 'remise', 'remises', 'Aucune remise')}
        {refused > 0 && `, ${plural(refused, 'refus', 'refus')}`}
      </p>
      <ol className="small" reversed>
        {steps.map((s, i) => (
          <li key={i} data-step={s.kind}>
            {STEP_LABELS[s.kind]} le {formatDateTime(s.at)}
            {s.by && ` par ${s.by}`}
            {s.comment && ` : ${s.comment}`}
          </li>
        ))}
      </ol>
    </>
  );
}

function Details({ ctx, row, cfg }: { ctx: ProjectContext; row: DeliverableRow; cfg: DeliverableTypeConfig | undefined }) {
  const [open, setOpen] = useState(false);
  if (!cfg && !row.criteria && row.documents.length + row.reserves.length === 0) return null;
  const refs = (list: readonly { id: string; ref: string; title: string }[]) =>
    list.map((d) => (
      <li key={d.id}>
        <button type="button" className="link-button" onClick={() => ctx.openItem(d.id)}>
          {d.ref} {d.title}
        </button>
        {'done' in d && ((d as { done: boolean }).done ? ' (levée)' : ' (à lever)')}
      </li>
    ));
  return (
    <details className="deliverables-details" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        Détail<span className="sr-only"> de {row.ref}</span>
      </summary>
      {row.criteria && (
        <p className="small">
          <strong>Critères de validation :</strong> {row.criteria}
        </p>
      )}
      {row.documents.length > 0 && <ul className="small" aria-label="Documents">{refs(row.documents)}</ul>}
      {row.reserves.length > 0 && <ul className="small" aria-label="Réserves">{refs(row.reserves)}</ul>}
      {open && cfg && <Steps row={row} cfg={cfg} />}
    </details>
  );
}

type Show = '' | 'submitted' | 'late' | 'reserves';

export function DeliverablesTab({ ctx }: { ctx: ProjectContext }) {
  const countLate = useLateCount();
  const def = ctx.method.definition;
  const state = resolveDeliverablesConfig(def);
  const projectId = ctx.project.id;
  const links = useQuery(
    async () => (await Promise.all([DELIVERABLE_LINK_KIND, RESERVE_LINK_KIND].map((kind) => call('links.list', { projectId, kind })))).flat(),
    [projectId],
    (n) => n.some((x) => x.projectId === projectId),
  );
  const [show, setShow] = useState<Show>('');
  const [answer, setAnswer] = useState<{ id: string; kind: DeliverableAnswer; end: (saved: boolean) => void } | null>(null);
  const { run, error, busy } = useRunner({ once: true });
  const today = toIsoDate(new Date());
  const rows = useMemo(() => deliverableRows(def, resolveDeliverablesConfig(def).config, ctx.items, links.data ?? [], today), [def, ctx.items, links.data, today]);
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  // Ce que compare chaque titre (D-1543).
  const sorts = useMemo<SortColumns<DeliverableRow>>(
    () => ({ ref: { value: (r) => r.ref }, due: { value: (r) => r.due }, state: { value: (r) => stateOrder(def, r.typeKey, items.get(r.id)?.state ?? null) } }),
    [def, items],
  );
  const types = typesWithTrait(def, 'deliverable');
  const writable = typesWritable(ctx.project, def, types.map((t) => t.key));
  const type = types.find((t) => itemWritable(ctx.project, def, t.key));
  const shown = rows.filter((r) => (show === 'submitted' ? r.status === 'submitted' : show === 'late' ? r.late > 0 : show === 'reserves' ? r.reserves.some((x) => !x.done) : true));
  const sort = useTableSort(`deliverables ${projectId}`, shown, sorts);
  const create = writable && type && (
    <Button onClick={() => ctx.createItem(type.key)}>
      + {type.label}
    </Button>
  );
  const reserveKey = reserveTypeKey(def);
  const reservable = reserveKey !== null && hasItemRight(ctx.project, def, reserveKey);
  const gesture = ({ row, item, cfg, kind }: { row: DeliverableRow; item: Item; cfg: DeliverableTypeConfig; kind: DeliverableAnswer }) => {
    const move = deliverableMove(def, item, answerState(cfg, kind));
    if (move === 'none' || (kind === 'reserves' && !reservable)) return null;
    // Une condition de la méthode n'est pas remplie : la fiche la dit et permet de la remplir.
    const act = async (button: HTMLElement) => {
      if (move === 'sheet') return ctx.openItem(row.id);
      // Passage réservé (D-631) : la partie locale sait à qui ; refusé, la fiche dit pourquoi, avant toute saisie.
      if (findWorkflow(def, item.typeKey)?.transitions?.some((t) => t.roles?.length || t.otherPerson)) {
        const options = await call('items.availableTransitions', { id: item.id }).catch(() => null); // illisible : l'écriture dira pourquoi
        if (options?.find((o) => o.to === answerState(cfg, kind))?.allowed === false) return ctx.openItem(row.id);
      }
      const end = rowGestureFocus(button);
      if (kind !== 'submit' || move !== 'direct') return setAnswer({ id: row.id, kind, end });
      void run(() => call('items.transition', { id: item.id, rev: item.rev, to: cfg.submittedState }), `${row.ref} est remis, à valider.`).then((done) => end(!!done));
    };
    return (
      <Button key={kind} size="sm" variant={kind === 'submit' || kind === 'accept' ? 'secondary' : 'ghost'} disabled={busy} aria-label={ANSWERS[kind].aria(row.ref)} title={move === 'sheet' ? 'Une condition de la méthode n’est pas remplie : la fiche la montre.' : undefined} onClick={(e) => void act(e.currentTarget)}>
        {ANSWERS[kind].button}
      </Button>
    );
  };
  const gesturesOf = (row: DeliverableRow) => {
    const cfg = deliverableConfigOf(state.config, row.typeKey);
    const item = items.get(row.id);
    if (!cfg || !item || !hasItemRight(ctx.project, def, item.typeKey)) return [];
    const kinds: readonly DeliverableAnswer[] = row.status === 'open' ? ['submit'] : row.status === 'submitted' ? ['accept', 'reserves', 'refuse'] : [];
    return kinds.flatMap((kind) => gesture({ row, item, cfg, kind }) ?? []);
  };
  // UXE-27 : rien à remettre ni à valider parmi les lignes montrées, la colonne serait vide.
  const withGestures = writable && !!state.config && shown.some((r) => gesturesOf(r).length > 0);
  const answering = answer && { row: rows.find((r) => r.id === answer.id), item: items.get(answer.id) };
  const answeringCfg = answering?.row && deliverableConfigOf(state.config, answering.row.typeKey);
  return (
    <section className="deliverables-tab" aria-labelledby="deliverables-title">
      <h2 id="deliverables-title" className="sr-only">
        Suivi des livrables
      </h2>
      <MethodUpdateNote ctx={ctx} screen="deliverables" />
      {state.issues.length > 0 && (
        <div className="banner banner-error" role="alert">
          <strong>Réglage des livrables à corriger dans la méthode :</strong>
          <ul>
            {state.issues.map((i, n) => (
              <li key={n}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}
      {links.failed && <ErrorBanner error={links.error} title="Documents et réserves non lus." />}
      <ErrorBanner error={error} title="Statut non changé." />
      {rows.length === 0 ? (
        <EmptyState title="Aucun livrable dans ce projet." action={create || undefined} />
      ) : (
        <>
          {!state.config && state.issues.length === 0 && (
            <p className="small muted" data-deliverables="non-regle">
              La méthode de ce projet ne règle pas la remise des livrables. Ce réglage se fait dans le Studio.
            </p>
          )}
          <KeyFigures figures={figures(rows, !!state.config)} label="Livrables en bref" testId="livrables" />
          <div className="deliverables-head">
            <FormField label="Montrer" htmlFor="deliverables-show">
              <select id="deliverables-show" value={show} onChange={(e) => setShow(e.target.value as Show)}>
                <option value="">Tous les livrables</option>
                {state.config && <option value="submitted">À valider</option>}
                <option value="late">En retard</option>
                {state.config && <option value="reserves">Avec réserves à lever</option>}
              </select>
            </FormField>
            <RegisterExportButton register="deliverables" project={ctx.project} />
          </div>
          {shown.length === 0 && <p className="muted">Aucun livrable dans ce cas.</p>}
          <div className="table-wrap" hidden={shown.length === 0}>
            <table className="table deliverables-table">
              <caption className="sr-only">Livrables du projet</caption>
              <thead>
                <tr>
                  <SortTh by={sort} id="ref">Livrable</SortTh>
                  <SortTh by={sort} id="due">Échéance</SortTh>
                  <SortTh by={sort} id="state">Statut</SortTh>
                  {withGestures && <th scope="col">Gestes</th>}
                </tr>
              </thead>
              <tbody>
                {sort.rows.map((row) => {
                  const cfg = deliverableConfigOf(state.config, row.typeKey);
                  const left = row.reserves.filter((r) => !r.done).length;
                  return (
                    <tr key={row.id} data-deliverable={row.ref} data-status={row.status}>
                      <td>
                        <button type="button" className="link-button" onClick={() => ctx.openItem(row.id)}>
                          <span className="ref">{row.ref}</span> {row.title}
                        </button>
                        <div className="deliverables-people">
                          {row.owner && <span>Responsable : {row.owner}</span>}
                          {row.acceptor && <span>Qui valide : {row.acceptor}</span>}
                        </div>
                        <Details ctx={ctx} row={row} cfg={cfg} />
                      </td>
                      <td>
                        {row.due ? formatDate(row.due) : <span className="muted">—</span>}
                        {row.late > 0 && <LateNote late={countLate(row.due!, toIsoDate(new Date()), row.owner)} />}
                      </td>
                      <td>
                        <Badge tone={TONES[row.status]}>{row.stateLabel}</Badge>
                        <div className="deliverables-signs">{left > 0 && <span className="deliverables-late">{plural(left, 'réserve à lever', 'réserves à lever')}</span>}</div>
                      </td>
                      {withGestures && (
                        <td>
                          <div className="deliverables-gestures">{gesturesOf(row)}</div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
      {answer && answering?.row && answering.item && answeringCfg && (
        <AnswerDialog
          ctx={ctx}
          row={answering.row}
          item={answering.item}
          cfg={answeringCfg}
          first={answer.kind}
          onClose={(saved) => {
            setAnswer(null);
            // Fermée sans rien enregistrer : la fenêtre rend elle-même le focus au bouton.
            if (saved) answer.end(true);
          }}
        />
      )}
    </section>
  );
}
