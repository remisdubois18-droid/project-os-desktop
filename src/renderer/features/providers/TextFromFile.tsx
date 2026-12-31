/**
 * Reprend le texte d'un fichier Word, PDF ou d'un courriel dans la case qui part vers l'assistant (D-1570) : déposé sur la case, ou choisi.
 * Rien ne part ici : le texte se relit et se corrige avant « Voir les données envoyées ».
 */
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { FILE_TEXT_EXTENSIONS, FILE_TEXT_MAX_BYTES, FILE_TEXT_TOO_BIG } from '../../../core/documents/file-text';
import { call, toApiError, type ApiError } from '../../api/client';
import { DROP_FOLDER, DROP_NOTHING, DROP_UNREADABLE } from '../../components/drop/drop-plan';
import { ErrorBanner } from '../../components/ui';
import '../../components/drop/drop.css';

export const ONE_FILE = 'Un seul fichier à la fois : reprenez-les l’un après l’autre.';

const hasFiles = (e: DragEvent): boolean => e.dataTransfer.types.includes('Files');

export function TextFromFile({ text, onText, children }: { text: string; onText: (text: string) => void; children: ReactNode }) {
  const picker = useRef<HTMLInputElement>(null);
  const latest = useRef(text);
  latest.current = text;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);
  const [over, setOver] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [taken, setTaken] = useState<{ fileName: string; notes: string[]; before: string; text: string } | null>(null);

  const take = async (file: File) => {
    setReading(true);
    setError(null);
    try {
      if (file.size > FILE_TEXT_MAX_BYTES) throw new Error(FILE_TEXT_TOO_BIG);
      const buffer = await file.arrayBuffer().catch(() => {
        throw new Error(DROP_UNREADABLE);
      });
      const read = await call('drop.text', { name: file.name || 'fichier', bytes: new Uint8Array(buffer) });
      if (!mounted.current) return;
      setTaken({ fileName: read.fileName, notes: read.notes, before: latest.current, text: read.text });
      onText(read.text);
    } catch (e) {
      if (mounted.current) setError(toApiError(e));
    } finally {
      if (mounted.current) setReading(false);
    }
  };

  const onDrop = (e: DragEvent) => {
    setOver(false);
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (reading) return;
    const entries = [...e.dataTransfer.items].filter((i) => i.kind === 'file');
    const file = entries[0]?.getAsFile();
    const why = entries.length > 1 ? ONE_FILE : !file ? DROP_NOTHING : entries[0]!.webkitGetAsEntry?.()?.isDirectory ? DROP_FOLDER : null;
    if (why) setError(toApiError(new Error(why)));
    else void take(file!);
  };
  const onDragOver = (e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setOver(true);
  };

  return (
    <div
      className="text-from-file"
      data-drop-over={over || undefined}
      onDragEnter={onDragOver}
      onDragOver={onDragOver}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget))) setOver(false);
      }}
      onDrop={onDrop}
    >
      {children}
      <p className="small muted">
        Glissez ici un fichier Word, PDF ou un courriel, ou{' '}
        <button type="button" className="link-button" disabled={reading} onClick={() => picker.current?.click()}>
          choisissez-le sur l’ordinateur…
        </button>
        <input
          ref={picker}
          type="file"
          hidden
          aria-label="Fichier dont le texte est repris"
          accept={[...FILE_TEXT_EXTENSIONS, '.doc'].join(',')}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void take(file);
          }}
        />
      </p>
      <div role="status" className="small">
        {reading && 'Lecture du fichier…'}
        {!reading && taken && text !== '' && text !== taken.before && (
          <>
            Texte de « {taken.fileName} » repris. Relisez-le avant de l’envoyer.
            {taken.notes.map((n) => (
              <span key={n} className="drop-refusal">
                {n}
              </span>
            ))}
          </>
        )}
      </div>
      {taken && taken.before.trim() !== '' && text === taken.text && (
        <p className="small">
          <button
            type="button"
            className="link-button"
            onClick={() => {
              onText(taken.before);
              setTaken(null);
            }}
          >
            Remettre le texte d’avant
          </button>
        </p>
      )}
      <ErrorBanner error={error} />
      {over && (
        <div className="drop-cue" aria-hidden="true">
          <p>
            <strong>Déposez ici</strong>
            <span>Son texte est repris dans la case, à relire.</span>
          </p>
        </div>
      )}
    </div>
  );
}
