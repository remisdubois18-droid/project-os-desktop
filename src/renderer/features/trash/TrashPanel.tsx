/**
 * Onglet de projet « Éléments supprimés » (A4, UC-37, UC-16 ; D-326) : éléments supprimés depuis leur fiche, avec « Ouvrir » (la fiche,
 * A5B) et « Restaurer » en un clic ; points d'avancement et sondages supprimés (`trash.list`), « Restaurer » (`trash.restore`).
 * « Supprimer définitivement » (une ligne, `trash.purge`) et « Vider la corbeille » (les objets affichés du projet, `trash.purge`) demandent une
 * confirmation qui dit ce qui est effacé et que le geste ne se défait pas. Droits lus sans trace (`readProjectRights`) : aucun appel
 * refusé n'est inscrit au Journal par l'ouverture de l'onglet.
 */
import { useEffect, useRef, useState } from 'react';
import type { Item, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { findType } from '../../../core/domain/method-model';
import { call, callFor, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { callIfAllowed, readProjectRights, loadGenerations } from '../../components/permissions';
import { askConfirm } from '../../components/confirm-dialog';
import { useToast } from '../../components/toast';
import { Button, EmptyState, ErrorBanner, Spinner, formatDateTime } from '../../components/ui';
import type { TrashEntry, TrashTarget } from '../../../core/trash';
import { useNavigation } from '../../shell/navigation';
import type { ProjectContext } from '../types';
import { RestoreItemButton, useRestoreItem } from './RestoreItemButton';
import {
  NO_RESTORE_RIGHT,
  TRASH_SCOPE_NOTE,
  emptyConfirmMessage,
  groupCount,
  groupTargets,
  groupTrash,
  purgeConfirmMessage,
  restoreBlockedReason,
  trashEmptyText,
  trashSummary,
  type TrashGroup,
  type TrashScope,
} from './trash-model';
import './trash.css';
import './trash-purge.css';
import { ErasedCopiesNotice } from '../../components/erased-copies';

type RightOf = boolean | ((projectId: string) => boolean);

/** Tableau (présentation seule, rendu statique testé) : une table par projet, une ligne par élément supprimé. */
export function TrashTable({
  groups,
  scope,
  typeLabel,
  canRestore,
  busyId,
  onRestore,
  onOpen,
  onRestoreOther,
  onPurge,
  onEmpty,
  canPurge,
}: {
  groups: TrashGroup[];
  scope: TrashScope;
  typeLabel: (projectId: string, typeKey: string) => string;
  canRestore: RightOf;
  busyId: string | null;
  onRestore: (item: Item, project: Project) => void;
  /** Ouvre la fiche de l'élément (A5B) ; absent : ni bouton « Ouvrir » ni repère de ligne, rendu inchangé. */
  onOpen?: ((item: Item, project: Project) => void) | undefined;
  /** Restaure un point d'avancement ou un sondage (`trash.restore`). */
  onRestoreOther?: ((entry: TrashEntry, project: Project) => void) | undefined;
  /** Suppression définitive d'une ligne (D-326) ; absent : aucun bouton. */
  onPurge?: ((target: TrashTarget, label: string, project: Project) => void) | undefined;
  /** Vidage de la corbeille d'un projet (D-326) ; absent : aucun bouton. */
  onEmpty?: ((group: TrashGroup) => void) | undefined;
  /** Droit de supprimer définitivement (`trash.purge`) ; absent : celui de restaurer. */
  canPurge?: RightOf | undefined;
}) {
  const allowed = (projectId: string) => (typeof canRestore === 'function' ? canRestore(projectId) : canRestore);
  const purgeAllowed = (projectId: string) => (canPurge === undefined ? allowed(projectId) : typeof canPurge === 'function' ? canPurge(projectId) : canPurge);
  const total = groups.reduce((n, g) => n + groupCount(g), 0);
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
            const blocked = restoreBlockedReason(g.project);
            const noRight = !allowed(g.project.id);
            const noPurge = !purgeAllowed(g.project.id) || blocked !== null;
            const purgeButton = (target: TrashTarget, label: string) =>
              onPurge && (
                <>
                  {' '}
                  <button
                    type="button"
                    className="link-button trash-purge"
                    aria-label={`Supprimer définitivement ${label}`}
                    disabled={noPurge || busyId !== null}
                    onClick={() => onPurge(target, label, g.project)}
                  >
                    Supprimer définitivement
                  </button>
                </>
              );
            return (
              <section key={g.project.id} className="trash-group" aria-label={scope === 'all' ? `Projet ${g.project.name}` : 'Éléments supprimés'}>
                {scope === 'all' && <h3 className="trash-project">{g.project.name}</h3>}
                {noRight && <p className="muted small">{NO_RESTORE_RIGHT}</p>}
                {onEmpty && (
                  <div className="trash-empty-action">
                    <Button variant="danger" size="sm" disabled={noPurge || busyId !== null} onClick={() => onEmpty(g)} aria-label={`Vider la corbeille du projet ${g.project.name}`}>
                      Vider la corbeille
                    </Button>
                  </div>
                )}
                <div className="table-wrap">
                  <table className="trash-table">
                    <thead>
                      <tr>
                        <th scope="col">Élément</th>
                        <th scope="col">Type</th>
                        <th scope="col">Supprimé</th>
                        <th scope="col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.items.map((i) => {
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
                                disabled={noRight || reason !== null}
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
                      {(g.others ?? []).map((o) => (
                        <tr key={`${o.kind}:${o.id}`} data-trash-kind={o.kind} data-trash-id={o.id}>
                          <td>{o.title}</td>
                          <td>{o.typeLabel}</td>
                          <td>
                            le {formatDateTime(o.deletedAt)} par {o.deletedBy}
                          </td>
                          <td className="trash-action">
                            {onRestoreOther && (
                              <Button size="sm" variant="secondary" disabled={noRight || blocked !== null || busyId !== null} aria-label={`Restaurer ${o.title}`} onClick={() => onRestoreOther(o, g.project)}>
                                {busyId === o.id ? 'Restauration…' : 'Restaurer'}
                              </Button>
                            )}
                            {purgeButton({ kind: o.kind, id: o.id }, o.title)}
                          </td>
                        </tr>
                      ))}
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
  restorable: Record<string, boolean>;
  purgeable: Record<string, boolean>;
  /** Projets dont la corbeille n'a pas pu être lue (droit partiel ou absent) : dits, jamais « vide ». */
  unreadable: number;
}

const generations = loadGenerations();

async function loadTrash(scope: TrashScope, ctx: ProjectContext): Promise<Loaded> {
  const isLatest = generations.start();
  const rights = await readProjectRights(['projects.get', 'projects.list', 'items.list', 'items.restore', 'trash.list', 'trash.purge'], isLatest);
  const entries: { project: Project; items: Item[]; others: TrashEntry[] }[] = [];
  const defs: Record<string, MethodDefinition> = {};
  const restorable: Record<string, boolean> = {};
  const purgeable: Record<string, boolean> = {};
  let unreadable = 0;
  const readOne = async (project: Project, def: MethodDefinition | null) => {
    const can = await rights.forProject(project.id, project.copy === true);
    if (!can('items.list') || (def === null && !can('projects.get'))) {
      unreadable++;
      return;
    }
    rights.ensureCurrent();
    const resolved = def ?? (await callFor(rights.account, 'projects.get', { id: project.id })).method.definition;
    rights.ensureCurrent();
    const items = await callFor(rights.account, 'items.list', { projectId: project.id, includeDeleted: true });
    const others = can('trash.list') ? (await callFor(rights.account, 'trash.list', { projectId: project.id })).filter((e) => e.kind !== 'item') : [];
    defs[project.id] = resolved;
    restorable[project.id] = can('items.restore');
    purgeable[project.id] = can('trash.purge');
    entries.push({ project, items, others });
  };
  if (scope === 'project') {
    await readOne(ctx.project, ctx.method.definition);
  } else {
    const projects = await callIfAllowed('projects.list', {});
    rights.ensureCurrent();
    if (projects === null) unreadable++;
    for (const p of projects ?? []) if (!p.copy) await readOne(p, null);
  }
  return { groups: groupTrash(entries), defs, restorable, purgeable, unreadable };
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
    void act(entry.id, () => call('trash.restore', { kind: entry.kind as 'report' | 'survey', id: entry.id }), `« ${entry.title} » restauré`);
  const onPurge = async (target: TrashTarget, label: string, project: Project) => {
    const ok = await askConfirm({ title: 'Supprimer définitivement ?', message: purgeConfirmMessage(label), confirmLabel: 'Supprimer définitivement', cancelLabel: 'Garder dans la corbeille' });
    if (ok) await act(target.id, async () => (await call('trash.purge', { projectId: project.id, targets: [target] }), setErasedAt(new Date().toISOString())), `« ${label} » supprimé définitivement`);
  };
  const onEmpty = async (group: TrashGroup) => {
    const n = groupCount(group);
    const ok = await askConfirm({ title: 'Vider la corbeille ?', message: emptyConfirmMessage(n, group.project.name), confirmLabel: 'Vider la corbeille', cancelLabel: 'Garder la corbeille' });
    if (ok) await act(`empty:${group.project.id}`, async () => (await call('trash.purge', { projectId: group.project.id, targets: groupTargets(group) }), setErasedAt(new Date().toISOString())), 'Corbeille vidée');
  };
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
  const lost = () => !document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected;

  useEffect(() => {
    const from = opened.current;
    if (!from || !query.data || rows().some((r) => r.dataset['itemId'] === from.id)) return;
    opened.current = null;
    if (!document.querySelector('[role="dialog"]')) {
      if (lost()) focusRowAt(from.index);
      return;
    }
    // La fiche est encore ouverte : à sa fermeture (le dialogue quitte la page), si rien n'a repris le focus, il va à la ligne.
    watcher.current?.disconnect();
    const observer = new MutationObserver(() => {
      if (document.querySelector('[role="dialog"]')) return;
      observer.disconnect();
      watcher.current = null;
      window.setTimeout(() => lost() && focusRowAt(from.index), 0);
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
      <h2 className="trash-heading" tabIndex={-1} ref={heading}>
        Éléments supprimés
      </h2>
      <div className="trash-scope-switch" role="group" aria-label="Portée de la liste">
        <Button variant={scope === 'project' ? 'primary' : 'secondary'} size="sm" aria-pressed={scope === 'project'} onClick={() => setScope('project')}>
          Ce projet
        </Button>
        <Button variant={scope === 'all' ? 'primary' : 'secondary'} size="sm" aria-pressed={scope === 'all'} onClick={() => setScope('all')}>
          Tous les projets
        </Button>
      </div>
      <ErrorBanner error={error} />
      <ErrorBanner error={ownError} />
      {erasedAt && <ErasedCopiesNotice key={erasedAt} at={erasedAt} onClose={() => setErasedAt(null)} />}
      <ErrorBanner error={query.error} />
      {query.data === undefined && !query.error ? (
        <Spinner />
      ) : query.data ? (
        <>
          {query.data.unreadable > 0 && (
            <div className="banner banner-info" role="status" data-testid="trash-partial">
              {scope === 'project'
                ? 'Votre compte ne lit pas les éléments supprimés de ce projet.'
                : `Votre compte ne lit pas les éléments supprimés de ${query.data.unreadable > 1 ? `${query.data.unreadable} projets` : '1 projet'}.`}
            </div>
          )}
          <div ref={tableRef}>
            {(query.data.groups.length > 0 || query.data.unreadable === 0) && (
              <TrashTable
                groups={query.data.groups}
                scope={scope}
                typeLabel={(projectId, typeKey) => {
                  const def = query.data?.defs[projectId];
                  return (def && findType(def, typeKey)?.label) || typeKey;
                }}
                canRestore={(projectId) => query.data?.restorable[projectId] === true}
                canPurge={(projectId) => query.data?.purgeable[projectId] === true}
                busyId={busyId}
                onRestore={onRestore}
                onOpen={onOpen}
                onRestoreOther={onRestoreOther}
                onPurge={(t, l, p) => void onPurge(t, l, p)}
                onEmpty={(g) => void onEmpty(g)}
              />
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
