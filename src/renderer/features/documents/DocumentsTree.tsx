/**
 * Documents rangés en dossiers (D-591) : dossiers ouverts d'office, documents hors dossier dessous. Un document se range en le glissant
 * sur un dossier, ou par le choix « Dossier » de sa page (clavier).
 */
import { useState, type DragEvent, type FormEvent, type ReactNode } from 'react';
import type { SearchHit } from '../../../core/contracts/api/documents';
import { FOLDER_DEPTH_MAX, FOLDER_NAME_MAX, type DocumentShelves } from '../../../core/contracts/api/documents-folders';
import { findFolder, folderPaths, folderTree, heightOf, withInside, type FolderNode } from '../../../core/documents/shelves';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Sign } from '../../components/icons';
import { MenuButton } from '../../components/Menu';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { concernsDocuments } from './common';

export type FolderDialogState = { kind: 'create'; parentId: string | null } | { kind: 'rename' | 'move'; folder: FolderNode };

/** Nom d'un dossier neuf ou renommé, ou nouvelle place d'un dossier. */
export function FolderDialog({ projectId, shelves, state, onClose }: { projectId: string; shelves: DocumentShelves; state: FolderDialogState; onClose: () => void }) {
  const tree = folderTree(shelves.folders);
  const [name, setName] = useState(state.kind === 'rename' ? state.folder.name : '');
  const [parent, setParent] = useState((state.kind === 'create' ? state.parentId : state.folder.parentId) ?? '');
  const { run, error, busy } = useRunner();
  const own = state.kind === 'create' ? [] : withInside(state.folder);
  const height = state.kind === 'create' ? 1 : heightOf(state.folder);
  const places = folderPaths(tree).filter((f) => !own.includes(f.id) && f.depth + 1 + height <= FOLDER_DEPTH_MAX);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const parentId = parent || null;
    const done = await run(
      () => (state.kind === 'create' ? call('documents.createShelf', { projectId, name, parentId }) : call('documents.updateShelf', { folderId: state.folder.id, ...(state.kind === 'rename' ? { name } : { parentId }) })),
      state.kind === 'create' ? 'Dossier créé' : state.kind === 'rename' ? 'Dossier renommé' : 'Dossier déplacé',
    );
    if (done) onClose();
  };
  const title = state.kind === 'create' ? 'Nouveau dossier' : state.kind === 'rename' ? 'Renommer le dossier' : `Déplacer « ${state.folder.name} »`;
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="documents-folder" disabled={busy || (state.kind !== 'move' && !name.trim())}>
            {state.kind === 'create' ? 'Créer le dossier' : state.kind === 'rename' ? 'Renommer' : 'Déplacer'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form id="documents-folder" onSubmit={submit}>
        {state.kind !== 'move' && (
          <FormField label="Nom du dossier" htmlFor="documents-folder-name" required>
            <input id="documents-folder-name" value={name} maxLength={FOLDER_NAME_MAX} onChange={(e) => setName(e.target.value)} />
          </FormField>
        )}
        {(state.kind === 'move' || (state.kind === 'create' && places.length > 0)) && (
          <FormField label="Rangé dans" htmlFor="documents-folder-parent">
            <select id="documents-folder-parent" value={parent} onChange={(e) => setParent(e.target.value)}>
              <option value="">Aucun dossier</option>
              {places.map((f) => <option key={f.id} value={f.id}>{f.path}</option>)}
            </select>
          </FormField>
        )}
      </form>
    </Modal>
  );
}

/** Dossier du document ouvert : un choix, au clavier comme à la souris. Rien tant que le projet n'a aucun dossier. */
export function FolderChoice({ documentId, projectId, writable }: { documentId: string; projectId: string; writable: boolean }) {
  const shelves = useQuery(() => call('documents.shelves', { projectId }), [projectId], concernsDocuments(projectId));
  const { run, error, busy } = useRunner();
  if (shelves.error) return <ErrorBanner error={shelves.error} />;
  if (!shelves.data || shelves.data.folders.length === 0) return null;
  const paths = folderPaths(folderTree(shelves.data.folders));
  const place = shelves.data.places[documentId] ?? '';
  if (!writable) return place ? <span className="muted small">{paths.find((f) => f.id === place)?.path}</span> : null;
  return (
    <>
      <label className="documents-folder-choice small">
        Dossier{' '}
        <select aria-label="Dossier du document" value={place} disabled={busy} onChange={(e) => void run(() => call('documents.shelve', { documentId, folderId: e.target.value || null }), e.target.value ? 'Document rangé' : 'Document sorti de son dossier')}>
          <option value="">Aucun</option>
          {paths.map((f) => <option key={f.id} value={f.id}>{f.path}</option>)}
        </select>
      </label>
      <ErrorBanner error={error} />
    </>
  );
}

export interface DocumentsTreeProps {
  shelves: DocumentShelves;
  /** Documents à montrer, déjà triés. */
  hits: readonly SearchHit[];
  writable: boolean;
  renderRow(hit: SearchHit): ReactNode;
  onDialog(state: FolderDialogState): void;
  /** « Écrire une page ici » ; absent : aucun type de document dans la méthode. */
  onWrite?: (folderId: string) => void;
}

export function DocumentsTree({ shelves, hits, writable, renderRow, onDialog, onWrite }: DocumentsTreeProps) {
  const tree = folderTree(shelves.folders);
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [dragged, setDragged] = useState<string | null>(null);
  /** Dossier survolé pendant un glisser ; `''` : hors de tout dossier. */
  const [over, setOver] = useState<string | null>(null);
  const { run, error } = useRunner();

  const inFolder = new Map<string, SearchHit[]>();
  const loose: SearchHit[] = [];
  for (const h of hits) {
    const place = shelves.places[h.document.item.id];
    if (place && findFolder(tree, place)) inFolder.set(place, [...(inFolder.get(place) ?? []), h]);
    else loose.push(h);
  }
  const countIn = (f: FolderNode): number => (inFolder.get(f.id)?.length ?? 0) + f.children.reduce((n, c) => n + countIn(c), 0);
  const toggle = (id: string) => setClosed((c) => { const next = new Set(c); if (!next.delete(id)) next.add(id); return next; });

  const target = (id: string) => ({
    'data-over': over === id && dragged ? true : undefined,
    onDragOver: (e: DragEvent) => {
      if (!dragged) return;
      e.preventDefault();
      e.stopPropagation();
      setOver(id);
    },
    onDrop: (e: DragEvent) => {
      if (!dragged) return;
      e.preventDefault();
      e.stopPropagation();
      const documentId = dragged;
      setDragged(null);
      setOver(null);
      if ((shelves.places[documentId] ?? '') === id) return;
      const to = findFolder(tree, id);
      void run(() => call('documents.shelve', { documentId, folderId: id || null }), to ? `Document rangé dans « ${to.name} »` : 'Document sorti de son dossier');
    },
  });
  const rows = (list: readonly SearchHit[]) => list.map((h) => (
    <li key={h.document.item.id} draggable={writable} onDragStart={(e) => { e.stopPropagation(); setDragged(h.document.item.id); }} onDragEnd={() => { setDragged(null); setOver(null); }}>
      {renderRow(h)}
    </li>
  ));

  const folder = (f: FolderNode): ReactNode => {
    const open = !closed.has(f.id);
    const count = countIn(f);
    return (
      <li key={f.id} className="documents-folder" data-folder={f.name} {...target(f.id)}>
        <div className="documents-folder-line">
          <button type="button" className="documents-folder-name" aria-expanded={open} onClick={() => toggle(f.id)}>
            <Sign kind={open ? 'open' : 'closed'} />
            <Sign kind="folder" />
            <span>{f.name}</span>
            <span className="muted small">{plural(count, 'document', 'documents')}</span>
          </button>
          {writable && (
            <MenuButton
              bare
              floating
              size="sm"
              label={<Sign kind="more" />}
              ariaLabel={`Gestes du dossier ${f.name}`}
              entries={[
                ...(onWrite ? [{ key: 'write', label: 'Écrire une page ici', onSelect: () => onWrite(f.id) }] : []),
                { key: 'sub', label: 'Nouveau dossier dedans', onSelect: () => onDialog({ kind: 'create', parentId: f.id }), ...(f.depth + 2 > FOLDER_DEPTH_MAX ? { disabled: `Les dossiers s’emboîtent sur ${FOLDER_DEPTH_MAX} niveaux au plus.` } : {}) },
                { key: 'rename', label: 'Renommer', onSelect: () => onDialog({ kind: 'rename', folder: f }) },
                { key: 'move', label: 'Déplacer', onSelect: () => onDialog({ kind: 'move', folder: f }) },
                { key: 'remove', label: 'Supprimer le dossier', separatorBefore: true, onSelect: () => void run(() => call('documents.removeShelf', { folderId: f.id }), (r) => (r.moved ? 'Dossier supprimé, son contenu est remonté d’un cran' : 'Dossier supprimé')) },
              ]}
            />
          )}
        </div>
        {open && (f.children.length > 0 || inFolder.has(f.id)) && (
          <ul className="documents-rows documents-folder-content" aria-label={f.name}>
            {f.children.map(folder)}
            {rows(inFolder.get(f.id) ?? [])}
          </ul>
        )}
      </li>
    );
  };

  return (
    <>
      <ErrorBanner error={error} />
      <ul className="documents-rows" aria-label="Documents" data-documents-root {...target('')}>
        {tree.map(folder)}
        {rows(loose)}
      </ul>
    </>
  );
}
