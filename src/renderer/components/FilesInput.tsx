/**
 * Champ « Fichier ou image » (D-731). Il désigne des pièces jointes de l'élément : un fichier ajouté ici est joint à l'élément, et
 * « Retirer du champ » l'y laisse. L'élément qui porte le champ vient de `FileOwnerContext` ; sans lui (création, Studio), rien ne se joint.
 */
import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { COVER_IMAGE_MAX_BYTES, isCoverImage } from '../../core/domain/board-look';
import { fileLink, fileLinkId, fileLinkName, FILES_IN_FIELD_MAX } from '../../core/domain/link-fields';
import { photoPlaceRemoved } from '../../core/documents/photo-place';
import { canOpenDirectly, NOT_OPENABLE_SHOWN } from '../../core/documents/program-files';
import { call, hasBridge, toApiError } from '../api/client';
import { useQuery } from '../api/hooks';
import { CoverImage } from './CoverImage';
import { openReceivedFile } from './open-received';
import { PickToAdd } from './PickToAdd';
import { ReadFailed } from './query-state';
import { useToast } from './toast';

export const FileOwnerContext = createContext<{ itemId: string } | null>(null);

export const FILES_AFTER_CREATION = 'Un fichier se joint une fois l’élément créé, depuis sa fiche.';

export interface FilesInputProps {
  id: string;
  label: string;
  labelledBy: string | undefined;
  describedBy: string | undefined;
  invalid: boolean | undefined;
  disabled: boolean | undefined;
  required: boolean;
  value: readonly string[];
  onChange: (links: string[]) => void;
}

export function FilesInput(props: FilesInputProps) {
  const owner = useContext(FileOwnerContext);
  const { id, label, labelledBy, describedBy, value } = props;
  if (owner) return <OwnedFiles key={owner.itemId} itemId={owner.itemId} {...props} />;
  return (
    <div id={id} tabIndex={-1} className="people-input" role="group" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label} aria-describedby={describedBy}>
      <span className="muted small">{value.length > 0 ? value.map(fileLinkName).join(', ') : FILES_AFTER_CREATION}</span>
    </div>
  );
}

function OwnedFiles({ itemId, id, label, labelledBy, describedBy, invalid, disabled, required, value, onChange }: FilesInputProps & { itemId: string }) {
  const box = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const files = useQuery(() => call('cardfile.list', { itemId }), [itemId], (n) => n.some((x) => x.entityId === itemId || x.entityKind === 'card_file'));
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState('');
  const [error, setError] = useState('');
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  }, [value]);
  const send = (links: string[]) => {
    latest.current = links;
    onChange(links);
  };
  const add = (link: string) => {
    if (!latest.current.some((l) => fileLinkId(l) === fileLinkId(link))) send([...latest.current, link]);
  };
  const run = async (gesture: () => Promise<string>) => {
    setBusy(true);
    setError('');
    setSaid('');
    try {
      setSaid(await gesture());
    } catch (e) {
      setError(toApiError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const attach = () =>
    run(async () => {
      const sourcePath = hasBridge() ? await call('shell.chooseFile', { title: `Ajouter un fichier à « ${label} »` }) : null;
      if (!sourcePath) return '';
      const before = new Set((await call('cardfile.list', { itemId })).files.map((f) => f.id));
      const after = await call('cardfile.add', { itemId, sourcePath });
      files.reload();
      const mine = after.files.filter((f) => !before.has(f.id)).at(-1);
      if (!mine) return '';
      add(fileLink(mine.id, mine.fileName));
      if (after.placeRemoved) toast.info(photoPlaceRemoved(1).trim());
      return `${mine.fileName} est joint.`;
    });
  const known = new Map((files.data?.files ?? []).map((f) => [f.id, f]));
  const others = [...known.values()].filter((f) => !value.some((l) => fileLinkId(l) === f.id));
  const open = !disabled && value.length < FILES_IN_FIELD_MAX;
  return (
    <div ref={box} id={open ? undefined : id} tabIndex={open ? undefined : -1} className="people-input files-input" role="group" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : label} aria-describedby={describedBy} aria-busy={busy} data-files-input="">
      {value.length > 0 && (
        <ul className="files-input-list">
          {value.map((link) => {
            const file = known.get(fileLinkId(link));
            const name = fileLinkName(link);
            const path = file?.absolutePath ?? null;
            return (
              <li key={link} data-file-name={name}>
                {isCoverImage(name) && file && file.size <= COVER_IMAGE_MAX_BYTES && <CoverImage fileId={file.id} />}
                <span className="files-input-name">{name}</span>
                {files.data && !file && <span className="muted small">n’est plus joint</span>}
                <span className="files-input-actions">
                  {path !== null && (
                    <button type="button" className="link-button" disabled={busy} aria-label={`Ouvrir ${name}`} onClick={() => void run(async () => {
                      await openReceivedFile(path);
                      return canOpenDirectly(path) ? '' : NOT_OPENABLE_SHOWN;
                    })}>
                      Ouvrir
                    </button>
                  )}
                  {!disabled && (
                    <button type="button" className="link-button" aria-label={`Retirer du champ : ${name}`} title="Le fichier reste dans les pièces jointes." onClick={() => {
                      send(latest.current.filter((l) => l !== link));
                      requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[data-files-add]')?.focus());
                    }}>
                      Retirer du champ
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {disabled && value.length === 0 && <span className="muted">Aucun fichier</span>}
      {open && (
        <div className="files-input-add">
          <button type="button" id={id} className="btn btn-sm" data-files-add="" disabled={busy} aria-describedby={describedBy} aria-invalid={invalid} aria-label={`Ajouter un fichier à « ${label} »${required && value.length === 0 ? ', obligatoire' : ''}`} onClick={() => void attach()}>
            Ajouter un fichier…
          </button>
          {others.length > 0 && <PickToAdd label={`Prendre une pièce déjà jointe pour « ${label} »`} empty="Ou une pièce déjà jointe" disabled={busy} choices={others.map((f) => ({ id: f.id, label: f.fileName }))} onAdd={(fileId) => {
            const f = known.get(fileId);
            if (f) add(fileLink(f.id, f.fileName));
          }} />}
        </div>
      )}
      {files.failed && <ReadFailed what="les pièces jointes de cet élément" error={files.error!} onRetry={files.reload} stale={!!files.data} />}
      {error && <p className="error small" role="alert">{error}</p>}
      <p className={said === NOT_OPENABLE_SHOWN ? 'small' : 'sr-only'} role="status">{said}</p>
    </div>
  );
}
