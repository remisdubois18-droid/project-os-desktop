/**
 * Éditeurs des analyses par sorte (BAO-22) : en-tête commun (titre, enregistrement avec la révision lue, archivage et
 * restauration), puis le contenu de la sorte. En lecture seule : aucun champ ni bouton, le contenu seul.
 */
import { useId, useState, type ReactNode } from 'react';
import { ANALYSIS_KIND_LABELS, SWOT_BOX_LABELS, SWOT_BOXES, type AnalysisData, type IshikawaData, type ParetoData, type SwotBox, type SwotData } from '../../../core/analyses/model';
import type { AnalysisRecord } from '../../../core/contracts/api/analyses';
import { formatDateFr } from '../../../core/domain/dates';
import { call, toApiError, type ApiError } from '../../api/client';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { BLANK_LINES_NOTE, cleanIshikawa, cleanPareto, cleanSwot } from './analyses-text';
import { IshikawaContent } from './IshikawaContent';
import { ParetoContent } from './ParetoContent';

interface EditorProps {
  ctx: ProjectContext;
  record: AnalysisRecord;
  canWrite: boolean;
}

/** Contenu de la sorte : rendu lecture seule ou éditable, et préparation avant l'envoi. */
interface KindEditor<D> {
  render(props: { data: D; editable: boolean; onChange: (d: D) => void; ctx: ProjectContext }): ReactNode;
  clean(data: D): D;
}

const KIND_EDITORS: Partial<Record<AnalysisRecord['kind'], KindEditor<any>>> = {
  swot: { render: (p) => <SwotContent {...p} />, clean: cleanSwot } satisfies KindEditor<SwotData>,
  pareto: { render: (p) => <ParetoContent {...p} />, clean: cleanPareto } satisfies KindEditor<ParetoData>,
  ishikawa: { render: (p) => <IshikawaContent {...p} />, clean: cleanIshikawa } satisfies KindEditor<IshikawaData>,
};

export function AnalysisEditor({ ctx, record, canWrite }: EditorProps) {
  const editor = KIND_EDITORS[record.kind];
  const editable = canWrite && !record.archived && editor !== undefined;
  const [title, setTitle] = useState(record.title);
  const [data, setData] = useState<AnalysisData>(record.data);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const titleId = useId();
  const dirty = title !== record.title || JSON.stringify(data) !== JSON.stringify(record.data);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      await fn();
      setSaved(true);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    run(() => call('analysis.update', { projectId: record.projectId, id: record.id, rev: record.rev, title, data: editor ? editor.clean(data) : data }));
  const archive = () => run(() => call('analysis.archive', { projectId: record.projectId, id: record.id, rev: record.rev }));
  const restore = () => run(() => call('analysis.restore', { projectId: record.projectId, id: record.id, rev: record.rev }));

  return (
    <article className="analyses-editor" data-analyses="editeur" data-kind={record.kind}>
      <header className="analyses-head">
        {editable ? (
          <div className="analyses-field">
            <label htmlFor={titleId}>Titre</label>
            <input id={titleId} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </div>
        ) : (
          <h2>{record.title}</h2>
        )}
        <p className="small muted">
          {ANALYSIS_KIND_LABELS[record.kind]} · créée par {record.createdBy} le {formatDateFr(record.createdAt.slice(0, 10))} · modifiée par {record.updatedBy} le{' '}
          {formatDateFr(record.updatedAt.slice(0, 10))} {record.archived && <Badge>archivée</Badge>}
        </p>
      </header>
      {editor ? editor.render({ data, editable, onChange: setData, ctx }) : <p className="muted">Cette sorte d’analyse n’est pas encore affichée dans cette version.</p>}
      <ErrorBanner error={error} />
      {canWrite && (
        <div className="analyses-row" data-analyses="actions">
          {editable && (
            <Button disabled={busy || !dirty} onClick={() => void save()}>
              Enregistrer
            </Button>
          )}
          {record.archived ? (
            <Button size="sm" disabled={busy} onClick={() => void restore()}>
              Restaurer
            </Button>
          ) : (
            <Button size="sm" disabled={busy || dirty} title={dirty ? 'Enregistrez d’abord vos modifications.' : undefined} onClick={() => void archive()}>
              Archiver
            </Button>
          )}
          {saved && !dirty && (
            <span className="small muted" role="status">
              Enregistré.
            </span>
          )}
        </div>
      )}
    </article>
  );
}

/* ------------------------------------------------------------------ SWOT ---------- */

function SwotContent({ data, editable, onChange }: { data: SwotData; editable: boolean; onChange: (d: SwotData) => void }) {
  const setBox = (box: SwotBox, lines: string[]) => onChange({ ...data, [box]: lines });
  return (
    <div className="analyses-swot" data-analyses="swot">
      {SWOT_BOXES.map((box) => (
        <SwotBoxView key={box} box={box} lines={data[box]} editable={editable} onChange={(lines) => setBox(box, lines)} />
      ))}
      {editable && <p className="small muted analyses-swot-note">{BLANK_LINES_NOTE}</p>}
    </div>
  );
}

function SwotBoxView({ box, lines, editable, onChange }: { box: SwotBox; lines: string[]; editable: boolean; onChange: (lines: string[]) => void }) {
  const label = SWOT_BOX_LABELS[box];
  const headingId = useId();
  return (
    <section className={`analyses-swot-box analyses-swot-${box}`} aria-labelledby={headingId} data-swot={box}>
      <h3 id={headingId}>{label}</h3>
      {editable ? (
        <>
          <ul className="analyses-lines">
            {lines.map((l, i) => (
              <li key={i} className="analyses-row">
                <input aria-label={`${label}, ligne ${i + 1}`} value={l} maxLength={500} onChange={(e) => onChange(lines.map((x, k) => (k === i ? e.target.value : x)))} />
                <Button size="sm" aria-label={`Retirer la ligne ${i + 1} de ${label}`} onClick={() => onChange(lines.filter((_, k) => k !== i))}>
                  Retirer
                </Button>
              </li>
            ))}
          </ul>
          <Button size="sm" aria-label={`Ajouter une ligne à ${label}`} onClick={() => onChange([...lines, ''])}>
            Ajouter une ligne
          </Button>
        </>
      ) : lines.length === 0 ? (
        <p className="small muted">Rien d’écrit.</p>
      ) : (
        <ul className="analyses-lines-read">
          {lines.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
