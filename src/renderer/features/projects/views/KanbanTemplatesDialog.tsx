/**
 * Fenêtre « Modèles de carte… » (T5b, UC-16, UC-37) : la liste des modèles du projet, « Archiver », la section « Modèles archivés » avec
 * « Restaurer ». États : chargement, échec, vide, lecture seule (sans bouton). Un modèle ne se modifie pas et ne se supprime jamais.
 * Affichage seul : l'écran décide et appelle l'API. Titres affichés par React sans interprétation. Focus : à l'ouverture dans la fenêtre,
 * à la fermeture sur l'entrée de menu qui l'a ouverte (par `Modal`) ; après un archivage ou une restauration, sur le bouton de la ligne
 * suivante, sinon de la précédente, sinon sur le titre de la liste.
 */
import { useRef, useState } from 'react';
import type { BoardTemplateRecord } from '../../../../core/contracts/api/boards';
import type { Item, Project } from '../../../../core/contracts/entities';
import { hasItemRight, itemRightNote } from '../../../../core/domain/project-writable';
import type { MethodDefinition, ViewDef } from '../../../../core/contracts/method';
import { findType } from '../../../../core/domain/method-model';
import { Button, Modal } from '../../../components/ui';
import { call, runAtomically, toApiError, withBatch, type Atomic } from '../../../api/client';
import { boardLabelOf } from '../../../../core/domain/project-boards';
import { runTemplateCard, type CopyCall } from './card-copy-run';
import { KanbanFromTemplateDialog, type FromTemplateOutcome } from './KanbanFromTemplateDialog';
import type { TemplatesState } from './use-templates-state';
import {
  fromTemplateDone,
  fromTemplateEntriesFailed,
  fromTemplateFailed,
  fromTemplateHidden,
  fromTemplateMissingLabels,
  fromTemplatePlaceFailed,
  TEMPLATE_ARCHIVE,
  TEMPLATE_HELP,
  TEMPLATE_NO_EDIT,
  TEMPLATE_RESTORE,
  TEMPLATE_UNUSABLE,
  TEMPLATES_ACTIVE,
  TEMPLATES_ARCHIVED,
  TEMPLATES_ARCHIVED_NONE,
  TEMPLATES_CLOSE,
  TEMPLATES_FAILED,
  TEMPLATES_LOADING,
  TEMPLATES_NONE,
  TEMPLATES_READ_ONLY,
  TEMPLATES_TITLE,
  templateArchiveName,
  templateArchived,
  templateChangeFailed,
  templateRestoreName,
  templateRestored,
  templateSummary,
} from './kanban-template-messages';

export interface KanbanTemplatesDialogProps {
  templates: BoardTemplateRecord[] | null;
  loading: boolean;
  failed: boolean;
  /** Archiver et restaurer permis (projet actif) ; sinon la liste se lit seulement. */
  canManage: boolean;
  /** Pourquoi archiver ou restaurer un modèle de ce type est grisé dans un projet partagé (D-535). */
  manageNote?: (typeKey: string) => string | null;
  typeLabel: (typeKey: string) => string;
  onArchive: (t: BoardTemplateRecord) => Promise<void>;
  onRestore: (t: BoardTemplateRecord) => Promise<void>;
  onClose: () => void;
}

export function KanbanTemplatesDialog({ templates, loading, failed, canManage, manageNote, typeLabel, onArchive, onRestore, onClose }: KanbanTemplatesDialogProps) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const top = useRef<HTMLHeadingElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const active = (templates ?? []).filter((t) => t.archivedAt === null);
  const archived = (templates ?? []).filter((t) => t.archivedAt !== null);

  const act = async (t: BoardTemplateRecord, list: BoardTemplateRecord[], restore: boolean) => {
    const at = list.findIndex((x) => x.id === t.id);
    const next = list[at + 1] ?? list[at - 1];
    setBusy(t.id);
    try {
      await (restore ? onRestore(t) : onArchive(t));
      setMessage(restore ? templateRestored(t.title) : templateArchived(t.title));
      // La ligne disparaît de sa section : le focus passe à la ligne voisine, sinon au titre de la fenêtre.
      window.setTimeout(() => {
        const button = next ? root.current?.querySelector<HTMLElement>(`[data-template-id="${next.id}"] button`) : null;
        (button ?? top.current)?.focus();
      }, 50);
    } catch (e) {
      setMessage(templateChangeFailed(toApiError(e).message));
    } finally {
      setBusy(null);
    }
  };

  const row = (t: BoardTemplateRecord, list: BoardTemplateRecord[], restore: boolean) => (
    <li key={t.id} data-template-id={t.id} data-testid="template-row">
      <span className="kanban-template-title">{t.title}</span>
      <span className="small muted"> {t.usable ? templateSummary(typeLabel(t.typeKey), t.entries.length, t.labelNames.length) : TEMPLATE_UNUSABLE}</span>
      {canManage && (
        <Button size="sm" title={manageNote?.(t.typeKey) ?? undefined} disabled={busy === t.id || !!manageNote?.(t.typeKey)} aria-label={restore ? templateRestoreName(t.title) : templateArchiveName(t.title)} onClick={() => void act(t, list, restore)} data-testid={restore ? 'template-restore' : 'template-archive'}>
          {restore ? TEMPLATE_RESTORE : TEMPLATE_ARCHIVE}
        </Button>
      )}
    </li>
  );

  return (
    <Modal
      title={TEMPLATES_TITLE}
      onClose={onClose}
      footer={
        <Button variant="primary" onClick={onClose} data-testid="templates-close">
          {TEMPLATES_CLOSE}
        </Button>
      }
    >
      <div className="kanban-templates" data-testid="templates-dialog" ref={root}>
        <p className="small muted">{TEMPLATE_HELP}</p>
        <p className="small muted">{TEMPLATE_NO_EDIT}</p>
        {!canManage && !loading && !failed && (
          <p className="small" data-testid="templates-readonly">
            {TEMPLATES_READ_ONLY}
          </p>
        )}
        {loading && <p role="status">{TEMPLATES_LOADING}</p>}
        {failed && (
          <p role="alert" data-testid="templates-failed">
            {TEMPLATES_FAILED}
          </p>
        )}
        {!loading && !failed && templates !== null && (
          <>
            <h3 tabIndex={-1} ref={top}>
              {TEMPLATES_ACTIVE}
            </h3>
            {active.length === 0 ? <p data-testid="templates-empty">{TEMPLATES_NONE}</p> : <ul className="kanban-template-list">{active.map((t) => row(t, active, false))}</ul>}
            <h3>{TEMPLATES_ARCHIVED}</h3>
            {archived.length === 0 ? <p className="small muted">{TEMPLATES_ARCHIVED_NONE}</p> : <ul className="kanban-template-list" data-testid="templates-archived">{archived.map((t) => row(t, archived, true))}</ul>}
          </>
        )}
        <div role="status" aria-live="polite" data-testid="templates-status">
          {message}
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------------------------------------ Couche du tableau */

export type TemplateLayerOpen = { kind: 'list' } | { kind: 'create'; columnKey: string } | null;

export interface KanbanTemplateLayerProps {
  open: TemplateLayerOpen;
  onClose: () => void;
  state: TemplatesState;
  def: MethodDefinition;
  view: ViewDef;
  projectId: string;
  project: Pick<Project, 'teamRights'>;
  /** Lecture seule du tableau (projet clos, archivé, repli) : la liste se lit, rien ne s'écrit. */
  locked: boolean;
  /** Colonne visée par « Ajouter une carte depuis un modèle… » : son nom, si c'est celle qui reçoit les cartes nouvelles, et sa phrase de limite. */
  columnInfo: (columnKey: string) => { label: string; first: boolean; limitNote: string | null } | null;
  /** Le filtre actif masque-t-il cette carte ? */
  hiddenByFilter: (item: Item) => boolean;
}

/** Fenêtres des modèles de carte du tableau : la liste, et « Ajouter une carte depuis un modèle… ». Les noms de type viennent de la méthode. */
export function KanbanTemplateLayer({ open, onClose, state, def, view, projectId, project, locked, columnInfo, hiddenByFilter }: KanbanTemplateLayerProps) {
  const typeLabel = (key: string): string => findType(def, key)?.label ?? key;
  const hasSteps = (key: string): boolean => !!findType(def, key)?.workflow;
  if (open === null) return null;
  if (open.kind === 'list') {
    return (
      <KanbanTemplatesDialog
        templates={state.templates}
        loading={state.loading}
        failed={state.failed}
        canManage={!locked}
        manageNote={(typeKey) => itemRightNote(project, def, typeKey, 'delete')}
        typeLabel={typeLabel}
        onArchive={(t) => state.archive(t)}
        onRestore={(t) => state.restore(t)}
        onClose={onClose}
      />
    );
  }
  const info = columnInfo(open.columnKey);
  if (!info) return null;
  const usable = (state.templates ?? []).filter((t) => t.archivedAt === null && t.usable && view.typeKeys.includes(t.typeKey) && hasItemRight(project, def, t.typeKey));
  const create = async (t: BoardTemplateRecord, title: string): Promise<FromTemplateOutcome> => {
    // Lot (DATA-01, D-314) : la carte, ses étiquettes et ses cases vont ensemble ; un refus en cours n'écrit rien (un rangement manqué la laisse
    // où arrivent les cartes nouvelles, et c'est dit).
    const { result: r, rolledBack } = await runAtomically(
      withBatch as unknown as Atomic<CopyCall>,
      call as unknown as CopyCall,
      (c) => runTemplateCard(
        c,
        projectId,
        { typeKey: t.typeKey, fields: t.fields, labelNames: t.labelNames, entries: t.entries },
        title,
        { viewKey: view.key, columnId: info.first ? null : open.columnKey, labelId: boardLabelOf(view) },
      ),
      (res) => !!res.item && res.failures.every((f) => f.stage === 'place'),
    );
    const sentences: string[] = [];
    if (!r.item || rolledBack) {
      sentences.push(fromTemplateFailed((r.failures.find((f) => f.stage !== 'place') ?? r.failures[0])?.message ?? 'échec inattendu'));
      return { sentences, created: false };
    }
    sentences.push(fromTemplateDone(r.item.ref));
    const place = r.failures.find((f) => f.stage === 'place');
    if (place) sentences.push(fromTemplatePlaceFailed(info.label, place.message));
    if (r.missingLabels.length > 0) sentences.push(fromTemplateMissingLabels(r.missingLabels));
    const labelsFailed = r.failures.find((f) => f.stage === 'labels');
    if (labelsFailed) sentences.push(fromTemplateFailed(labelsFailed.message));
    const entriesFailed = r.failures.find((f) => f.stage === 'entries');
    if (entriesFailed) sentences.push(fromTemplateEntriesFailed(r.entriesDone, r.entriesTotal, entriesFailed.message));
    if (hiddenByFilter(r.item)) sentences.push(fromTemplateHidden(r.item.ref));
    return { sentences, created: true };
  };
  return <KanbanFromTemplateDialog columnLabel={info.label} templates={usable} typeLabel={typeLabel} hasSteps={hasSteps} limitNote={info.limitNote} create={create} onClose={onClose} />;
}
