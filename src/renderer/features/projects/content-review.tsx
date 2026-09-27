/**
 * Aide à la relecture du contenu visible d'un modèle avant partage ou ajout à la bibliothèque générique (écart EC-33,
 * contrôle R-16) : texte hors emplacements par partie, images du paquet. Commune à l'import et à la copie d'un modèle et
 * à la création d'une extension (emplacement partagé des modules d'interface). Aide sans garantie d'anonymat.
 */
import { useState } from 'react';
import type { ContentReview } from '../../../core/contracts/api/documents';
import { formatBytesFr } from '../../../core/backup/errors';
import { toApiError, type ApiError } from '../../api/client';
import { ErrorBanner } from '../../components/ui';

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

export function ContentReviewList({ review }: { review: ContentReview }) {
  const groups: { part: string; texts: string[] }[] = [];
  for (const t of review.texts) {
    const last = groups[groups.length - 1];
    if (last && last.part === t.part) last.texts.push(t.text);
    else groups.push({ part: t.part, texts: [t.text] });
  }
  return (
    <div className="content-review-list">
      {review.totalTexts === 0 && <p className="muted small">Aucun texte en dehors des emplacements.</p>}
      {groups.map((g, i) => (
        <section key={`${i}-${g.part}`} aria-label={g.part}>
          <h4>{g.part}</h4>
          <ul>
            {g.texts.map((text, j) => (
              <li key={j}>{text}</li>
            ))}
          </ul>
        </section>
      ))}
      {review.totalTexts > review.texts.length && (
        <p className="muted small">… et {plural(review.totalTexts - review.texts.length, 'autre paragraphe non listé', 'autres paragraphes non listés')}.</p>
      )}
      {review.images.length > 0 && (
        <section aria-label="Images">
          <h4>Images</h4>
          <ul>
            {review.images.map((im) => (
              <li key={im.name}>
                {im.name} ({formatBytesFr(im.bytes)})
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="muted small">
        Aide à la relecture seulement : rien n’est détecté ni modifié ; le contenu des images (logos, photos) n’est pas lu. Les emplacements sont
        remplacés par « […] ».
      </p>
    </div>
  );
}

/**
 * Volet repliable « Relire le contenu visible » ; le contenu est fourni (`review`) ou lu à la première ouverture
 * (`load`), pour ne rien lire tant que la personne n'en a pas besoin.
 */
export function ContentReviewDetails({ review, load, label = 'Relire le contenu visible' }: { review?: ContentReview | undefined; load?: () => Promise<ContentReview>; label?: string }) {
  const [loaded, setLoaded] = useState<ContentReview | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const current = review ?? loaded;
  const counts = current ? ` : ${plural(current.totalTexts, 'paragraphe', 'paragraphes')}, ${plural(current.images.length, 'image', 'images')}` : '';
  return (
    <details
      className="content-review"
      data-content-review-list="true"
      onToggle={(e) => {
        if (!e.currentTarget.open || current || !load || busy) return;
        setBusy(true);
        setError(null);
        load()
          .then(setLoaded, (x: unknown) => setError(toApiError(x)))
          .finally(() => setBusy(false));
      }}
    >
      <summary>
        {label}
        {counts}
      </summary>
      {current ? <ContentReviewList review={current} /> : busy ? <p className="muted small">Lecture du modèle…</p> : null}
      <ErrorBanner error={error} />
    </details>
  );
}
