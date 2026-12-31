/**
 * Rubrique « Rapports » (D-577) : des pages composées sur tous les projets. À la lecture, un clic sur une barre filtre toute la page et
 * chaque valeur montre les lignes d'où elle vient. « Modifier » ouvre la composition : les encarts se glissent et s'étirent à la souris
 * (D-700) ; tout s'y enregistre au fur et à mesure.
 */
import { useEffect, useState } from 'react';
import {
  REPORT_DIM_LABELS,
  REPORT_SHARED_DIMS,
  REPORT_WIDGETS_MAX,
  type PortfolioReport,
  type ReportDefinition,
  type ReportDim,
  type ReportReading,
  type ReportWidget,
  type ReportWidgetResult,
  reportWidgetSize,
} from '../../../../core/contracts/api/portfolio-reports';
import { nameTaken } from '../../../../core/portfolio/names';
import { filterLabel, widgetTitle } from '../../../../core/portfolio/reporting';
import { emptyReport, newReportWidget, REPORT_TEMPLATES } from '../../../../core/portfolio/report-templates';
import { call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { jsonEqual } from '../../../../core/domain/canonical';
import { tracked, trackChange, trackStep, type Tracked, type UndoStep } from '../../../components/undo/undo-history';
import { UndoButtons } from '../../../components/undo/UndoButtons';
import { BlockGrid } from '../../../components/blocks/BlockGrid';
import { useCommitField } from '../../../components/commit-field';
import { afterLeaveGuards } from '../../../components/leave-guard';
import { askConfirm } from '../../../components/confirm-dialog';
import { OtherActions } from '../../../components/OtherActions';
import { RowsDialog } from '../../../components/report/RowsDialog';
import { WidgetCard } from '../../../components/report/WidgetCard';
import { WidgetDialog, type ChartScope } from '../../../components/report/WidgetDialog';
import { ScreenExportButton } from '../../../components/print/ScreenExportDialog';
import { PageExport, PageExportSlot } from '../../../components/page-actions';
import { Button, EmptyState, ErrorBanner, FormField, Modal, Spinner } from '../../../components/ui';
import { UncountedNotice } from '../../../components/UncountedNotice';
import { READ_LOADING } from '../../../components/query-state';
import { useRunner } from '../../../components/use-runner';
import { useSaveQueue } from '../../../components/use-save-queue';
import { KEEP_ENTRY } from '../../../components/work-templates/KeepTemplateDialog';
import { templateHint, useWorkTemplates } from '../../../components/work-templates/use-work-templates';
import { readReportAnchor, sectionAnchorOf, useNavigation } from '../../../shell/navigation';
import { todayIso } from '../shared';
import { PROPOSE_ENTRY, useHasAssistant } from '../../../components/ai-propose/use-proposal';
import { DEPOSIT_ENTRY, DepositDialog, DepositLine, useReportDeposit } from './ReportDeposit';
import { ProposeReportDialog } from './ProposeReportDialog';
import { KeepReportDialog } from './KeepReportDialog';
import '../demand.css';
import '../demand-frise.css';
import './reports-frise.css';

interface RowsTarget {
  widgetId: string;
  group?: string | undefined;
  split?: string | undefined;
}

/** Dernier rapport ouvert sur ce poste ; sans mémoire disponible, le premier. */
const LAST_KEY = 'project-os.rapports.dernier';
const remembered = (): string | null => {
  try {
    return window.localStorage.getItem(LAST_KEY);
  } catch {
    return null;
  }
};

export function ReportsPage() {
  const today = todayIso();
  const q = useQuery(() => call('portfolio.reports', undefined), []);
  const edits = useSaveQueue<PortfolioReport>((r) => call('portfolio.saveReport', { id: r.id, rev: r.rev, name: r.name, definition: r.definition }), q.reload);
  const actions = useRunner({ once: true });
  const [chosenId, setChosenId] = useState<string | null>(remembered);
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [describing, setDescribing] = useState(false);
  const all = (q.data ?? []).map(edits.shown);
  const active = all.filter((r) => r.archivedAt === null);
  const archived = all.filter((r) => r.archivedAt !== null);
  const current = active.find((r) => r.id === chosenId) ?? active[0] ?? null;

  const choose = (id: string) => {
    setChosenId(id);
    setEditing(false);
    try {
      window.localStorage.setItem(LAST_KEY, id);
    } catch {
      // Sans mémoire disponible, le premier rapport s'ouvrira.
    }
  };
  const { route } = useNavigation();
  useEffect(() => {
    // Rapport désigné par « Rappels » (D-1545).
    const asked = readReportAnchor(sectionAnchorOf(route, 'reports'));
    if (asked) choose(asked);
  }, [route]);
  const create = (name: string, definition: ReportDefinition, edit: boolean) =>
    actions.run(async () => {
      await edits.settled();
      const stem = name.slice(0, 114);
      let free = stem;
      for (let n = 2; nameTaken('Un rapport', free, all, null); n += 1) free = `${stem} ${n}`;
      const r = await call('portfolio.saveReport', { name: free, definition });
      choose(r.id);
      setCreating(false);
      setDescribing(false);
      setEditing(edit);
    });
  const archive = (id: string, value: boolean) =>
    actions.run(async () => {
      await edits.settled();
      await call('portfolio.archiveReport', { id, archived: value });
      setEditing(false);
    });
  const [exportSlot, setExportSlot] = useState<HTMLElement | null>(null);
  const starters = <Starters busy={actions.busy} onPick={create} onDescribe={() => { setCreating(false); setDescribing(true); }} />;

  return (
    <div className="page demands reports">
      <header className="page-header">
        <div>
          <h1>Rapports</h1>
          <p className="muted">Tous les projets en une page. Cliquez une barre pour filtrer, un nombre pour voir d’où il vient.</p>
        </div>
        <div className="page-header-actions">
          {current && !editing && (
            <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" onClick={() => setCreating(true)}>
              Nouveau rapport
            </Button>
          )}
          <span className="page-export" ref={setExportSlot} />
        </div>
      </header>
      <ErrorBanner error={q.error} />
      <ErrorBanner error={edits.error} />
      <ErrorBanner error={actions.error} />
      {!q.data ? (
        !q.error && <Spinner />
      ) : !current ? (
        <EmptyState title="Par quel rapport commencer ?">{starters}</EmptyState>
      ) : (
        <>
          {active.length > 1 && (
            <div role="group" aria-label="Choisir un rapport" className="report-tabs">
              {active.map((r) => (
                <Button key={r.id} size="sm" aria-pressed={r.id === current.id} onClick={() => afterLeaveGuards(() => choose(r.id))}>
                  {r.name}
                </Button>
              ))}
            </div>
          )}
          <PageExportSlot value={exportSlot}>
          <ReportView
            key={current.id}
            report={current}
            today={today}
            editing={editing}
            onEditing={setEditing}
            onChange={(patch) => edits.change(q.data!.find((r) => r.id === current.id)!, patch)}
            settled={edits.settled}
            refuseName={(name) => nameTaken('Un rapport', name, active, current.id)}
            onArchive={() => void archive(current.id, true)}
            onCopy={() => void create(`${current.name.slice(0, 106)} (copie)`, current.definition, true)}
          />
          </PageExportSlot>
        </>
      )}
      {archived.length > 0 && (
        <OtherActions label={`Rapports mis de côté (${archived.length})`} testId="rapports-de-cote">
          <ul className="demand-program-list">
            {archived.map((r) => (
              <li key={r.id}>
                {r.name}{' '}
                <Button size="sm" disabled={actions.busy} onClick={() => void archive(r.id, false)} aria-label={`Remettre ${r.name}`}>
                  Remettre
                </Button>
              </li>
            ))}
          </ul>
        </OtherActions>
      )}
      {creating && (
        <Modal title="Nouveau rapport" onClose={() => setCreating(false)}>
          {starters}
        </Modal>
      )}
      {describing && (
        <ProposeReportDialog
          pickLabel="Créer ce rapport"
          room={REPORT_WIDGETS_MAX}
          onClose={() => setDescribing(false)}
          error={actions.error}
          onPick={(title, widgets) => void create(title || 'Mon rapport', emptyReport('€', widgets), true)}
        />
      )}
    </div>
  );
}

function Starters({ busy, onPick, onDescribe }: { busy: boolean; onDescribe: () => void; onPick: (name: string, definition: ReportDefinition, edit: boolean) => Promise<unknown> }) {
  const own = useWorkTemplates('report');
  const hasAssistant = useHasAssistant();
  const { run, error } = useRunner({ once: true });
  /** D-715 : modèle gardé dans le Studio ; le rapport en est une copie. */
  const pickOwn = (id: string) =>
    run(async () => {
      const { title, content } = await call('worktemplate.read', { id });
      if (content.kind === 'report') await onPick(title.slice(0, 114), content.definition, false);
    });
  return (
    <div className="report-starters">
      <ErrorBanner error={error ?? own.error} />
      {REPORT_TEMPLATES.map((t) => (
        <button key={t.key} type="button" disabled={busy} onClick={() => void onPick(t.name, emptyReport('€', t.widgets), false)}>
          <strong>{t.name}</strong>
          <span>{t.hint}</span>
        </button>
      ))}
      {(own.data ?? []).map((t) => (
        <button key={t.id} type="button" disabled={busy} onClick={() => void pickOwn(t.id)}>
          <strong>{t.title}</strong>
          <span>{templateHint(t)}</span>
        </button>
      ))}
      <button type="button" disabled={busy} onClick={() => void onPick('Mon rapport', emptyReport('€'), true)}>
        <strong>Rapport vide</strong>
        <span>Choisissez vous-même chaque encart.</span>
      </button>
      {hasAssistant && (
        <button type="button" disabled={busy} onClick={onDescribe}>
          <strong>{PROPOSE_ENTRY}</strong>
          <span>Vous choisissez les encarts à garder.</span>
        </button>
      )}
    </div>
  );
}

/** Ce qu'une personne change dans un rapport. */
type Shown = Pick<PortfolioReport, 'name' | 'definition'>;

function ReportView({
  report,
  today,
  editing,
  onEditing,
  onChange,
  settled,
  refuseName,
  onArchive,
  onCopy,
}: {
  report: PortfolioReport;
  today: string;
  editing: boolean;
  onEditing: (on: boolean) => void;
  onChange: (patch: Partial<PortfolioReport>) => void;
  settled: (id: string) => Promise<{ refused: unknown }>;
  /** Phrase de refus si un autre rapport porte déjà ce nom. */
  refuseName: (name: string) => string | undefined;
  onArchive: () => void;
  onCopy: () => void;
}) {
  const def = report.definition;
  const [reading, setReading] = useState<ReportReading[]>([]);
  const [rows, setRows] = useState<RowsTarget | null>(null);
  const [keeping, setKeeping] = useState(false);
  const [describing, setDescribing] = useState(false);
  const [depositing, setDepositing] = useState(false);
  const deposit = useReportDeposit(report.id);
  /** Le fichier porte ce que l'écran montre : la composition en cours d'enregistrement passe d'abord. */
  const saved = async () => {
    const { refused } = await settled(report.id);
    if (refused) throw refused;
  };
  const hasAssistant = useHasAssistant();
  const [setting, setSetting] = useState<{ widget: ReportWidget; isNew: boolean } | null>(null);
  const run = useQuery(async () => ({ ...(await call('portfolio.runReport', { today, definition: def, reading })), of: def }), [today, JSON.stringify([{ ...def, widgets: def.widgets.map(({ size: _s, wide: _w, ...w }) => w) }, reading])]);
  // Chaque résultat garde le cadre qui l'a donné : pendant un nouveau calcul, l'ancien dessin garde ses propres réglages.
  const results = new Map((run.data?.widgets ?? []).map((r, i) => [r.id, { r, of: run.data!.of.widgets[i]! }]));
  const labelOf = (dim: ReportDim, keys: readonly string[]) => keys.map((k) => picked[`${dim}:${k}`] ?? (run.data ? filterLabel(run.data, dim, k) : '…')).join(', ');
  const [picked, setPicked] = useState<Record<string, string>>({});

  // « Annuler » (D-1109). Le rapport s'enregistre à chaque geste : la pile ne vaut que tant que l'écran montre ce qu'elle a laissé, sinon elle
  // effacerait le changement d'une autre personne ou celui d'un refus.
  const [trace, setTrace] = useState<Tracked<Shown>>(() => tracked({ name: report.name, definition: def }));
  const onScreen: Shown = { name: report.name, definition: def };
  const undoable = jsonEqual(trace.now, onScreen) ? trace : tracked(onScreen);
  const change = (patch: Partial<Shown>) => {
    setTrace(trackChange(undoable, { ...onScreen, ...patch }, null, Date.now()));
    onChange(patch);
  };
  const stepBack = (step: UndoStep) => {
    const next = trackStep(undoable, step);
    setTrace(next);
    onChange(next.now);
  };
  const setDef = (patch: Partial<ReportDefinition>) => change({ definition: { ...def, ...patch } });
  const setFilter = (dim: ReportDim, key: string | null) => setReading((list) => [...list.filter((f) => f.dim !== dim), ...(key === null ? [] : [{ dim, keys: [key] }])]);
  const isShared = (d: ReportDim) => (REPORT_SHARED_DIMS as readonly ReportDim[]).includes(d);

  const pick = (w: ReportWidget, r: ReportWidgetResult, index: number) => {
    const g = r.groups[index];
    if (!g || w.group === null) return;
    if (g.others) return setRows({ widgetId: w.id, group: g.key });
    const dim = w.group;
    const same = (f: ReportReading) => f.dim === dim && (isShared(dim) || f.source === w.source);
    setPicked((p) => ({ ...p, [`${dim}:${g.key}`]: g.label }));
    // Un second clic sur la même valeur remet tout.
    setReading((list) => (list.some((f) => same(f) && f.keys.join() === g.key) ? list.filter((f) => !same(f)) : [...list.filter((f) => !same(f)), { dim, keys: [g.key], ...(isShared(dim) ? {} : { source: w.source }) }]));
  };
  // La case « Sur toute la largeur » dit la place du moment ; la changer reprend une place ordinaire.
  const openWidget = (w: ReportWidget) => setSetting({ widget: { ...w, wide: reportWidgetSize(w).w === 12 }, isNew: false });
  const saveWidget = ({ size, ...rest }: ReportWidget) => {
    const w: ReportWidget = size && rest.wide === setting!.widget.wide ? { ...rest, size } : rest;
    setDef({ widgets: setting!.isNew ? [...def.widgets, w] : def.widgets.map((x) => (x.id === w.id ? w : x)) });
    setSetting(null);
  };
  const scope: ChartScope = {
    project: false,
    run: async (w) => ({ ...(await call('portfolio.runReport', { today, definition: { ...def, widgets: [{ wide: false, ...w }] }, reading: [] })), currency: def.currency }),
    runKey: JSON.stringify([today, { ...def, widgets: [] }]),
  };
  const keepable = reading.filter((f) => isShared(f.dim) && f.dim !== 'person');
  const closedOnly = !def.includeClosed && def.filters.some((f) => run.data?.filterNames.some((n) => n.dim === f.dim && n.why === 'closed' && f.keys.includes(n.key)));
  const remove = async (w: ReportWidget, title: string) => {
    const ok = await askConfirm({ title: 'Retirer cet encart ?', message: `L’encart « ${title} » et ses réglages quittent ce rapport. Vos projets ne changent pas.`, confirmLabel: 'Retirer', cancelLabel: 'Garder l’encart' });
    if (ok) setDef({ widgets: def.widgets.filter((x) => x.id !== w.id) });
  };
  const usesAmounts = def.widgets.some((w) => w.measures.some((m) => ['planned', 'committed', 'actual', 'cost'].includes(m)));
  const currencies = [...new Set([def.currency, ...(run.data?.currencies ?? [])])];

  return (
    <div data-rapport={report.name}>
      <div className="report-toolbar">
        {REPORT_SHARED_DIMS.map((d) => {
          const present = run.data?.options[d] ?? [];
          const value = reading.find((f) => f.dim === d)?.keys[0];
          // Un choix qui ne compte plus rien (projet clôturé entre-temps) reste nommé dans la liste.
          const options = value === undefined || !run.data || present.some((o) => o.key === value) ? present : [...present, { key: value, label: labelOf(d, [value]) }];
          if (options.length < 2 && value === undefined) return null;
          return (
            <select key={d} aria-label={REPORT_DIM_LABELS[d]} value={value === undefined ? 'tous' : `=${value}`} onChange={(e) => setFilter(d, e.target.value === 'tous' ? null : e.target.value.slice(1))}>
              <option value="tous">{`${REPORT_DIM_LABELS[d]} : sans filtre`}</option>
              {options.map((o) => (
                <option key={o.key} value={`=${o.key}`}>
                  {o.label}
                </option>
              ))}
            </select>
          );
        })}
        {reading
          .filter((f) => !isShared(f.dim))
          .map((f) => (
            <button key={`${f.dim}${f.source}`} type="button" className="report-chip" onClick={() => setReading((list) => list.filter((x) => x !== f))} aria-label={`Retirer le filtre ${labelOf(f.dim, f.keys)}`}>
              {labelOf(f.dim, f.keys)} ×
            </button>
          ))}
        {reading.length > 0 && (
          <Button size="sm" variant="ghost" onClick={() => setReading([])}>
            Tout afficher
          </Button>
        )}
        <span className="report-end">
          {editing ? (
            <>
              <UndoButtons history={undoable.history} onStep={stepBack} />
              <Button size="sm" onClick={() => afterLeaveGuards(() => (setTrace(tracked(onScreen)), onEditing(false)))}>
                Terminer
              </Button>
              {hasAssistant && def.widgets.length < REPORT_WIDGETS_MAX && <Button size="sm" onClick={() => setDescribing(true)}>{PROPOSE_ENTRY}</Button>}
              {def.widgets.length < REPORT_WIDGETS_MAX && (
                <Button variant="primary" onClick={() => setSetting({ widget: newReportWidget(def), isNew: true })}>
                  Ajouter un encart
                </Button>
              )}
            </>
          ) : (
            <>
              {def.widgets.length > 0 && (
                <PageExport><ScreenExportButton
                  testId="rapport"
                  title="Exporter le rapport"
                  intro={`Les valeurs du rapport « ${report.name} », avec les filtres affichés.`}
                  fileStem={`${report.name} ${today}`}
                  other={deposit ? undefined : { label: DEPOSIT_ENTRY, onSelect: () => setDepositing(true) }}
                  onExport={async (format, target) => {
                    await saved();
                    return call('documents.exportSheet', { sheet: { kind: 'report', id: report.id, reading }, today, format, targetPath: target.path, overwrite: target.replaceConfirmed });
                  }}
                /></PageExport>
              )}
              <Button size="sm" onClick={() => onEditing(true)}>
                Modifier
              </Button>
            </>
          )}
        </span>
      </div>
      {deposit && !editing && <DepositLine key={report.id} deposit={deposit} settled={saved} onSettings={() => setDepositing(true)} />}
      {def.filters.length > 0 && run.data && (
        <p className="report-kept">
          Ce rapport ne montre que : {def.filters.map((f) => f.keys.map((k) => filterLabel(run.data!, f.dim, k)).join(', ')).join(' ; ')}.{' '}
          {closedOnly && (
            <button type="button" className="link-button" onClick={() => setDef({ includeClosed: true })}>
              Compter aussi les projets clôturés
            </button>
          )}{' '}
          {editing && (
            <button type="button" className="link-button" onClick={() => setDef({ filters: [] })}>
              Tout reprendre
            </button>
          )}
        </p>
      )}
      {editing && (
        <div className="report-edit">
          <NameField key={report.name} value={report.name} refuse={refuseName} onCommit={(name) => change({ name })} />
          {usesAmounts && currencies.length > 1 && (
            <FormField label="Devise des montants" htmlFor="rep-currency">
              <select id="rep-currency" value={def.currency} onChange={(e) => setDef({ currency: e.target.value })}>
                {currencies.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </FormField>
          )}
          <label className="report-wide">
            <input type="checkbox" checked={def.includeClosed} onChange={(e) => setDef({ includeClosed: e.target.checked })} /> Compter aussi les projets clôturés et archivés
          </label>
          {keepable.length > 0 && (
            <Button
              size="sm"
              onClick={() => {
                const kept = new Set(keepable.map((f) => f.dim));
                setDef({ filters: [...def.filters.filter((f) => !kept.has(f.dim)), ...keepable.map(({ dim, keys }) => ({ dim, keys }))] });
                setReading((list) => list.filter((f) => !kept.has(f.dim)));
              }}
            >
              Garder ces filtres dans le rapport
            </Button>
          )}
        </div>
      )}
      <ErrorBanner error={run.error} />
      <UncountedNotice counts={run.data?.unreadable} />
      {def.widgets.length === 0 ? (
        <EmptyState title="Ce rapport est vide">{editing ? 'Ajoutez un premier encart : un nombre, des barres, une courbe ou un tableau.' : 'Choisissez « Modifier » pour y ajouter des encarts.'}</EmptyState>
      ) : !run.data ? (
        !run.error && <Spinner />
      ) : (
        <BlockGrid
          label={`Encarts du rapport « ${report.name} »`}
          editing={editing}
          onOrder={(ids) => setDef({ widgets: ids.map((id) => def.widgets.find((w) => w.id === id)!) })}
          onSize={(id, size) => setDef({ widgets: def.widgets.map((w) => (w.id === id ? { ...w, size } : w)) })}
          blocks={def.widgets.map((w) => {
            const known = results.get(w.id);
            const title = known?.r.title ?? widgetTitle(w);
            const size = reportWidgetSize(w);
            return {
              id: w.id,
              label: title,
              size,
              entries: [
                { key: 'settings', label: 'Régler…', onSelect: () => openWidget(w) },
                { key: 'remove', label: 'Retirer', onSelect: () => void remove(w, title) },
              ],
              // Un cadre à peine ajouté attend son premier calcul.
              render: (room) =>
                !known ? (
                  <p className="muted">{READ_LOADING}</p>
                ) : (
                  <WidgetCard
                    widget={known.of}
                    result={known.r}
                    currency={run.data!.of.currency}
                    wide={size.w >= 9}
                    room={room}
                    onPick={(index) => pick(known.of, known.r, index)}
                    onRows={(group, split) => setRows({ widgetId: w.id, ...(group === undefined ? {} : { group }), ...(split === undefined ? {} : { split }) })}
                  />
                ),
            };
          })}
        />
      )}
      {editing && (
        <OtherActions what="Copier, garder comme modèle, mettre de côté" testId="rapport-gestes">
          <Button size="sm" onClick={() => afterLeaveGuards(onCopy)}>
            Copier ce rapport
          </Button>{' '}
          <Button size="sm" disabled={def.widgets.length === 0} onClick={() => afterLeaveGuards(() => setKeeping(true))}>
            {KEEP_ENTRY}
          </Button>{' '}
          <Button size="sm" onClick={() => afterLeaveGuards(onArchive)}>
            Mettre ce rapport de côté
          </Button>
        </OtherActions>
      )}
      {setting && <WidgetDialog widget={setting.widget} isNew={setting.isNew} scope={scope} onClose={() => setSetting(null)} onSave={saveWidget} />}
      {describing && (
        <ProposeReportDialog
          pickLabel="Ajouter au rapport"
          room={REPORT_WIDGETS_MAX - def.widgets.length}
          onClose={() => setDescribing(false)}
          onPick={(_title, widgets) => {
            setDescribing(false);
            // Un repère libre pour chacun : ceux de la proposition repartent de 1.
            setDef({ widgets: widgets.reduce((all, w) => [...all, { ...w, id: newReportWidget({ ...def, widgets: all }).id }], def.widgets) });
          }}
        />
      )}
      {depositing && <DepositDialog reportId={report.id} name={report.name} deposit={deposit} filtered={reading.length > 0} settled={saved} onClose={() => setDepositing(false)} />}
      {keeping && <KeepReportDialog name={report.name} definition={def} onClose={() => setKeeping(false)} />}
      {rows && (
        <RowsDialog
          read={() => call('portfolio.reportRows', { today, definition: def, reading, ...rows })}
          readKey={JSON.stringify([today, def, reading, rows])}
          currency={def.currency}
          onClose={() => setRows(null)}
        />
      )}
    </div>
  );
}

function NameField({ value, refuse, onCommit }: { value: string; refuse: (name: string) => string | undefined; onCommit: (name: string) => void }) {
  const [text, setText] = useState(value);
  const [error, setError] = useState<string | undefined>();
  const next = text.trim() || value;
  const problem = next === value ? undefined : refuse(next);
  const commit = () => {
    setError(problem);
    if (problem) return;
    setText(next);
    if (next !== value) onCommit(next);
  };
  const leave = useCommitField({ pending: next !== value, valid: !problem, commit });
  return (
    <FormField label="Nom du rapport" htmlFor="rep-name" error={error}>
      <input id="rep-name" value={text} maxLength={120} aria-invalid={error ? true : undefined} onChange={(e) => setText(e.target.value)} onBlur={leave} onKeyDown={(e) => e.key === 'Enter' && leave()} />
    </FormField>
  );
}
