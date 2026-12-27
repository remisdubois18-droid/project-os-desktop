/** Image jointe à un élément (D-552, D-731, D-734), lue quand elle approche de l'écran. */
import { useEffect, useRef, useState } from 'react';
import { call, onAppEvent } from '../api/client';
import './cover-image.css';

/** Images déjà lues : une pièce jointe ne change jamais de contenu. Les plus anciennes sont oubliées, et toutes quand l'espace change. */
const KEPT_CHARS = 48 * 1024 * 1024;
const images = new Map<string, string>();
let held = 0;
let watching = false;

function keep(id: string, url: string): string {
  if (!watching) {
    watching = true;
    onAppEvent('workspace.changed', () => {
      images.clear();
      held = 0;
    });
  }
  if (!images.has(id)) held += url.length;
  images.set(id, url);
  for (const [oldest, text] of images) {
    if (held <= KEPT_CHARS || oldest === id) break;
    images.delete(oldest);
    held -= text.length;
  }
  return url;
}

/** Image d'une pièce jointe ; `null` tant qu'elle n'est pas lue, ou si elle ne se lit pas : rien ne s'affiche alors. */
export function CoverImage({ fileId, alt = '' }: { fileId: string; alt?: string }) {
  const holder = useRef<HTMLSpanElement>(null);
  const [read, setRead] = useState<{ id: string; url: string | null; failed?: boolean }>({ id: fileId, url: images.get(fileId) ?? null });
  const url = read.id === fileId ? read.url : (images.get(fileId) ?? null);
  useEffect(() => {
    const el = holder.current;
    if (!el || images.has(fileId)) {
      setRead({ id: fileId, url: images.get(fileId) ?? null });
      return;
    }
    let live = true;
    const watch = new IntersectionObserver(
      (seen) => {
        if (!seen.some((s) => s.isIntersecting)) return;
        watch.disconnect();
        call('cardfile.image', { id: fileId })
          .then((image) => keep(fileId, `data:${image.imageType};base64,${image.dataBase64}`))
          .then((next) => live && setRead({ id: fileId, url: next }))
          .catch(() => live && setRead({ id: fileId, url: null, failed: true }));
      },
      { rootMargin: '400px' },
    );
    watch.observe(el);
    return () => {
      live = false;
      watch.disconnect();
    };
  }, [fileId]);
  if (read.id === fileId && read.failed) return null;
  return (
    <span ref={holder} className="kanban-cover-image" data-read={url !== null}>
      {url && <img src={url} alt={alt} draggable={false} />}
    </span>
  );
}
