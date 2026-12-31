/**
 * Éditeurs des analyses par sorte (BAO-22) : en-tête commun (titre, enregistrement avec la révision lue, archivage et
 * restauration), puis le contenu de la sorte. En lecture seule : aucun champ ni bouton, le contenu seul.
 *
 * Révision (relance 1) : l'éditeur garde la dernière version connue de l'analyse, celle rendue par `analysis.update`,
 * `archive` ou `restore`, sans attendre le rechargement de la liste : un second « Enregistrer » envoie la révision à jour
 * (jamais un `CONFLICT` à tort), et « Enregistré. » reste affiché (l'éditeur n'est plus recréé à chaque révision). Une version
 * plus récente reçue d'ailleurs est reprise si rien n'est en cours de saisie ; sinon la saisie est gardée et l'écran le dit.
 */
import { useId, useState, type ReactNode } from 'react';
import { ANALYSIS_KIND_LABELS, SWOT_BOX_LABELS, SWOT_BOXES, type AnalysisData, type DecisionMatrixData, type IshikawaData, type ParetoData, type SwotBox, type SwotData } from '../../../core/analyses/model';
import type { OpportunityData } from '../../../core/analyses/opportunity';
import type { AnalysisRecord } from '../../../core/contracts/api/analyses';
import { ApiError, call, toApiError } from '../../api/client';
import { DraftNotKept, ownCopy, SAME_AS_SAVED, useDraftCopy, WaitingDrafts, type DraftCopy } from '../../components/draft-copy';
import { useDirtyGuard, useLockSave } from '../../components/leave-guard';
import { Badge, Button, ErrorBanner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { BLANK_LINES_NOTE, cleanIshikawa, cleanMatrix, cleanOpportunity, cleanPareto, cleanSwot, localDayText } from './analyses-text';
import { DecisionMatrixContent } from './DecisionMatrixContent';
import { IshikawaContent } from './IshikawaContent';
import { OpportunityContent } from './OpportunityContent';
import { OpportunityExport } from './OpportunityExport';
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
  decision_matrix: { render: (p) => <DecisionMatrixContent {...p} />, clean: cleanMatrix } satisfies KindEditor<DecisionMatrixData>,
  opportunity: { render: (p) => <OpportunityContent {...p} />, clean: cleanOpportunity } satisfies KindEditor<OpportunityData>,
};

function readKept(draft: DraftCopy): { title: string; data: AnalysisData } {
  try {
    const kept = JSON.parse(draft.content) as { title?: unknown; data?: unknown } | null;
    if (typeof kept?.title === 'string' && typeof kept.data === 'object' && kept.data !== null) return kept as { title: string; data: AnalysisData };
  } catch {
    /* Dit plus bas. */
  }
  throw new ApiError('VALIDATION', 'Ce brouillon est abîmé. L’analyse enregistrée n’a pas changé.');
}

export function AnalysisEditor({ ctx, record, canWrite }: EditorProps) {
  const editor = KIND_EDITORS[record.kind];
  // Dernière version connue : celle reçue, ou celle rendue par la dernière écriture de cet éditeur.
  const [current, setCurrent] = useState(record);
  const [title, setTitle] = useState(record.title);
  const [data, setData] = useState<AnalysisData>(record.data);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const titleId = useId();
  const editable = canWrite && !current.archived && editor !== undefined;
  const dirty = title !== current.title || JSON.stringify(data) !== JSON.stringify(current.data);
  // D-1401 : tout est gardé pendant l'écriture, notes, poids et lignes compris, et se reprend ici après un arrêt ou un verrouillage.
  const unsaved = editable && dirty;
  const kept = JSON.stringify({ title, data });
  const copy = useDraftCopy({ kind: 'analysis', subjectId: current.id, baseVersion: current.rev, dirty, stamp: kept, dropOnExit: true, read: () => kept });
  // Copie refusée : une copie des seuls champs ne rendrait pas ce qui se règle par des listes et des boutons, l'espace reste ouvert.
  // Quitter l'onglet ou changer d'analyse demande aussi avant de perdre la saisie.
  useDirtyGuard(unsaved, undefined, 'refuse', copy);
  useLockSave(unsaved, () => copy.keepNow().then(() => true));
  const resume = (draft: DraftCopy) => {
    const back = readKept(draft);
    if (JSON.stringify(back) === JSON.stringify({ title: current.title, data: current.data })) return SAME_AS_SAVED;
    setSaved(false);
    setTitle(back.title);
    setData(back.data);
    copy.adopt(draft.id);
  };
  const adopt = (r: AnalysisRecord) => {
    setCurrent(r);
    setTitle(r.title);
    setData(r.data);
  };
  // Version plus récente reçue (écriture faite ailleurs) : reprise si rien n'est en cours de saisie.
  const newerElsewhere = record.rev > current.rev;
  if (newerElsewhere && !dirty && !busy) adopt(record);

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
    run(async () => adopt(await call('analysis.update', { projectId: current.projectId, id: current.id, rev: current.rev, title, data: editor ? editor.clean(data) : data })));
  const archive = () => run(async () => adopt(await call('analysis.archive', { projectId: current.projectId, id: current.id, rev: current.rev })));
  const restore = () => run(async () => adopt(await call('analysis.restore', { projectId: current.projectId, id: current.id, rev: current.rev })));

  return (
    <article className="analyses-editor" data-analyses="editeur" data-kind={current.kind} data-rev={current.rev} {...ownCopy(copy)}>
      {editable && !dirty && <WaitingDrafts kind="analysis" subjectId={current.id} latestVersion={current.rev} onResume={resume} />}
      <header className="analyses-head">
        {editable ? (
          <div className="analyses-field">
            <label htmlFor={titleId}>Titre</label>
            <input id={titleId} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} />
          </div>
        ) : (
          <h2>{current.title}</h2>
        )}
        <p className="small muted">
          {ANALYSIS_KIND_LABELS[current.kind]} · créée par {current.createdBy} le {localDayText(current.createdAt)} · modifiée par {current.updatedBy} le{' '}
          {localDayText(current.updatedAt)} {current.archived && <Badge>archivée</Badge>}
        </p>
      </header>
      {editor ? editor.render({ data, editable, onChange: setData, ctx }) : <p className="muted">Cette sorte d’analyse n’est pas encore affichée dans cette version.</p>}
      {current.kind === 'opportunity' && <OpportunityExport record={current} dirty={dirty} />}
      {editable && <DraftNotKept copy={copy} />}
      <ErrorBanner error={error} />
      {newerElsewhere && dirty && (
        <div className="analyses-row" role="status" data-analyses="version-recente">
          <span className="small">Cette analyse a été modifiée ailleurs entre-temps ; votre saisie est gardée à l’écran, mais l’enregistrer serait refusé.</span>
          <Button size="sm" disabled={busy} onClick={() => (setError(null), setSaved(false), adopt(record))}>
            Reprendre la version enregistrée
          </Button>
        </div>
      )}
      {canWrite && (
        <div className="analyses-row" data-analyses="actions">
          {editable && (
            <Button data-shortcut="save" disabled={busy || !dirty} onClick={() => void save()}>
              Enregistrer
            </Button>
          )}
          {current.archived ? (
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
