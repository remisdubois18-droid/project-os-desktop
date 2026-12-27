/** Fichier Visio choisi comme point de départ (D-725) : la page à reprendre, ce qu'elle contient, et ce qui ne sera pas repris. */
import type { ApiResult } from '../../../core/contracts/api';
import { Button, FormField } from '../../components/ui';
import { DIAGRAM_KIND_LABELS } from './kinds';

const count = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`;

export function visioSentence(read: ApiResult<'documents.readVisioFile'>): string {
  const page = read.pages[read.page]!;
  return `${DIAGRAM_KIND_LABELS[read.content.kind]} de ${count(page.shapes, 'forme')} et ${count(page.links, 'lien')}. Les textes, les places, les couleurs proches et les couloirs sont repris ; le reste du style ne l’est pas.${read.losses.length > 0 ? ` Non repris : ${read.losses.join(' ; ')}.` : ''}`;
}

export function VisioChoice({ read, busy, onPage, onDrop }: { read: ApiResult<'documents.readVisioFile'>; busy: boolean; onPage: (page: number) => void; onDrop: () => void }) {
  return (
    <div className="form-field" data-testid="diagram-visio">
      <p>
        <strong>{read.fileName}</strong>{' '}
        <Button size="sm" variant="ghost" onClick={onDrop} disabled={busy}>
          Ne pas partir de ce fichier
        </Button>
      </p>
      {read.pages.length > 1 && (
        <FormField label="Page à reprendre" htmlFor="diagrams-visio-page" hint="Un schéma par page : recommencez pour reprendre les autres.">
          <select id="diagrams-visio-page" value={read.page} disabled={busy} onChange={(e) => onPage(Number(e.target.value))}>
            {read.pages.map((p, k) => (
              <option key={k} value={k} disabled={p.shapes === 0}>
                {p.name} ({p.problem ? 'trop grande' : p.shapes === 0 ? 'rien à reprendre' : count(p.shapes, 'forme')})
              </option>
            ))}
          </select>
        </FormField>
      )}
      {read.pages.some((p) => p.problem) && <p className="muted small">Une page est trop grande pour être reprise. Partagez-la en plusieurs pages dans Visio, puis recommencez.</p>}
      <p className="small" role="status">
        {visioSentence(read)}
      </p>
    </div>
  );
}
