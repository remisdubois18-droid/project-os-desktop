/** Couverture d'une carte (D-552) : un bandeau de couleur, ou une image jointe à la carte, lue quand la carte approche de l'écran. */
import { useEffect, useRef, useState } from 'react';
import { call } from '../../../api/client';

export type CardCover = { color: string } | { fileId: string };

/** Images déjà lues : une pièce jointe ne change jamais de contenu. Les plus anciennes sont oubliées. */
const KEPT = 60;
const images = new Map<string, string>();

function keep(id: string, url: string): string {
  images.set(id, url);
  if (images.size > KEPT) images.delete(images.keys().next().value!);
  return url;
}

/** Image d'une pièce jointe ; `null` tant qu'elle n'est pas lue, ou si elle ne se lit pas : la carte reste alors sans couverture. */
export function CoverImage({ fileId, alt = '' }: { fileId: string; alt?: string }) {
  const holder = useRef<HTMLSpanElement>(null);
  const [read, setRead] = useState<{ id: string; url: string | null }>({ id: fileId, url: images.get(fileId) ?? null });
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
          .catch(() => undefined);
      },
      { rootMargin: '400px' },
    );
    watch.observe(el);
    return () => {
      live = false;
      watch.disconnect();
    };
  }, [fileId]);
  return (
    <span ref={holder} className="kanban-cover-image" data-read={url !== null}>
      {url && <img src={url} alt={alt} draggable={false} />}
    </span>
  );
}

export function KanbanCardCover({ cover }: { cover: CardCover }) {
  return (
    <div className="kanban-cover" data-testid="kanban-cover" {...('color' in cover ? { 'data-cover-color': cover.color } : {})}>
      {'fileId' in cover && <CoverImage fileId={cover.fileId} />}
    </div>
  );
}
