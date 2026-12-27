/**
 * Ishikawa dessinée (ANALYSES-DESSIN, étape AD-2) : une `<img>` dont la source est le SVG **écrit par le noyau**
 * (`ishikawaDrawing` → `checkDiagram` → `diagramSvg`), en `data:image/svg+xml` (politique `img-src 'self' data:`, même chemin que
 * `components/diagram/png-export.ts`). Aucun `innerHTML`, aucun React Flow, aucun SVG écrit ici. Le plan textuel est affiché sous
 * l'image. Le dessin lit **seulement le contenu validé** : la saisie passe par le nettoyage de l'enregistrement
 * (`cleanIshikawa`) puis par le schéma strict de BAO-22 (`ishikawaSchema`) ; un contenu refusé n'est pas dessiné.
 */
import { useMemo, useState } from 'react';
import { ishikawaDrawing, type IshikawaDrawing as Drawing } from '../../../core/analyses/ishikawa-drawing';
import { ishikawaSchema, type IshikawaData } from '../../../core/analyses/model';
import { plural } from '../../../core/domain/text';
import { Button } from '../../components/ui';
import { cleanIshikawa } from './analyses-text';

export const DRAWING_SHORTENED_NOTE = 'Un texte trop long est raccourci dans le dessin (« … ») : texte complet dans le tableau.';
export const ISHIKAWA_DRAWING_LIMIT = 'Le dessin relie chaque famille directement à l’effet (pas d’arête centrale au trait près).';
export const ISHIKAWA_DRAWING_INVALID = 'Le dessin attend un contenu valide : voyez le tableau.';

/** Source d'image du SVG du noyau (texte encodé, jamais interprété comme HTML). */
export const svgImageSource = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Dessin du contenu validé, ou `null` si le contenu est refusé par le schéma strict. */
export function validatedIshikawaDrawing(data: IshikawaData): { drawing: Drawing; data: IshikawaData } | null {
  const parsed = ishikawaSchema.safeParse(cleanIshikawa(data));
  if (!parsed.success) return null;
  try {
    return { drawing: ishikawaDrawing(parsed.data, 'Ishikawa'), data: parsed.data };
  } catch {
    return null;
  }
}

export function IshikawaDrawing({ data }: { data: IshikawaData }) {
  const result = useMemo(() => validatedIshikawaDrawing(data), [data]);
  const [full, setFull] = useState(false);
  if (result === null) {
    return (
      <p className="muted" role="status" data-ishikawa="dessin-refuse">
        {ISHIKAWA_DRAWING_INVALID}
      </p>
    );
  }
  const { drawing, data: valid } = result;
  const causes = valid.families.reduce((n, f) => n + f.causes.length, 0);
  const effect = valid.effect === '' ? '(sans titre)' : valid.effect;
  const alt = `Dessin de l’Ishikawa : effet « ${effect} », ${plural(valid.families.length, 'famille', 'familles')}, ${plural(causes, 'cause', 'causes')}. Plan textuel sous l’image.`;
  return (
    <figure className="analyses-dessin-figure" data-ishikawa="dessin">
      <div className="analyses-dessin-scroll">
        <img src={svgImageSource(drawing.svg)} alt={alt} width={drawing.width} height={drawing.height} className={full ? 'analyses-dessin-img is-full' : 'analyses-dessin-img'} />
      </div>
      <Button size="sm" aria-pressed={full} onClick={() => setFull(!full)}>
        Taille réelle
      </Button>
      <figcaption className="small muted">
        {ISHIKAWA_DRAWING_LIMIT}
        {drawing.shortened && (
          <>
            {' '}
            <strong data-ishikawa="raccourci">{DRAWING_SHORTENED_NOTE}</strong>
          </>
        )}
      </figcaption>
      <section aria-label="Plan textuel de l’Ishikawa">
        <pre className="analyses-dessin-plan" data-ishikawa="plan">
          {drawing.outline}
        </pre>
      </section>
    </figure>
  );
}
