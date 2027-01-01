/**
 * Onglet de projet « Éléments supprimés » (A4, UC-37, UC-16 ; D-326) : éléments supprimés depuis leur fiche, avec « Ouvrir » (la fiche,
 * A5B) et « Restaurer » en un clic ; points d'avancement, sondages supprimés et pièces jointes retirées (`trash.list`), « Restaurer » (`trash.restore`).
 * « Supprimer définitivement » (une ligne, `trash.purge`) et « Vider la corbeille » (les objets affichés du projet, `trash.purge`) demandent une
 * confirmation qui dit ce qui est effacé et que le geste ne se défait pas.
 */
import { sortRows, type SortColumns } from '../../../core/domain/table-sort';
import { SortTh, useTableSort } from '../../components/table-sort/TableSort';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Item, Project } from '../../../core/contracts/entities';
import type { ProjectCopyState } from '../../../core/contracts/project-copy';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType } from '../../../core/domain/method-model';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { ensureLatest, loadGenerations } from '../../api/load-generations';
import { askConfirm } from '../../components/confirm-dialog';
import { focusLost } from '../../components/focus-back';
import { dropToastsAbout, useToast } from '../../components/toast';
import { timerWarning } from '../projects/time/StopTimer';
import { Button, EmptyState, ErrorBanner, Spinner, formatDateTime } from '../../components/ui';
import type { TrashEntry, TrashKind, TrashTarget } from '../../../core/trash';
import { useNavigation } from '../../shell/navigation';
import type { ProjectContext } from '../types';
import { RestoreItemButton, useRestoreItem } from './RestoreItemButton';
import {
  TRASH_SCOPE_NOTE,
  emptyConfirmMessage,
  filesLeftText,
  groupCount,
  groupTargets,
  groupTrash,
  purgeConfirmMessage,
  purgeFileMessage,
  restoreBlockedReason,
  PURGE_RIGHT_NOTE,
  TRASH_RIGHT_NOTE,
  trashEmptyText,
  trashSummary,
  type TrashGroup,
  type TrashScope,
} from './trash-model';
import './trash.css';
import './trash-purge.css';
import { ErasedCopiesNotice } from '../../components/erased-copies';
import { hasTeamRight } from '../../../core/domain/project-writable';
import { ELEMENT_RUBRICS } from '../../../core/team/rights/rubrics';

/** Ligne de la corbeille : un élément, ou un point, un sondage, une pièce jointe. */
type TrashLine = { item: Item; other?: undefined } | { item?: undefined; other: TrashEntry };
const NO_LINES: readonly TrashLine[] = [];
/** Ce que compare chaque titre (D-1544). */
const trashSorts = (typeLabel: (projectId: string, typeKey: string) => string): SortColumns<TrashLine> => ({
  name: { value: (l) => (l.item ? l.item.ref : (l.other.ref ?? l.other.title)) },
  type: { value: (l) => (l.item ? typeLabel(l.item.projectId, l.item.typeKey) : l.other.typeLabel) },
  deleted: { value: (l) => (l.item ? (l.item.deletedAt ?? l.item.updatedAt) : l.other.deletedAt), first: -1 },
});

/** Tableau (présentation seule, rendu statique testé) : une table par projet, une ligne par élément supprimé. */
export function TrashTable({
  groups,
  scope,
  typeLabel,
  busyId,
  onRestore,
  onOpen,
  onRestoreOther,
  onPurge,
  onEmpty,
}: {
  groups: TrashGroup[];
  scope: TrashScope;
  typeLabel: (projectId: string, typeKey: string) => string;
  busyId: string | null;
  onRestore: (item: Item, project: Project) => void;
  /** Ouvre la fiche de l'élément (A5B) ; absent : ni bouton « Ouvrir » ni repère de ligne, rendu inchangé. */
  onOpen?: ((item: Item, project: Project) => void) | undefined;
  /** Restaure un point d'avancement, un sondage ou une pièce jointe (`trash.restore`). */
  onRestoreOther?: ((entry: TrashEntry, project: Project) => void) | undefined;
  /** Suppression définitive d'une ligne (D-326) ; absent : aucun bouton. */
  onPurge?: ((target: TrashTarget, label: string, project: Project) => void) | undefined;
  /** Vidage de la corbeille d'un projet (D-326) ; absent : aucun bouton. */
  onEmpty?: ((group: TrashGroup) => void) | undefined;
}) {
  const sorts = useMemo(() => trashSorts(typeLabel), [typeLabel]);
  // Un seul tri pour tous les projets montrés ; chaque projet garde son tableau.
  const sort = useTableSort('trash', NO_LINES, sorts);
  const total = groups.reduce((n, g) => n + groupCount(g), 0);
  /** Restaurer demande la Suppression sur une rubrique au moins ; effacer pour de bon, sur toutes (D-535). */
  const mayRestore = (p: Project) => ELEMENT_RUBRICS.some((r) => hasTeamRight(p, r, 'delete'));
  const mayPurge = (p: Project) => ELEMENT_RUBRICS.every((r) => hasTeamRight(p, r, 'delete'));
  return (
    <div className="trash" data-testid="trash">
      <p className="muted small trash-scope">{TRASH_SCOPE_NOTE}</p>
      {total === 0 ? (
        <EmptyState title={trashEmptyText(scope)} />
      ) : (
        <>
          <p className="trash-summary" role="status">
            {trashSummary(total)}
          </p>
          {groups.map((g) => {
            const blocked = restoreBlockedReason(g.project) ?? (mayRestore(g.project) ? null : TRASH_RIGHT_NOTE);
            const purgeBlocked = blocked !== null || !mayPurge(g.project);
            const purgeButton = (target: TrashTarget, label: string) =>
              onPurge && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="link-button trash-purge"
                    aria-label={`Supprimer définitivement ${label}`}
                    disabled={purgeBlocked || busyId !== null}
                    title={blocked === null && purgeBlocked ? PURGE_RIGHT_NOTE : undefined}
                    onClick={() => onPurge(target, label, g.project)}
                  >
                    Supprimer définitivement
                  </button>
                </>
              );
            const otherRow = (o: TrashEntry) => (
                <tr key={`${o.kind}:${o.id}`} data-trash-kind={o.kind} data-trash-id={o.id}>
                  <td>{o.title}</td>
                  <td>{o.typeLabel}</td>
                  <td>
                    le {formatDateTime(o.deletedAt)} par {o.deletedBy}
                  </td>
                  <td className="trash-action">
                    {onRestoreOther && (
                      <Button size="sm" variant="secondary" disabled={blocked !== null || busyId !== null} aria-label={`Restaurer ${o.title}`} onClick={() => onRestoreOther(o, g.project)}>
                        {busyId === o.id ? 'Restauration…' : 'Restaurer'}
                      </Button>
                    )}
                    {purgeButton({ kind: o.kind, id: o.id }, o.title)}
                  </td>
                </tr>
            );
            return (
              <section key={g.project.id} className="trash-group" aria-label={scope === 'all' ? `Projet ${g.project.name}` : 'Éléments supprimés'}>
                {scope === 'all' && <h3 className="trash-project">{g.project.name}</h3>}
                {onEmpty && (
                  <div className="trash-empty-action">
                    <Button variant="danger" size="sm" disabled={purgeBlocked || busyId !== null} title={blocked === null && purgeBlocked ? PURGE_RIGHT_NOTE : undefined} onClick={() => onEmpty(g)} aria-label={`Vider la corbeille du projet ${g.project.name}`}>
                      Vider la corbeille
                    </Button>
                  </div>
                )}
                <div className="table-wrap">
                  <table aria-label={`Éléments supprimés du projet ${g.project.name}`} className="trash-table">
                    <thead>
                      <tr>
                        <SortTh by={sort} id="name">Élément</SortTh>
                        <SortTh by={sort} id="type">Type</SortTh>
                        <SortTh by={sort} id="deleted">Supprimé</SortTh>
                        <th scope="col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortRows([...g.items.map((item): TrashLine => ({ item })), ...(g.others ?? []).map((other): TrashLine => ({ other }))], sort.sorts, sort.columns).map(({ item: i, other: o }) => {
                        if (!i) return otherRow(o);
                        const reason = blocked;
                        const reasonId = `trash-reason-${i.id}`;
                        return (
                          <tr key={i.id} data-item-ref={i.ref} {...(onOpen ? { 'data-item-id': i.id } : {})}>
                            <td>
                              <span className="ref">{i.ref}</span> {i.title}
                            </td>
                            <td>{typeLabel(g.project.id, i.typeKey)}</td>
                            <td>
                              le {formatDateTime(i.deletedAt ?? i.updatedAt)} par {i.updatedBy}
                            </td>
                            <td className="trash-action">
                              {onOpen && (
                                <>
                                  <button type="button" className="link-button" aria-label={`Ouvrir ${i.ref}`} onClick={() => onOpen(i, g.project)}>
                                    Ouvrir
                                  </button>{' '}
                                </>
                              )}
                              <RestoreItemButton
                                item={i}
                                busy={busyId === i.id}
                                disabled={reason !== null}
                                {...(reason ? { describedBy: reasonId } : {})}
                                onRestore={() => onRestore(i, g.project)}
                              />
                              {purgeButton({ kind: 'item', id: i.id }, `${i.ref} ${i.title}`)}
                              {reason && (
                                <span id={reasonId} className="muted small trash-reason">
                                  {reason}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

interface Loaded {
  groups: TrashGroup[];
  defs: Record<string, MethodDefinition>;
  /** Fichiers effacés encore sur le disque (D-841). */
  filesLeft: number;
}

const generations = loadGenerations();

async function loadTrash(scope: TrashScope, ctx: ProjectContext): Promise<Loaded> {
  const isLatest = generations.start();
  const entries: { project: Project; items: Item[]; others: TrashEntry[] }[] = [];
  const defs: Record<string, MethodDefinition> = {};
  const readOne = async (project: Project, def: MethodDefinition | null) => {
    ensureLatest(isLatest);
    const resolved = def ?? (await call('projects.get', { id: project.id })).method.definition;
    ensureLatest(isLatest);
    const items = await call('items.list', { projectId: project.id, includeDeleted: true });
    const others = (await call('trash.list', { projectId: project.id })).filter((e) => e.kind !== 'item');
    defs[project.id] = resolved;
    entries.push({ project, items, others });
  };
  if (scope === 'project') {
    await readOne(ctx.project, ctx.method.definition);
  } else {
    const projects = await call('projects.list', {});
    ensureLatest(isLatest);
    for (const p of projects) if (!p.copy) await readOne(p, null);
  }
  const { count } = await call('trash.filesLeft', {});
  return { groups: groupTrash(entries), defs, filesLeft: count };
}

export function TrashPanel({ ctx }: { ctx: ProjectContext }) {
  const { navigate } = useNavigation();
  const [scope, setScope] = useState<TrashScope>('project');
  const heading = useRef<HTMLHeadingElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  // Relue après chaque écriture validée (`useQuery`) : une restauration faite dans la fiche retire la ligne affichée.
  const query = useQuery(() => loadTrash(scope, ctx), [scope, ctx.project.id]);
  const { busyId: restoringId, error, restore } = useRestoreItem(() => undefined);
  const toast = useToast();
  const [ownBusy, setOwnBusy] = useState<string | null>(null);
  const [ownError, setOwnError] = useState<ApiError | null>(null);
  // D-421 (SEC-N15) : instant du dernier effacement définitif, pour dire quelles sauvegardes en gardent une copie.
  const [erasedAt, setErasedAt] = useState<string | null>(null);
  const busyId = restoringId ?? ownBusy;
  /** Geste de la corbeille (restauration d'un point ou d'un sondage, suppression définitive) : occupé, erreur dite, liste relue. */
  const act = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setOwnBusy(key);
    setOwnError(null);
    try {
      await fn();
      toast.success(done);
    } catch (e) {
      setOwnError(toApiError(e));
    } finally {
      setOwnBusy(null);
      query.reload();
    }
  };
  const onRestoreOther = (entry: TrashEntry) =>
    void act(entry.id, () => call('trash.restore', { kind: entry.kind as Exclude<TrashKind, 'item'>, id: entry.id }), `« ${entry.title} » restauré`);
  const erase = async (projectId: string, targets: TrashTarget[]) => {
    await call('trash.purge', { projectId, targets });
    setErasedAt(new Date().toISOString());
    dropToastsAbout(targets.map((t) => t.id));
  };
  /** Sort des copies mises de côté, à dire avant ; illisible, l'erreur est montrée et rien n'est supprimé. */
  const confirmWithAside = async (projectId: string, ask: (aside: ProjectCopyState['aside']) => Promise<boolean>): Promise<boolean> => {
    try {
      return await ask((await call('projectcopy.state', { projectId })).aside);
    } catch (e) {
      setOwnError(toApiError(e));
      return false;
    }
  };
  const onPurge = async (target: TrashTarget, label: string, project: Project) => {
    const ok = await confirmWithAside(project.id, async (aside) => askConfirm({ title: 'Supprimer définitivement ?', message: (target.kind === 'file' ? purgeFileMessage(label, aside, project.teamRights !== undefined) : purgeConfirmMessage(label, aside, project.teamRights !== undefined)) + (await timerWarning({ itemIds: [target.id] })), confirmLabel: 'Supprimer définitivement', cancelLabel: 'Garder dans la corbeille' }));
    if (ok) await act(target.id, () => erase(project.id, [target]), `« ${label} » supprimé définitivement`);
  };
  const onEmpty = async (group: TrashGroup) => {
    const n = groupCount(group);
    const ok = await confirmWithAside(group.project.id, async (aside) => askConfirm({ title: 'Vider la corbeille ?', message: emptyConfirmMessage(n, group.project.name, aside, group.project.teamRights !== undefined) + (await timerWarning({ itemIds: group.items.map((i) => i.id) })), confirmLabel: 'Vider la corbeille', cancelLabel: 'Garder la corbeille' }));
    if (ok) await act(`empty:${group.project.id}`, () => erase(group.project.id, groupTargets(group)), 'Corbeille vidée');
  };
  const left = filesLeftText(query.data?.filesLeft ?? 0);
  const rows = () => Array.from(tableRef.current?.querySelectorAll<HTMLElement>('tr[data-item-id]') ?? []);
  // Ligne d'où la fiche a été ouverte : si sa restauration la fait disparaître, le focus passe à la ligne qui prend sa place.
  const opened = useRef<{ id: string; index: number } | null>(null);
  const watcher = useRef<MutationObserver | null>(null);

  const focusAfter = (index: number) => {
    // Le focus est rendu à la ligne qui prend la place de celle restaurée (sinon à l'en-tête de l'onglet).
    window.setTimeout(() => {
      const buttons = tableRef.current?.querySelectorAll<HTMLButtonElement>('button[aria-label^="Restaurer "]:not(:disabled)');
      const next = buttons && buttons.length > 0 ? buttons[Math.min(index, buttons.length - 1)] : undefined;
      (next ?? heading.current)?.focus();
    }, 150);
  };
  const focusRowAt = (index: number) => {
    const open = Array.from(tableRef.current?.querySelectorAll<HTMLButtonElement>('tr[data-item-id] button[aria-label^="Ouvrir "]') ?? []);
    (open.length > 0 ? open[Math.min(index, open.length - 1)] : heading.current)?.focus();
  };

  useEffect(() => {
    const from = opened.current;
    if (!from || !query.data || rows().some((r) => r.dataset['itemId'] === from.id)) return;
    opened.current = null;
    if (!document.querySelector('[role="dialog"]')) {
      if (focusLost()) focusRowAt(from.index);
      return;
    }
    // La fiche est encore ouverte : à sa fermeture (le dialogue quitte la page), si rien n'a repris le focus, il va à la ligne.
    watcher.current?.disconnect();
    const observer = new MutationObserver(() => {
      if (document.querySelector('[role="dialog"]')) return;
      observer.disconnect();
      watcher.current = null;
      window.setTimeout(() => focusLost() && focusRowAt(from.index), 0);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    watcher.current = observer;
  }, [query.data]);
  useEffect(() => () => watcher.current?.disconnect(), []);

  const onRestore = (item: Item, project: Project) => {
    opened.current = null;
    const index = rows().findIndex((r) => r.dataset['itemId'] === item.id);
    void restore(item, project).then(() => focusAfter(Math.max(index, 0)));
  };
  const onOpen = (item: Item, project: Project) => {
    if (project.id !== ctx.project.id) return navigate({ kind: 'project', projectId: project.id, itemId: item.id });
    opened.current = { id: item.id, index: Math.max(rows().findIndex((r) => r.dataset['itemId'] === item.id), 0) };
    ctx.openItem(item.id);
  };

  return (
    <div className="trash-panel">
      <h2 className="trash-heading sr-only" tabIndex={-1} ref={heading}>
        Éléments supprimés
      </h2>
      <div className="view-choice" role="group" aria-label="Portée de la liste">
        <Button variant="secondary" size="sm" aria-pressed={scope === 'project'} onClick={() => setScope('project')}>
          Ce projet
        </Button>
        <Button variant="secondary" size="sm" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
          Tous les projets
        </Button>
      </div>
      <ErrorBanner error={error} />
      <ErrorBanner error={ownError} />
      {erasedAt && <ErasedCopiesNotice key={erasedAt} at={erasedAt} onClose={() => setErasedAt(null)} />}
      {left && (
        <div className="banner banner-warning" role="status" data-trash-files-left>
          {left}
        </div>
      )}
      <ErrorBanner error={query.error} />
      {query.data === undefined && !query.error ? (
        <Spinner />
      ) : query.data ? (
        <>
          <div ref={tableRef}>
            <TrashTable
              groups={query.data.groups}
              scope={scope}
              typeLabel={(projectId, typeKey) => {
                const def = query.data?.defs[projectId];
                return (def && findType(def, typeKey)?.label) || typeKey;
              }}
              busyId={busyId}
              onRestore={onRestore}
              onOpen={onOpen}
              onRestoreOther={onRestoreOther}
              onPurge={(t, l, p) => void onPurge(t, l, p)}
              onEmpty={(g) => void onEmpty(g)}
            />
          </div>
        </>
      ) : null}
    </div>
  );
}
