/**
 * Onglet « Réserves et visites » (D-791, D-792 ; UC-16, UC-20) : qui doit lever quoi, où et pour quand, puis les visites et leurs comptes rendus.
 * Une réserve n'est levée que par le clic d'une personne.
 */
import { useMemo, useState } from 'react';
import type { FieldValues, Item } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { deliverableMove } from '../../../core/deliverables/follow-up';
import { isCoverImage } from '../../../core/domain/board-look';
import { toIsoDate } from '../../../core/domain/dates';
import { fileLinkId, fileLinkName } from '../../../core/domain/link-fields';
import { findType, findWorkflow } from '../../../core/domain/method-model';
import { itemRightNote, itemWritable } from '../../../core/domain/project-writable';
import type { SortColumns } from '../../../core/domain/table-sort';
import { CHAIN_LINK_KIND } from '../../../core/raid/treatments';
import { gridWords, readGrid, groupReserves, isPending, RESERVE_STATUS_TONES, RESERVE_STATUS_WORDS, resolveVisitsConfig, visitReport, visitsFigures, visitsOverview, type ReserveGrouping, type ReserveLine, type VisitLine, type VisitsConfig, type VisitsOverview } from '../../../core/visits';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { LateNote } from '../../components/overdue';
import { CoverImage } from '../../components/CoverImage';
import { formatDate } from '../../components/dates';
import { rowGestureFocus } from '../../components/gesture-focus';
import { MenuButton, type MenuEntry } from '../../components/Menu';
import { KeyFigures } from '../../components/KeyFigures';
import { useLateCount } from '../../components/late-days';
import { MoreHelp } from '../../components/MoreHelp';
import { PageActions } from '../../components/page-actions';
import { RegisterExportButton } from '../../components/print/RegisterExportButton';
import { MoreCards, MoreRow, useSliced } from '../../components/slice-row';
import { SpaceCard } from '../../components/SpaceCard';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { plural } from '../../components/text';
import { TwinCardsNotice } from '../../components/TwinCardsNotice';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Tabs } from '../../components/ui';
import type { ProjectContext } from '../types';
import { useRunner } from '../../components/use-runner';
import { GridDialog } from './GridDialog';
import { LiftDialog } from './LiftDialog';
import { PhoneDialog } from './PhoneDialog';
import { PhotosDialog } from './PhotosDialog';
import { PlanDialog } from './PlanDialog';
import { attachPhotos, PHOTO_FILTER } from './visit-photos';
import { VisitReportButton } from './VisitReportButton';

const VISIT_TONES: Record<VisitLine['status'], string> = { planned: 'info', done: 'success', dropped: 'neutral' };
/** Photos montrées dans une ligne ; les autres sont dans la fiche. */
const THUMBS = 3;
/** Ce que compare chaque titre (D-1543). Situation : ce qui bloque d'abord. Rangées par entreprise, lieu ou visite, les réserves se trient dans chaque groupe. */
const RESERVE_ORDER: readonly ReserveLine['status'][] = ['blocked', 'open', 'lifted', 'cancelled'];
const RESERVE_SORTS: SortColumns<ReserveLine> = {
  ref: { value: (x) => x.ref },
  who: { value: (x) => (x.company ? [x.company, x.owner ?? ''] : x.owner) },
  place: { value: (x) => x.place ?? (x.spot && x.planId ? `Sur le plan, page ${x.spot.page}` : null) },
  due: { value: (x) => x.due },
  status: { value: (x) => [RESERVE_ORDER.indexOf(x.status), x.lifted ?? ''] },
};
const VISIT_ORDER: readonly VisitLine['status'][] = ['planned', 'done', 'dropped'];
const VISIT_SORTS: SortColumns<VisitLine> = {
  ref: { value: (v) => v.ref },
  date: { value: (v) => v.date },
  place: { value: (v) => v.place },
  reserves: { value: (v) => [v.reserveIds.length, v.open], first: -1 },
  status: { value: (v) => [VISIT_ORDER.indexOf(v.status), v.stateLabel ?? ''] },
};
type Show = 'pending' | 'late' | 'all';

function useOverview(ctx: ProjectContext) {
  const def = ctx.method.definition;
  const projectId = ctx.project.id;
  const state = useMemo(() => resolveVisitsConfig(def), [def]);
  const today = toIsoDate(new Date());
  // Liens non lus : la personne et l'échéance portées par une action manquent, le reste se lit.
  const links = useQuery(() => call('links.list', { projectId, kind: CHAIN_LINK_KIND }), [projectId], (n) => n.some((x) => x.projectId === projectId));
  const overview = useMemo(() => (state.config ? visitsOverview(def, state.config, ctx.items, today, links.data ?? []) : null), [def, state, ctx.items, today, links.data]);
  return { state, today, overview };
}

/** Champs d'une réserve vue à cette visite : elle-même, et son lieu s'il s'écrit de la même façon des deux côtés. */
function seenAt(def: MethodDefinition, config: VisitsConfig, v: VisitLine): FieldValues {
  const { reserves: r, visits } = config;
  // Un lieu écrit en toutes lettres se reprend ; un lieu choisi dans une liste ou désigné n'a pas la même valeur dans l'autre type.
  const one = findType(def, r.typeKey)?.fields.find((f) => f.key === r.placeField);
  const other = findType(def, visits!.typeKey)?.fields.find((f) => f.key === visits!.placeField);
  return { ...(r.visitField ? { [r.visitField]: v.id } : {}), ...(one?.type === 'text' && other?.type === 'text' && v.place ? { [one.key]: v.place } : {}) };
}

/** Constats où une grille peut s'écrire : un texte de plusieurs lignes. */
const gridFieldOf = (def: MethodDefinition, config: VisitsConfig): string | null => {
  const v = config.visits;
  return v?.notesField && findType(def, v.typeKey)?.fields.find((f) => f.key === v.notesField)?.type === 'longtext' ? v.notesField : null;
};

type End = (saved: boolean) => void;
type Asked =
  | { kind: 'phone'; end: End }
  | { kind: 'spots'; preset?: FieldValues; end: End }
  | { kind: 'grid'; row: VisitLine; item: Item; end: End }
  | { kind: 'photos'; row: VisitLine; links: string[]; failed: string[]; unshown: string | null; placesRemoved: number; end: End }
  | { kind: 'lift'; row: ReserveLine; rev: number; to: string; comment: boolean; end: End }
  | { kind: 'plan'; row: ReserveLine; rev: number | null; end: End };

function Reserves({ ctx, rows, config, overview, by, today, onAsk }: { ctx: ProjectContext; rows: readonly ReserveLine[]; config: VisitsConfig; overview: VisitsOverview; by: ReserveGrouping; today: string; onAsk: (a: Asked) => void }) {
  const def = ctx.method.definition;
  const r = config.reserves;
  const countLate = useLateCount();
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const visits = new Map(overview.visits.map((v) => [v.id, v]));
  const writable = itemWritable(ctx.project, def, r.typeKey);
  const lifted = findWorkflow(def, r.typeKey)?.states.find((s) => s.category === 'done');
  const reserved = findWorkflow(def, r.typeKey)?.transitions?.some((t) => t.roles?.length || t.otherPerson);
  const sort = useTableSort(`reserves ${ctx.project.id}`, rows, RESERVE_SORTS);
  const groups = groupReserves(sort.rows, by, overview.visits);
  // Une seule limite pour tout le tableau : une limite par groupe laisserait passer des centaines de petits groupes.
  const cut = useSliced()(groups.flatMap((g) => g.rows), by);
  let room = cut.shown.length;
  const drawn = groups.flatMap((g) => {
    const lines = g.rows.slice(0, room);
    room -= lines.length;
    return lines.length > 0 ? [{ ...g, lines }] : [];
  });
  // Un seul paquet sans nom n'apprend rien : la liste se montre alors sans titre.
  const titled = by !== 'none' && groups.some((g) => g.name);
  const nameless = by === 'company' ? 'Sans entreprise' : by === 'place' ? 'Sans lieu' : 'Hors visite';
  const lift = (row: ReserveLine, button: HTMLElement) => {
    const item = items.get(row.id)!;
    // La date de levée est écrite par le même geste : une condition qui la demande est donc remplie.
    const move = deliverableMove(def, { ...item, fields: r.liftedField ? { ...item.fields, [r.liftedField]: today } : item.fields }, lifted!.key);
    // Une condition ou un passage réservé : la fiche le demande et le dit.
    if (move === 'sheet' || reserved) return ctx.openItem(row.id);
    onAsk({ kind: 'lift', row, rev: item.rev, to: lifted!.key, comment: move === 'comment', end: rowGestureFocus(button) });
  };
  return (
    <div className="table-wrap">
      <table className="table visits-table">
        <caption className="sr-only">Réserves du projet</caption>
        <thead>
          <tr>
            <SortTh by={sort} id="ref">Réserve</SortTh>
            <SortTh by={sort} id="who">Qui la lève</SortTh>
            <SortTh by={sort} id="place">Où</SortTh>
            <SortTh by={sort} id="due">Pour le</SortTh>
            <SortTh by={sort} id="status">Situation</SortTh>
            {(writable || r.planField) && <th scope="col">Gestes</th>}
          </tr>
        </thead>
        {drawn.map((g) => (
          <tbody key={g.name ?? ''}>
            {titled && (
              <tr className="visits-group">
                <th scope="rowgroup" colSpan={6}>
                  {g.name ?? nameless} <span className="muted">({plural(g.rows.length, 'réserve', 'réserves')})</span>
                </th>
              </tr>
            )}
            {g.lines.map((x) => {
              const visit = visits.get(x.visitId ?? '');
              const images = x.photos.filter((p) => isCoverImage(fileLinkName(p)));
              return (
                <tr key={x.id} data-reserve={x.ref} data-status={x.status}>
                  <td>
                    <button type="button" className="link-button" onClick={() => ctx.openItem(x.id)}>
                      <span className="ref">{x.ref}</span> {x.title}
                    </button>
                    {visit && by !== 'visit' && (
                      <div className="visits-note">
                        Vue à la visite {visit.ref}
                        {visit.date && ` du ${formatDate(visit.date)}`}
                      </div>
                    )}
                    {x.photos.length > 0 && (
                      <div className="visits-photos">
                        {images.slice(0, THUMBS).map((p) => (
                          <span key={p} className="visits-photo">
                            <CoverImage fileId={fileLinkId(p)} alt={`Photo de ${x.ref} : ${fileLinkName(p)}`} />
                          </span>
                        ))}
                        {x.photos.length > Math.min(images.length, THUMBS) && <span className="visits-note">{plural(x.photos.length, 'fichier', 'fichiers')}</span>}
                      </div>
                    )}
                  </td>
                  <td>
                    {x.company ?? (x.owner ? null : <span className="muted">Personne</span>)}
                    {x.owner && <div className={x.company ? 'visits-note' : undefined}>{x.company ? `Suivie par ${x.owner}` : x.owner}</div>}
                  </td>
                  <td>
                    {x.place ?? (x.spot ? null : <span className="muted">—</span>)}
                    {x.spot && x.planId && <div className={x.place ? 'visits-note' : undefined}>Sur le plan, page {x.spot.page}</div>}
                  </td>
                  <td>
                    {x.due ? formatDate(x.due) : <span className="muted">—</span>}
                    {x.late && <LateNote late={countLate(x.due!, today, x.owner)} />}
                    {x.action && (
                      <button type="button" className="link-button visits-note" onClick={() => ctx.openItem(x.action!.id)}>
                        D’après {x.action.ref}
                      </button>
                    )}
                  </td>
                  <td>
                    <Badge tone={RESERVE_STATUS_TONES[x.status]}>{RESERVE_STATUS_WORDS[x.status]}</Badge>
                    {x.lifted && <div className="visits-note">le {formatDate(x.lifted)}</div>}
                  </td>
                  {(writable || r.planField) && (
                    <td>
                      <div className="visits-gestures">
                        {writable && isPending(x) && lifted && (
                          <Button size="sm" aria-label={`Lever ${x.ref}`} onClick={(e) => lift(x, e.currentTarget)}>
                            Lever…
                          </Button>
                        )}
                        {r.planField && x.spot && x.planId && (
                          <Button size="sm" variant="ghost" aria-label={`Voir sur le plan : ${x.ref}`} onClick={(e) => onAsk({ kind: 'plan', row: x, rev: null, end: rowGestureFocus(e.currentTarget) })}>
                            Voir sur le plan
                          </Button>
                        )}
                        {r.planField && writable && isPending(x) && (
                          <Button size="sm" variant="ghost" aria-label={`${x.spot ? 'Déplacer' : 'Placer'} sur le plan : ${x.ref}`} onClick={(e) => onAsk({ kind: 'plan', row: x, rev: items.get(x.id)!.rev, end: rowGestureFocus(e.currentTarget) })}>
                            {x.spot ? 'Déplacer…' : 'Placer sur le plan…'}
                          </Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        ))}
        {cut.rest > 0 && (
          <tbody>
            <tr>
                  <td colSpan={6}>
                    <MoreCards slice={cut} what="réserves" rows="tr[data-reserve]" />
                  </td>
                </tr>
          </tbody>
        )}
      </table>
    </div>
  );
}

function Visits({ ctx, config, overview, onAsk }: { ctx: ProjectContext; config: VisitsConfig; overview: VisitsOverview; onAsk: (a: Asked) => void }) {
  const def = ctx.method.definition;
  const r = config.reserves;
  const addable = !!r.visitField && itemWritable(ctx.project, def, r.typeKey);
  const sort = useTableSort(`visits ${ctx.project.id}`, overview.visits, VISIT_SORTS);
  const rows = useSliced()(sort.rows);
  const items = useMemo(() => new Map(ctx.items.map((i) => [i.id, i])), [ctx.items]);
  const writable = itemWritable(ctx.project, def, config.visits!.typeKey);
  const gridField = gridFieldOf(def, config);
  const photosField = config.visits!.photosField;
  const { run, error, busy } = useRunner({ once: true });
  const [sending, setSending] = useState('');
  const addPhotos = (v: VisitLine, button: HTMLElement) => {
    const end = rowGestureFocus(button);
    void run(async () => {
      const { paths, left } = await call('shell.chooseFiles', { title: `Photos de ${v.ref}`, filters: PHOTO_FILTER });
      if (paths.length === 0) return;
      try {
        const done = await attachPhotos(call, v.id, photosField!, paths, (n) => setSending(`Ajout des photos de ${v.ref} : ${n + 1} sur ${paths.length}…`));
        onAsk({ kind: 'photos', row: v, ...done, failed: [...done.failed, ...(left > 0 ? [`${plural(left, 'photo', 'photos')} de plus : ${paths.length} au plus à la fois.`] : [])], end });
      } finally {
        setSending('');
      }
    });
  };
  return (
    <div className="table-wrap">
      <ErrorBanner error={error} title="Les photos n’ont pas été ajoutées." />
      <p className="small" role="status">
        {sending}
      </p>
      <table className="table visits-table">
        <caption className="sr-only">Visites du projet</caption>
        <thead>
          <tr>
            <SortTh by={sort} id="ref">Visite</SortTh>
            <SortTh by={sort} id="date">Date</SortTh>
            <SortTh by={sort} id="place">Lieu</SortTh>
            <SortTh by={sort} id="reserves">Réserves vues</SortTh>
            <SortTh by={sort} id="status">Situation</SortTh>
            <th scope="col">Gestes</th>
          </tr>
        </thead>
        <tbody>
          {rows.shown.map((v) => {
            const report = visitReport(overview, v.id)!;
            const item = items.get(v.id);
            const points = gridField ? readGrid(String(item?.fields[gridField] ?? '')).points : [];
            const open = v.status !== 'dropped';
            return (
              <tr key={v.id} data-visit={v.ref} data-status={v.status}>
                <td>
                  <button type="button" className="link-button" onClick={() => ctx.openItem(v.id)}>
                    <span className="ref">{v.ref}</span> {v.title}
                  </button>
                  {v.people && <div className="visits-note">{v.people}</div>}
                </td>
                <td>{v.date ? formatDate(v.date) : <span className="muted">—</span>}</td>
                <td>{v.place ?? <span className="muted">—</span>}</td>
                <td>
                  {v.reserveIds.length}
                  {v.reserveIds.length > 0 && <div className="visits-note">{v.open > 0 ? `dont ${v.open} à lever` : 'toutes levées'}</div>}
                  {points.length > 0 && (
                    <div className="visits-note" data-points>
                      {gridWords(points)}
                    </div>
                  )}
                </td>
                <td>
                  <Badge tone={VISIT_TONES[v.status]}>{v.stateLabel ?? 'Sans statut'}</Badge>
                </td>
                <td>
                  <div className="visits-gestures">
                    {addable && v.status !== 'dropped' && (
                      <Button size="sm" aria-label={`Noter une réserve vue à ${v.ref}`} onClick={() => ctx.createItem(r.typeKey, { fields: seenAt(def, config, v) })}>
                        Noter une réserve
                      </Button>
                    )}
                    {addable && open && r.planField && (
                      <Button size="sm" variant="ghost" aria-label={`Noter sur le plan des réserves vues à ${v.ref}`} onClick={(e) => onAsk({ kind: 'spots', preset: seenAt(def, config, v), end: rowGestureFocus(e.currentTarget) })}>
                        Noter sur le plan…
                      </Button>
                    )}
                    {writable && open && item && gridField && (
                      <Button size="sm" variant="ghost" aria-label={`Points à contrôler pour ${v.ref}`} onClick={(e) => onAsk({ kind: 'grid', row: v, item, end: rowGestureFocus(e.currentTarget) })}>
                        Points à contrôler…
                      </Button>
                    )}
                    {writable && open && photosField && (
                      <Button size="sm" variant="ghost" disabled={busy} aria-label={`Ajouter des photos à ${v.ref}`} onClick={(e) => addPhotos(v, e.currentTarget)}>
                        Ajouter des photos…
                      </Button>
                    )}
                    {v.status !== 'dropped' && <VisitReportButton project={ctx.project} report={report} />}
                  </div>
                </td>
              </tr>
            );
          })}
          <MoreRow slice={rows} what="visites" span={6} />
        </tbody>
      </table>
    </div>
  );
}

export function VisitsTab({ ctx }: { ctx: ProjectContext }) {
  const { state, today, overview: o } = useOverview(ctx);
  const [tab, setTab] = useState<'reserves' | 'visits'>('reserves');
  const [show, setShow] = useState<Show>('pending');
  const [by, setBy] = useState<ReserveGrouping>('company');
  const [asked, setAsked] = useState<Asked | null>(null);
  const config = state.config;
  if (!config || !o) {
    return (
      <div className="banner banner-error" role="alert">
        <strong>Réglage des réserves et des visites à corriger dans la méthode :</strong>
        <ul>
          {state.issues.map((i, n) => (
            <li key={n}>{i.message}</li>
          ))}
        </ul>
      </div>
    );
  }
  const def = ctx.method.definition;
  const { reserves: r, visits: v } = config;
  const newReserve = itemWritable(ctx.project, def, r.typeKey);
  const newVisit = v && itemWritable(ctx.project, def, v.typeKey);
  const groupings = [r.companyField && (['company', 'Entreprise'] as const), r.placeField && (['place', 'Lieu'] as const), r.visitField && (['visit', 'Visite'] as const), ['none', 'Une seule liste'] as const].filter((g) => !!g);
  const grouping = groupings.some(([key]) => key === by) ? by : groupings[0]![0];
  const rows = o.reserves.filter((x) => (show === 'all' ? true : show === 'late' ? x.late : isPending(x)));
  const total = o.reserves.length + o.visits.length;
  const name = (typeKey: string) => findType(def, typeKey)!.label;
  const close = (saved: boolean) => {
    setAsked(null);
    if (saved) asked?.end(true);
  };
  const reserves = (
    <>
      <div className="visits-head">
        <FormField label="Montrer" htmlFor="visits-show">
          <select id="visits-show" value={show} onChange={(e) => setShow(e.target.value as Show)}>
            <option value="pending">Réserves à lever</option>
            <option value="late">Réserves en retard</option>
            <option value="all">Toutes les réserves</option>
          </select>
        </FormField>
        {groupings.length > 1 && (
          <FormField label="Ranger par" htmlFor="visits-by">
            <select id="visits-by" value={grouping} onChange={(e) => setBy(e.target.value as ReserveGrouping)}>
              {groupings.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </FormField>
        )}
      </div>
      {rows.length === 0 ? <p className="muted">{o.reserves.length === 0 ? 'Aucune réserve notée.' : show === 'late' ? 'Aucune réserve en retard.' : 'Toutes les réserves sont levées.'}</p> : <Reserves ctx={ctx} rows={rows} config={config} overview={o} by={grouping} today={today} onAsk={setAsked} />}
    </>
  );
  /** Autres façons de noter une réserve : sous un seul bouton, pour garder les gestes principaux sur la ligne du titre (UXE-20). */
  const others: MenuEntry[] = [];
  const askFrom = (kind: 'spots' | 'phone') => () => setAsked({ kind, end: rowGestureFocus(document.activeElement as HTMLElement) });
  if (newReserve && r.planField) others.push({ key: 'plan', label: 'Noter sur le plan…', onSelect: askFrom('spots') });
  if (newReserve && newVisit && r.visitField) others.push({ key: 'phone', label: 'Noter avec un téléphone…', onSelect: askFrom('phone') });
  return (
    <section className="visits-tab" aria-labelledby="visits-title">
      <h2 id="visits-title" className="sr-only">
        Réserves et visites
      </h2>
      <PageActions>
        {newReserve && (
          <Button variant="primary" data-shortcut="new" onClick={() => ctx.createItem(r.typeKey)}>
            + {name(r.typeKey)}
          </Button>
        )}
        {newVisit && (
          <Button variant={newReserve ? 'secondary' : 'primary'} onClick={() => ctx.createItem(v.typeKey)}>
            + {name(v.typeKey)}
          </Button>
        )}
        {others.length > 1 ? <MenuButton label="Noter autrement" entries={others} testId="visits-other-ways" /> : others.map((o) => <Button key={o.key} onClick={o.onSelect}>{o.label}</Button>)}
        {total > 0 && <RegisterExportButton register="visits" project={ctx.project} />}
      </PageActions>
      <MoreHelp lead="Chaque réserve dit qui doit la lever, où elle est et pour quand.">
        <p>
          « Noter sur le plan… » note les réserves d’un clic, l’une après l’autre. Les photos d’une réserve s’ajoutent dans sa fiche ; celles d’une visite, en une fois. Une réserve sans personne ni échéance prend celles de l’action qui la lève. « Compte rendu… »
          écrit une visite, avec ses réserves et leurs photos.
        </p>
      </MoreHelp>
      {newReserve && (
        <TwinCardsNotice
          module="visits"
          project={ctx.project}
          items={ctx.items}
          nameOf={(i) => i.title}
          lead={(n) => plural(n, 'réserve ou visite est notée deux fois', 'réserves ou visites sont notées deux fois')}
          whyNot={(i) => itemRightNote(ctx.project, def, i.typeKey, 'delete')}
          openItem={ctx.openItem}
        />
      )}
      {total === 0 ? (
        <EmptyState title={v ? 'Aucune réserve ni visite dans ce projet.' : 'Aucune réserve dans ce projet.'}>Notez ce qui reste à corriger, et qui doit le faire.</EmptyState>
      ) : (
        <>
          <KeyFigures figures={visitsFigures(o)} label="Réserves en bref" testId="reserves" />
          {v ? (
            <Tabs
              tabs={[
                { key: 'reserves', label: `Réserves (${o.reserves.length})` },
                { key: 'visits', label: `Visites (${o.visits.length})` },
              ]}
              active={tab}
              onChange={setTab}
              label="Réserves ou visites"
            >
              {tab === 'reserves' ? reserves : o.visits.length === 0 ? <p className="muted">Aucune visite notée.</p> : <Visits ctx={ctx} config={config} overview={o} onAsk={setAsked} />}
            </Tabs>
          ) : (
            reserves
          )}
        </>
      )}
      {asked?.kind === 'lift' && <LiftDialog row={asked.row} rev={asked.rev} to={asked.to} commentRequired={asked.comment} config={r} today={today} seenOn={o.visits.find((x) => x.id === asked.row.visitId)?.date ?? null} onClose={close} />}
      {asked?.kind === 'phone' && <PhoneDialog projectId={ctx.project.id} projectName={ctx.project.name} definition={def} openItem={ctx.openItem} visits={o.visits.filter((x) => x.status !== 'dropped')} pending={o.reserves.filter(isPending).length} onClose={() => close(true)} />}
      {asked?.kind === 'spots' && <PlanDialog ctx={ctx} config={r} rows={o.reserves} reserve={null} rev={null} preset={asked.preset} onClose={close} />}
      {asked?.kind === 'grid' && (
        <GridDialog
          visit={asked.row}
          item={asked.item}
          notesField={gridFieldOf(def, config)!}
          models={o.visits.flatMap((x) => {
            const points = x.id === asked.row.id ? [] : readGrid(String(ctx.items.find((i) => i.id === x.id)?.fields[gridFieldOf(def, config)!] ?? '')).points;
            return points.length > 0 ? [{ label: `${x.ref} ${x.title}`, points }] : [];
          })}
          reserve={newReserve && r.visitField ? { typeKey: r.typeKey, fields: seenAt(def, config, asked.row), titles: o.reserves.filter((x) => x.visitId === asked.row.id).map((x) => x.title) } : null}
          onClose={close}
        />
      )}
      {asked?.kind === 'photos' && (
        <PhotosDialog
          visit={asked.row}
          links={asked.links}
          failed={asked.failed}
          unshown={asked.unshown}
          placesRemoved={asked.placesRemoved}
          reserves={newReserve && r.visitField && r.photosField ? { projectId: ctx.project.id, visitId: asked.row.id, visitField: v!.photosField!, typeKey: r.typeKey, photosField: r.photosField, fields: seenAt(def, config, asked.row) } : null}
          onClose={close}
        />
      )}
      {asked?.kind === 'plan' && <PlanDialog ctx={ctx} config={r} rows={o.reserves} reserve={asked.row} rev={asked.rev} onClose={close} />}
    </section>
  );
}

/** Encart du tableau de bord : les chiffres de l'onglet, puis les réserves en retard et bloquantes. */
export function VisitsCard({ ctx }: { ctx: ProjectContext }) {
  const { overview: o } = useOverview(ctx);
  const who = (r: ReserveLine) => r.company ?? r.owner;
  const lines = o
    ? [
        ...o.reserves.filter((r) => r.late).map((r) => ({ id: r.id, text: `${r.title} : en retard${who(r) ? `, ${who(r)}` : ''} (${formatDate(r.due!)})` })),
        ...o.reserves.filter((r) => !r.late && r.status === 'blocked').map((r) => ({ id: r.id, text: `${r.title} : bloquante${who(r) ? `, ${who(r)}` : ''}`, danger: true })),
      ]
    : [];
  return (
    <SpaceCard
      title="Réserves et visites"
      testId="reserves"
      figures={o ? visitsFigures(o) : []}
      lines={lines}
      nothing={!!o && o.reserves.length + o.visits.length === 0}
      empty={o ? 'Aucune réserve en retard ni bloquante.' : 'Réglage de la méthode à corriger dans le Studio.'}
      more="Voir les réserves et les visites"
      onOpen={ctx.openItem}
      onMore={() => ctx.showTab('visits')}
    />
  );
}
