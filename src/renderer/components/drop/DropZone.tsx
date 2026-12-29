/**
 * Endroit où déposer des fichiers ou un courriel (D-930). Ne réagit qu'à des fichiers : les glissements de l'application (cartes, dossiers,
 * ordre du jour, images d'une page) gardent leur sens. Une fenêtre ouverte par-dessus ne laisse pas passer le dépôt à la page.
 */
import { useRef, useState, type DragEvent, type HTMLAttributes, type ReactNode } from 'react';
import { DropDialog, type DropTarget } from './DropDialog';
import { readDrop, dropTooMany, type Dropped, type DropCall } from './drop-plan';
import { DROPPED_FILES_MAX } from '../../../core/documents/dropped';
import { call } from '../../api/client';
import { DIALOGS } from './zone-of';
import './drop.css';

const dialogOf = (n: EventTarget | null): Element | null => (n instanceof Element ? n.closest(DIALOGS) : null);
/** Des fichiers, et pour cet endroit : ni un texte, ni une fenêtre posée par-dessus. */
const forUs = (e: DragEvent): boolean => e.dataTransfer.types.includes('Files') && dialogOf(e.target) === dialogOf(e.currentTarget);

interface Received {
  id: number;
  files: Promise<Dropped[]>;
  note: string | null;
}

/** `target` `null` : rien ne se dépose ici (lecture seule). */
export function DropZone({ target, children, ...rest }: { target: DropTarget | null; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  const [over, setOver] = useState(false);
  const [received, setReceived] = useState<Received | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const take = (files: Parameters<typeof readDrop>[0]) =>
    setReceived({ id: Date.now(), files: readDrop(files, call as DropCall), note: files.length > DROPPED_FILES_MAX ? dropTooMany(files.length) : null });

  const onDragOver = (e: DragEvent) => {
    // Déjà pris par un champ de la page (image d'une page écrite ici).
    const mine = target !== null && received === null && !e.defaultPrevented && forUs(e);
    if (mine) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
    if (mine !== over) setOver(mine);
  };
  const onDrop = (e: DragEvent) => {
    setOver(false);
    if (!target || received || e.defaultPrevented || !forUs(e)) return;
    e.preventDefault();
    const entries = [...e.dataTransfer.items].filter((i) => i.kind === 'file');
    // Lus tout de suite : le navigateur vide le dépôt après l'événement.
    const files = entries.flatMap((i) => {
      const file = i.getAsFile();
      return file ? [{ name: file.name, size: file.size, folder: i.webkitGetAsEntry?.()?.isDirectory === true, arrayBuffer: () => file.arrayBuffer() }] : [];
    });
    take(files);
  };

  return (
    <>
      <div
        {...rest}
        data-drop-zone={target ? 'active' : ''}
        data-drop-over={over || undefined}
        onDragEnter={onDragOver}
        onDragOver={onDragOver}
        onDragLeave={(e) => {
          if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setOver(false);
        }}
        onDrop={onDrop}
      >
        {children}
        {target && (
          // Le même geste sans glisser : au clavier, ou quand la messagerie ne laisse pas déposer.
          <p className="drop-pick small muted">
            Glissez ici un fichier ou un courriel, ou{' '}
            <button type="button" className="link-button" onClick={() => picker.current?.click()}>
              choisissez-le sur l’ordinateur…
            </button>
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              aria-label="Fichiers ou courriels à reprendre"
              onChange={(e) => {
                const files = [...(e.target.files ?? [])].map((f) => ({ name: f.name, size: f.size, folder: false, arrayBuffer: () => f.arrayBuffer() }));
                e.target.value = '';
                if (files.length) take(files);
              }}
            />
          </p>
        )}
        {over && target && (
          <div className="drop-cue" aria-hidden="true">
            <p>
              <strong>Déposez ici</strong>
              <span>{target.cue}</span>
            </p>
          </div>
        )}
      </div>
      {received && target && (
        // Sans boîte à elle : les marges que l'écran donne à ses blocs ne décalent pas la fenêtre.
        <div style={{ display: 'contents' }}>
          <DropDialog key={received.id} target={target} files={received.files} note={received.note} onClose={() => setReceived(null)} />
        </div>
      )}
    </>
  );
}
