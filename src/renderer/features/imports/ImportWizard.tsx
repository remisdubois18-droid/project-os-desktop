/**
 * Assistant d'import d'un projet déjà commencé (UC-06), en quatre étapes :
 * 1) projet (existant ou nouveau, créé seulement à l'exécution), fichier et type d'élément ;
 * 2) correspondances proposées puis modifiables (colonnes, statuts, options), encodage et séparateur ;
 * 3) aperçu ligne par ligne (valeurs converties, erreurs expliquées, rapprochements, décision par ligne) ;
 * 4) exécution confirmée puis compte rendu exportable.
 * Aucune écriture avant la confirmation : chaque étape appelle `imports.preview`, qui n'écrit rien.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ImportBatchDetail,
  ImportDecision,
  ImportPreview,
  ImportRowPreview,
  ImportRowStatus,
  ImportSettings,
  ImportTarget,
} from '../../../core/contracts/api/imports';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { useLockGuard } from '../../components/leave-guard';
import { plural } from '../../components/text';
import { Badge, Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { isPlannerHeader } from '../../../core/imports/board-planner';
import { DELIMITER_LABELS } from '../../../core/imports/csv';
import { AMBIGUOUS_DATES_PREFIX, AMBIGUOUS_NUMBERS_PREFIX } from '../../../core/imports/plan';
import { latestPublishedMethods } from '../projects/method-choices';
import { BatchReport } from './BatchReport';
import { progressText } from '../../../core/imports/progress';
import { schedulingText } from '../../../core/imports/scheduling';
import { sharesText } from '../../../core/imports/several-people';
import { ImportHierarchyField } from '../projects/wbs/ImportHierarchyField';
import { ImportProgressField, referenceRowsText } from '../projects/wbs/ImportProgressField';
import { ImportMilestoneField } from '../projects/wbs/ImportMilestoneField';
import { ImportLinksField, ImportLinksSummaryView, linksOnlyConfirm } from '../projects/wbs/ImportLinksField';
import { SavedMappingBar, ToolProfileBar } from './SavedMappingBar';

export const STATUS_LABELS: Record<ImportRowStatus, string> = {
  create: 'À créer',
  update: 'À mettre à jour',
  unchanged: 'Inchangée',
  skip: 'Ignorée',
  error: 'En erreur',
};
const STATUS_TONES: Record<ImportRowStatus, string> = { create: 'success', update: 'info', unchanged: 'neutral', skip: 'neutral', error: 'warning' };
const DECISION_LABELS: Record<ImportDecision, string> = { create: 'Créer', update: 'Mettre à jour', skip: 'Ignorer' };

/** Libellé d'une décision du menu de l'aperçu : sur une ligne inchangée, « Mettre à jour » n'écrit rien, et le dit. */
/**
 * Proposition générique affichée sous une colonne, ou `null` : quand un profil d'outil est appliqué, une colonne qu'il laisse
 * « Ne pas importer » n'a pas de destination applicable (le profil ne l'accepte pas), la proposition générique serait trompeuse.
 */
export function columnProposal(c: { target: string; suggested: string }, targets: readonly { key: string; label: string }[], profileApplied: boolean): string | null {
  if (!c.suggested || c.suggested === c.target) return null;
  if (profileApplied && c.target === '') return null;
  return targets.find((t) => t.key === c.suggested)?.label ?? null;
}

export function decisionOptionLabel(d: ImportDecision, row: { status: ImportRowStatus; proposed: ImportDecision | null }): string {
  if (d !== row.proposed) return DECISION_LABELS[d];
  return d === 'update' && row.status === 'unchanged' ? `${DECISION_LABELS[d]} (rien à modifier)` : `${DECISION_LABELS[d]} (proposé)`;
}
const ENCODING_LABELS: Record<string, string> = { 'utf-8': 'UTF-8', 'windows-1252': 'Windows-1252', 'utf-16le': 'UTF-16', 'utf-16be': 'UTF-16 (big-endian)' };
const CSV_FILTERS = [
  { name: 'Fichiers CSV, texte ou classeurs XLSX', extensions: ['csv', 'txt', 'tsv', 'xlsx'] },
  { name: 'Contacts (vCard), agenda (ICS) et planification (MPX, XML de projet)', extensions: ['vcf', 'mpx', 'xml', 'ics'] },
  { name: 'Bases Access (MDB et ACCDB)', extensions: ['mdb', 'accdb'] },
  { name: 'Bases OpenDocument (ODB)', extensions: ['odb'] },
  { name: 'Tous les fichiers', extensions: ['*'] },
];

const FORMAT_LABELS: Record<string, string> = { ics: 'agenda iCalendar', vcf: 'contacts vCard', mpx: 'planification MPX', mspdi: 'XML de projet' };
/** Nombre écrit comme dans les messages de l'import (« 5 000 », espace fine insécable ; MC19-R-7). */
const fr = (n: number): string => n.toLocaleString('fr-FR');

type Step = 'source' | 'mapping' | 'preview' | 'done';

/** Copie des paramètres sans certaines clés (ex. correspondances à reproposer après un changement de séparateur). */
function omit(settings: ImportSettings, ...keys: (keyof ImportSettings)[]): ImportSettings {
  const copy = { ...settings };
  for (const k of keys) delete copy[k];
  return copy;
}

const isBoardFile = (error: ApiError | null): boolean => (error?.details as { board?: unknown } | undefined)?.board !== undefined;

function StepIndicator({ step }: { step: Step }) {
  const steps: { key: Step; label: string }[] = [
    { key: 'source', label: 'Projet et fichier' },
    { key: 'mapping', label: 'Correspondances' },
    { key: 'preview', label: 'Aperçu' },
    { key: 'done', label: 'Compte rendu' },
  ];
  const index = steps.findIndex((s) => s.key === step);
  return (
    <ol className="imports-steps" aria-label="Étapes de l’import">
      {steps.map((s, i) => (
        <li key={s.key} className={i === index ? 'imports-step-current' : i < index ? 'imports-step-done' : ''} aria-current={i === index ? 'step' : undefined}>
          <span className="imports-step-index">{i + 1}</span> {s.label}
        </li>
      ))}
    </ol>
  );
}

export function ImportWizard({ fixedProjectId, onFinished, onOpenProject, onBoard }: { fixedProjectId?: string; onFinished?: () => void; onOpenProject?: (projectId: string) => void; /** D-1530 : reprendre en entier le tableau de ce fichier. */ onBoard: (path: string) => void }) {
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), []);
  const accessReader = useQuery(() => call('imports.accessStatus', {}), [], exceptProjectContent);
  const odbReader = useQuery(() => call('imports.odbStatus', { refresh: true }), [], () => false);
  // Lecteur de Project OS (D-751) : rien à installer ni à réessayer, donc rien à dire ici.
  const odbBuiltIn = !!odbReader.data?.component && 'readerVersion' in odbReader.data.component;
  const methods = useQuery(() => call('methods.list'), [], exceptProjectContent);
  const [step, setStep] = useState<Step>('source');
  const [mode, setMode] = useState<'existing' | 'new'>('existing');
  const [projectId, setProjectId] = useState<string>(fixedProjectId ?? '');
  const [newName, setNewName] = useState('');
  const [methodKey, setMethodKey] = useState('');
  const [sourcePath, setSourcePath] = useState('');
  const [typeKey, setTypeKey] = useState('');
  const [settings, setSettings] = useState<ImportSettings>({});
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState<ImportBatchDetail | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  // Verrouillage de l'espace (FDP-04) : correspondances et décisions ligne à ligne, qu'une copie des champs ne rendrait pas.
  useLockGuard(step === 'mapping' || step === 'preview', 'refuse');

  const methodChoices = useMemo(() => latestPublishedMethods(methods.data ?? []), [methods.data]);
  const selectedProjectId = fixedProjectId ?? (projectId || projects.data?.[0]?.id || '');
  const selectedMethod = methodKey || methodChoices[0]?.key || '';
  const selectedMethodVersion = methodChoices.find((m) => m.key === selectedMethod)?.version;
  const definition = useQuery(async () => {
    if (mode === 'existing' || fixedProjectId) return selectedProjectId ? (await call('projects.get', { id: selectedProjectId })).method.definition : undefined;
    return selectedMethod && selectedMethodVersion ? (await call('methods.get', { key: selectedMethod, version: selectedMethodVersion })).definition : undefined;
  }, [mode, selectedProjectId, selectedMethod, selectedMethodVersion, fixedProjectId]);
  const types = definition.data?.objectTypes.filter((t) => !t.traits.includes('document')) ?? [];
  const selectedType = types.some((t) => t.key === typeKey) ? typeKey : (types[0]?.key ?? '');

  const target: ImportTarget | null =
    mode === 'existing' || fixedProjectId
      ? selectedProjectId
        ? { projectId: selectedProjectId }
        : null
      : newName.trim() && selectedMethod
        ? { newProject: { name: newName.trim(), methodKey: selectedMethod, ...(selectedMethodVersion ? { methodVersion: selectedMethodVersion } : {}) } }
        : null;

  /** Recalcule l'aperçu (aucune écriture) avec les paramètres donnés. */
  const analyse = async (next: ImportSettings, nextStep?: Step) => {
    if (!target || !sourcePath.trim() || !selectedType) return;
    const g = ++generation.current;
    setBusy(true);
    setError(null);
    try {
      const p = await call('imports.preview', { target, sourcePath: sourcePath.trim(), typeKey: selectedType, settings: next });
      if (g !== generation.current) return;
      setSettings(next);
      setPreview(p);
      if (nextStep) setStep(nextStep);
    } catch (e) {
      if (g === generation.current) setError(toApiError(e));
    } finally {
      if (g === generation.current) setBusy(false);
    }
  };

  const browse = async () => {
    try {
      const chosen = await call('shell.chooseFile', { title: 'Choisir le fichier à importer', filters: CSV_FILTERS });
      if (chosen) setSourcePath(chosen);
    } catch (e) {
      setError(toApiError(e));
    }
  };

  const execute = async (confirmDecisionsTaken: boolean) => {
    if (!preview || !target) return;
    setBusy(true);
    setError(null);
    try {
      const batch = await call('imports.execute', {
        target,
        sourcePath: sourcePath.trim(),
        typeKey: selectedType,
        settings,
        fingerprint: preview.fingerprint,
        ...(confirmDecisionsTaken ? { confirmDecisionsTaken } : {}),
      });
      setResult(batch);
      setStep('done');
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const restart = () => {
    setStep('source');
    setPreview(null);
    setResult(null);
    setSettings({});
    setError(null);
  };

  if (projects.error) return <ErrorBanner error={projects.error} />;
  if (!projects.data || !methods.data) return methods.failed ? null : <Spinner />;

  return (
    <div className="imports-wizard">
      <StepIndicator step={step} />
      <ErrorBanner error={error} />
      {/* MC-13 : l'export JSON de Trello n'est pas un tableur, il mène à la reprise du tableau. */}
      {isBoardFile(error) && (
        <div className="imports-actions">
          <Button variant="primary" onClick={() => onBoard(sourcePath.trim())}>Reprendre ce tableau en entier…</Button>
        </div>
      )}
      {step === 'mapping' && preview && isPlannerHeader(preview.columns.map((c) => c.header)) && (
        <div className="banner banner-info" role="note">
          Ce fichier vient de Planner. L’import ci-dessous lit ses lignes ; vous pouvez aussi reprendre le tableau entier, avec ses colonnes, étiquettes et cases.{' '}
          <Button size="sm" onClick={() => onBoard(sourcePath.trim())}>Reprendre ce tableau en entier…</Button>
        </div>
      )}
      {step === 'source' && (
        <form
          className="imports-card"
          onSubmit={(e) => {
            e.preventDefault();
            void analyse({}, 'mapping');
          }}
        >
          <h2 data-screen-title>1. Projet, fichier et type d’élément</h2>
          {!fixedProjectId && (
            <fieldset className="imports-fieldset">
              <legend>Projet cible</legend>
              <div className="imports-radios">
                <label>
                  <input type="radio" name="imports-mode" checked={mode === 'existing'} onChange={() => setMode('existing')} /> Projet existant
                </label>
                <label>
                  <input type="radio" name="imports-mode" checked={mode === 'new'} onChange={() => setMode('new')} /> Nouveau projet (créé au moment de l’import)
                </label>
              </div>
              {mode === 'existing' ? (
                projects.data.length === 0 ? (
                  <p className="muted">Aucun projet actif : choisissez « Nouveau projet ».</p>
                ) : (
                  <FormField label="Projet" htmlFor="imports-project">
                    <select id="imports-project" value={selectedProjectId} onChange={(e) => setProjectId(e.target.value)}>
                      {projects.data.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {p.methodName} {p.methodVersion}
                        </option>
                      ))}
                    </select>
                  </FormField>
                )
              ) : (
                <div className="imports-grid">
                  <FormField label="Nom du nouveau projet" htmlFor="imports-new-name" required>
                    <input id="imports-new-name" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={200} />
                  </FormField>
                  <FormField label="Méthode" htmlFor="imports-method">
                    <select id="imports-method" value={selectedMethod} onChange={(e) => setMethodKey(e.target.value)}>
                      {methodChoices.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.name} ({m.version})
                        </option>
                      ))}
                    </select>
                  </FormField>
                </div>
              )}
            </fieldset>
          )}
          <div className="imports-grid">
            <FormField
              label="Fichier à importer"
              htmlFor="imports-file"
              hint="CSV, feuille XLSX, contacts, agenda, planification ou table locale d’une base Access (MDB/ACCDB) ou OpenDocument (ODB)."
              required
            >
              <div className="input-row">
                <input id="imports-file" value={sourcePath} onChange={(e) => setSourcePath(e.target.value)} placeholder="Chemin du fichier" />
                <Button onClick={() => void browse()}>Parcourir…</Button>
              </div>
            </FormField>
            <FormField label="Type d’élément à importer" htmlFor="imports-type" required>
              <select id="imports-type" value={selectedType} onChange={(e) => setTypeKey(e.target.value)} disabled={types.length === 0}>
                {types.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.pluralLabel}
                  </option>
                ))}
              </select>
            </FormField>
          </div>
          {accessReader.data && <p className="small" role="status">{accessReader.data.message}</p>}
          {!odbReader.error && odbReader.data && !odbBuiltIn && <p className="small" role="status">{odbReader.data.message}</p>}
          <ErrorBanner error={odbReader.error} />
          {odbReader.data?.state !== 'unsupported' && !odbBuiltIn && <Button size="sm" onClick={odbReader.reload} disabled={odbReader.loading || busy}>{odbReader.loading ? 'Vérification du lecteur ODB…' : 'Réessayer le lecteur ODB'}</Button>}
          <div className="imports-actions">
            <Button type="submit" variant="primary" disabled={!target || !sourcePath.trim() || !selectedType || busy}>
              {busy ? 'Analyse…' : 'Analyser le fichier'}
            </Button>
            {onFinished && <Button onClick={onFinished}>Annuler</Button>}
          </div>
        </form>
      )}
      {step === 'mapping' && preview && (
        <MappingStep preview={preview} settings={settings} busy={busy} saved={{ target, sourcePath, typeKey: selectedType }} onChange={(s) => void analyse(s)} onBack={() => setStep('source')} onNext={() => (preview.source.format === 'accdb' || preview.source.format === 'odb') ? void analyse({ ...settings, mapping: preview.columns.map((c) => c.target) }, 'preview') : setStep('preview')} />
      )}
      {step === 'preview' && preview && (
        <PreviewStep preview={preview} settings={settings} busy={busy} onChange={(s) => void analyse(s)} onBack={() => setStep('mapping')} onConfirm={(confirmDecisionsTaken) => void execute(confirmDecisionsTaken)} />
      )}
      {step === 'done' && result && (
        <section className="imports-card" aria-labelledby="imports-done-title">
          <h2 id="imports-done-title" data-screen-title>4. Compte rendu</h2>
          <p role="status" className="imports-done">
            Import terminé : {plural(result.counts.created, 'créé', 'créés')}, {plural(result.counts.updated, 'mis à jour', 'mis à jour')}, {plural(result.counts.unchanged, 'inchangé', 'inchangés')}, {plural(result.counts.skipped, 'ignoré', 'ignorés')},{' '}
            {plural(result.counts.error, 'en erreur', 'en erreur')}.
          </p>
          <BatchReport batch={result} />
          <div className="imports-actions">
            {onOpenProject && <Button variant="primary" onClick={() => onOpenProject(result.projectId)}>Ouvrir le projet</Button>}
            <Button onClick={restart}>Nouvel import</Button>
            {onFinished && <Button onClick={onFinished}>Fermer</Button>}
          </div>
        </section>
      )}
    </div>
  );
}

export function SourceSummary({ preview, settings, onChange }: { preview: ImportPreview; settings: ImportSettings; onChange: (s: ImportSettings) => void }) {
  const s = preview.source;
  // Fichier non lu (refus au chargement, QA-05) : aucun résumé de lignes qui contredirait le refus, aucune détection
  // « Détecté : … » affichée (MC18-R-9, fichier trop long compris).
  const unread = s.headerLine === 0 && s.dataRows === 0 && preview.problems.length > 0;
  return (
    <div className="imports-source">
      <p>
        <strong>{s.fileName}</strong>
        {(s.format === 'accdb' || s.format === 'odb') ? ` (${s.format === 'odb' ? 'ODB' : 'Access'}, table « ${s.sheet} »)` : s.format === 'xlsx' ? ` (feuille « ${s.sheet} »)` : s.format === 'mpx' || s.format === 'mspdi' ? ` (${FORMAT_LABELS[s.format]}, table « ${s.sheet} »)` : s.format === 'vcf' || s.format === 'ics' ? ` (${FORMAT_LABELS[s.format]})` : ''} — {unread ? 'aucune ligne lue (voir le problème signalé)' : (
          <>
            {plural(s.dataRows, 'ligne de données', 'lignes de données')} ({(s.format === 'accdb' || s.format === 'odb') ? 'enregistrements de la table' : `en-tête ligne ${fr(s.headerLine)}`}
            {s.emptyLines ? `, ${plural(s.emptyLines, 'ligne vide ignorée', 'lignes vides ignorées')}` : ''})
          </>
        )} — projet « {preview.project.name} »
        {preview.project.isNew ? ' (nouveau, créé à l’import)' : ''} — {preview.type.label}
      </p>
      <div className="imports-grid imports-grid-3">
        {s.format === 'ics' && <p className="small">Les dates et heures sont celles du fichier ; les fuseaux ne sont pas convertis. La fin d’un événement sur journée entière est exclusive. Les agendas récurrents sont refusés pour éviter de perdre leurs occurrences. Choisissez les colonnes à importer ; les autres restent dans le fichier source conservé.</p>}
        {s.format === 'accdb' || s.format === 'odb' ? (
          <div>
            <FormField label={s.format === 'odb' ? 'Table de la base ODB' : 'Table de la base Access'} htmlFor="imports-sheet" hint="Une table locale par import ; les tables liées ne sont pas ouvertes.">
              <select id="imports-sheet" value={s.sheet ?? ''} onChange={(e) => onChange({ ...omit(settings, 'mapping', 'decisions', 'valueMappings'), sheet: e.target.value })}>
                {s.sheets.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </FormField>
            <p className="small">
              Une case sans valeur dans la base ne vide jamais un champ déjà rempli. Un texte vide, ou des blancs au début ou à la fin d’un texte, bloquent l’import : la ligne est indiquée. Pour
              chaque colonne laissée de côté, choisissez « Ne pas importer ».
            </p>
            {(s.access ?? s.odb)?.diagnostics.filter((d) => d.severity === 'warning').map((d, i) => <p key={i} className="small">{d.message}</p>)}
          </div>
        ) : s.format === 'xlsx' ? (
          <FormField label="Feuille du classeur" htmlFor="imports-sheet" hint={`${plural(s.sheets.length, 'feuille', 'feuilles')} ; les valeurs lues sont celles enregistrées par le tableur.`}>
            <select id="imports-sheet" value={s.sheet ?? ''} onChange={(e) => onChange({ ...omit(settings, 'mapping', 'decisions', 'valueMappings'), sheet: e.target.value })}>
              {s.sheets.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </FormField>
        ) : (
          <>
            {(s.format === 'mpx' || s.format === 'mspdi') && (
              <FormField label="Table du fichier de planification" htmlFor="imports-sheet" hint="Tâches ou ressources ; aucun calendrier n’est appliqué.">
                <select id="imports-sheet" value={s.sheet ?? ''} onChange={(e) => onChange({ ...omit(settings, 'mapping', 'decisions', 'valueMappings'), sheet: e.target.value })}>
                  {s.sheets.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </FormField>
            )}
            <ImportHierarchyField preview={preview} settings={settings} onChange={onChange} />
            <ImportProgressField preview={preview} settings={settings} onChange={onChange} />
            <ImportLinksField preview={preview} settings={settings} onChange={onChange} />
            <ImportMilestoneField preview={preview} settings={settings} onChange={onChange} />
            <FormField label="Encodage" htmlFor="imports-encoding" hint={!unread && s.encodingDetected && s.encoding ? `Détecté : ${ENCODING_LABELS[s.encoding]}${s.bom ? ' (avec BOM)' : ''}` : undefined}>
              <select
                id="imports-encoding"
                value={settings.encoding ?? 'auto'}
                onChange={(e) => onChange({ ...omit(settings, 'mapping'), encoding: e.target.value as NonNullable<ImportSettings['encoding']> })}
              >
                <option value="auto">Automatique ({s.encoding ? ENCODING_LABELS[s.encoding] : '—'})</option>
                <option value="utf-8">UTF-8</option>
                <option value="windows-1252">Windows-1252</option>
              </select>
            </FormField>
            {s.format === 'csv' && (
            <FormField label="Séparateur" htmlFor="imports-delimiter" hint={!unread && s.delimiterDetected && s.delimiter ? `Détecté : ${DELIMITER_LABELS[s.delimiter]}` : undefined}>
              <select
                id="imports-delimiter"
                value={settings.delimiter ?? 'auto'}
                onChange={(e) => onChange({ ...omit(settings, 'mapping', 'decisions'), delimiter: e.target.value as NonNullable<ImportSettings['delimiter']> })}
              >
                <option value="auto">Automatique ({s.delimiter ? DELIMITER_LABELS[s.delimiter] : '—'})</option>
                <option value=";">Point-virgule</option>
                <option value=",">Virgule</option>
                <option value={'\t'}>Tabulation</option>
              </select>
            </FormField>
            )}
          </>
        )}
        <details className="imports-fingerprint small muted">
          <summary>Détails techniques</summary>
          {s.format === 'accdb' && <div>{s.access?.fileFormat} · Jackcess {s.access?.engineVersion} · Java 21 minimum</div>}
          {s.odb && <div>{s.odb.fileFormat} · {'libreOfficeVersion' in s.odb ? `LibreOffice ${s.odb.libreOfficeVersion}` : 'lecteur de Project OS'} · {s.odb.databaseVersion}</div>}
          <div>
            Empreinte SHA-256 du fichier : <code>{s.sha256.slice(0, 16)}…</code>
          </div>
        </details>
      </div>
    </div>
  );
}

function Problems({ problems }: { problems: string[] }) {
  if (!problems.length) return null;
  return (
    <div className="banner banner-error" role="alert">
      <strong>L’import ne peut pas être exécuté en l’état :</strong>
      <ul>
        {problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  );
}

/** Bandeau non bloquant : valeurs lisibles de deux façons (dates à barre oblique, D-47 ; nombres « 1.500 », D-656), un texte par colonne. */
function AmbiguousBanner({ rows, prefix, title, name }: { rows: ImportRowPreview[]; prefix: string; title: string; name: string }) {
  const messages = [...new Set(rows.flatMap((r) => r.warnings).filter((w) => w.startsWith(prefix)))];
  if (!messages.length) return null;
  return (
    <div className="banner banner-warning" role="note" data-imports={name}>
      <strong>{title}</strong>
      <ul>
        {messages.map((m) => (
          <li key={m}>{m}</li>
        ))}
      </ul>
    </div>
  );
}

function MappingStep({
  preview,
  settings,
  busy,
  saved,
  onChange,
  onBack,
  onNext,
}: {
  preview: ImportPreview;
  settings: ImportSettings;
  busy: boolean;
  saved: { target: ImportTarget | null; sourcePath: string; typeKey: string };
  onChange: (s: ImportSettings) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const mapping = preview.columns.map((c) => c.target);
  const setTarget = (index: number, value: string) => {
    const next = mapping.map((m, i) => (i === index ? value : m === value && value !== '' ? '' : m));
    onChange({ ...settings, mapping: next });
  };
  const setValue = (target: string, raw: string, key: string) => {
    const current = { ...(settings.valueMappings ?? {}) };
    const forTarget = { ...(current[target] ?? {}) };
    if (key === '__auto') delete forTarget[raw];
    else forTarget[raw] = key === '__empty' ? '' : key;
    current[target] = forTarget;
    onChange({ ...settings, valueMappings: current });
  };
  const pending = preview.valueChoices.filter((c) => c.mappedTo === null).length;
  return (
    <section className="imports-card" aria-labelledby="imports-mapping-title">
      <h2 id="imports-mapping-title" data-screen-title>2. Correspondances</h2>
      <SourceSummary preview={preview} settings={settings} onChange={onChange} />
      <Problems problems={preview.problems} />
      <ToolProfileBar preview={preview} settings={settings} busy={busy} onApply={onChange} />
      <SavedMappingBar preview={preview} settings={settings} busy={busy} target={saved.target} sourcePath={saved.sourcePath} typeKey={saved.typeKey} onApply={onChange} />
      <div className="table-wrap">
        <table className="table imports-columns">
          <caption className="sr-only">Correspondance des colonnes du fichier</caption>
          <thead>
            <tr>
              <th scope="col">Colonne du fichier</th>
              <th scope="col">Exemples</th>
              <th scope="col">Donnée de destination</th>
            </tr>
          </thead>
          <tbody>
            {preview.columns.map((c) => (
              <tr key={c.index} data-column={c.header}>
                <th scope="row">{c.header}{c.sourceType && <div className="small muted">{c.sourceType}</div>}</th>
                <td className="small">{c.samples.join(' · ') || <span className="muted">(vide)</span>}</td>
                <td>
                  <label className="sr-only" htmlFor={`imports-col-${c.index}`}>
                    Destination de la colonne « {c.header} »
                  </label>
                  <select id={`imports-col-${c.index}`} value={c.target} onChange={(e) => setTarget(c.index, e.target.value)} disabled={busy}>
                    <option value="">— Ne pas importer —</option>
                    {preview.targets.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                        {t.required ? ' *' : ''}
                      </option>
                    ))}
                  </select>
                  {(() => {
                    const proposal = columnProposal(c, preview.targets, Boolean(settings.externalSource));
                    return proposal && <div className="small muted">Proposé : {proposal}</div>;
                  })()}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {preview.valueChoices.length > 0 && (
        <div className="imports-values">
          <h3>Valeurs lues et valeurs retenues</h3>
          <p className="small muted">
            Proposées automatiquement quand le libellé correspond ; modifiables. Une valeur sans correspondance met ses lignes en erreur
            {pending ? ` (${pending} à choisir)` : ''}.
          </p>
          <div className="table-wrap">
            <table className="table">
              <caption className="sr-only">Correspondance des valeurs</caption>
              <thead>
                <tr>
                  <th scope="col">Donnée</th>
                  <th scope="col">Valeur lue</th>
                  <th scope="col">Lignes</th>
                  <th scope="col">Valeur retenue</th>
                </tr>
              </thead>
              <tbody>
                {preview.valueChoices.map((c) => {
                  const human = settings.valueMappings?.[c.target]?.[c.raw];
                  const value = human === undefined ? '__auto' : human === '' ? '__empty' : human;
                  const id = `imports-value-${c.target}-${c.raw}`;
                  return (
                    <tr key={`${c.target}:${c.raw}`} className={c.mappedTo === null ? 'imports-row-error' : undefined}>
                      <td>{c.targetLabel}</td>
                      <td>« {c.raw} »</td>
                      <td>{c.count}</td>
                      <td>
                        <label className="sr-only" htmlFor={id}>
                          Valeur retenue pour « {c.raw} » ({c.targetLabel})
                        </label>
                        <select id={id} value={value} onChange={(e) => setValue(c.target, c.raw, e.target.value)} disabled={busy}>
                          <option value="__auto">
                            {c.automatic ? `Automatique : ${c.candidates.find((x) => x.key === c.automatic)?.label}` : '— À choisir —'}
                          </option>
                          {c.candidates.map((x) => (
                            <option key={x.key} value={x.key}>
                              {x.label}
                            </option>
                          ))}
                          <option value="__empty">Laisser vide</option>
                        </select>
                        {c.mappedTo === null && <span className="imports-flag"> Sans correspondance</span>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="imports-actions">
        <Button onClick={onBack}>Retour</Button>
        <Button variant="primary" onClick={onNext} disabled={busy}>
          Voir l’aperçu
        </Button>
        {busy && <Spinner label="Mise à jour de l’aperçu…" />}
      </div>
    </section>
  );
}

function Counts({ counts }: { counts: Record<ImportRowStatus, number> }) {
  return (
    <ul className="imports-counts" aria-label="Synthèse de l’aperçu">
      {(Object.keys(STATUS_LABELS) as ImportRowStatus[]).map((k) => (
        <li key={k} data-count={k}>
          <strong>{counts[k]}</strong> {STATUS_LABELS[k].toLowerCase()}
        </li>
      ))}
    </ul>
  );
}

function RowMessages({ row }: { row: ImportRowPreview }) {
  return (
    <ul className="imports-messages">
      {row.errors.map((e, i) => (
        <li key={`e${i}`} className="imports-error">
          Erreur{e.column ? ` (${e.column})` : ''} : {e.message}
        </li>
      ))}
      {row.warnings.map((w, i) => (
        <li key={`w${i}`} className="imports-warning">
          Attention : {w}
        </li>
      ))}
      {row.changes.map((c, i) => (
        <li key={`c${i}`}>
          {c.label} : {c.before || '(vide)'} → {c.after || '(vide)'}
        </li>
      ))}
      {row.state && row.state.steps.length > 0 && <li>Statut : {row.state.steps.join(' → ')} (par les statuts du type)</li>}
    </ul>
  );
}

const FILTERS: { key: 'all' | ImportRowStatus; label: string }[] = [
  { key: 'all', label: 'Toutes les lignes' },
  { key: 'error', label: 'En erreur' },
  { key: 'create', label: 'À créer' },
  { key: 'update', label: 'À mettre à jour' },
  { key: 'skip', label: 'Ignorées' },
];

function PreviewStep({
  preview,
  settings,
  busy,
  onChange,
  onBack,
  onConfirm,
}: {
  preview: ImportPreview;
  settings: ImportSettings;
  busy: boolean;
  onChange: (s: ImportSettings) => void;
  onBack: () => void;
  onConfirm: (confirmDecisionsTaken: boolean) => void;
}) {
  const [decisionsConfirmed, setDecisionsConfirmed] = useState(false);
  useEffect(() => setDecisionsConfirmed(false), [preview.fingerprint]);
  const [filter, setFilter] = useState<'all' | ImportRowStatus>('all');
  const [limit, setLimit] = useState(200);
  useEffect(() => setLimit(200), [filter]);
  const rows = preview.rows.filter((r) => filter === 'all' || r.status === filter);
  const toWrite = preview.counts.create + preview.counts.update;
  // D-461 : aucune ligne à écrire, des liens manquent : l'import crée ces liens seuls ; rien du tout : phrase claire.
  const linksOnly = linksOnlyConfirm(toWrite, preview.links);
  const setDecision = (index: number, decision: ImportDecision) => onChange({ ...settings, decisions: { ...(settings.decisions ?? {}), [String(index)]: decision } });
  const columns = preview.columns.filter((c) => c.target && c.target !== 'title');
  return (
    <section className="imports-card" aria-labelledby="imports-preview-title">
      <h2 id="imports-preview-title" data-screen-title>3. Aperçu (rien n’est encore enregistré)</h2>
      <Counts counts={preview.counts} />
      {preview.counts.skip > 0 && (
        // D-379 (DATA-N09) : les lignes écartées se voient avant l'import, pas seulement en lisant l'aperçu ligne à ligne.
        <p className="banner banner-warning" role="status" data-imports="lignes-ignorees">
          {plural(preview.counts.skip, 'ligne sera ignorée', 'lignes seront ignorées')} : {preview.counts.skip > 1 ? 'elles ne seront pas importées' : 'elle ne sera pas importée'}.{' '}
          <Button size="sm" onClick={() => setFilter('skip')}>
            Voir les lignes ignorées
          </Button>
        </p>
      )}
      <Problems problems={preview.problems} />
      <AmbiguousBanner rows={preview.rows} prefix={AMBIGUOUS_DATES_PREFIX} title="Attention aux dates :" name="dates-ambigues" />
      <AmbiguousBanner rows={preview.rows} prefix={AMBIGUOUS_NUMBERS_PREFIX} title="Attention aux nombres :" name="nombres-ambigus" />
      {preview.columns.some((c) => c.target === 'externalKey') && (
        <p className="small muted" data-imports="cle-externe">
          Rapprochement par le numéro de ticket de l’outil d’origine, puis par la référence, puis par le titre. Un élément créé avant, ou à la main, n’a pas de numéro de ticket : il reste rapproché par la
          référence ou le titre. Ces numéros restent avec le projet.
        </p>
      )}
      <div className="imports-toolbar">
        <label htmlFor="imports-filter">Afficher</label>
        <select id="imports-filter" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
          {FILTERS.map((f) => (
            <option key={f.key} value={f.key}>
              {f.label}
            </option>
          ))}
        </select>
      </div>
      <div className="table-wrap">
        <table className="table imports-preview">
          <caption className="sr-only">Aperçu ligne par ligne</caption>
          <thead>
            <tr>
              <th scope="col">Ligne</th>
              <th scope="col">Titre</th>
              <th scope="col">Résultat</th>
              <th scope="col">Décision</th>
              <th scope="col">Rapprochement</th>
              <th scope="col">Valeurs converties</th>
              <th scope="col">Détails</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, limit).map((r) => (
              <tr key={r.index} data-line={r.line} data-status={r.status} className={r.status === 'error' ? 'imports-row-error' : undefined}>
                <td>{r.line}</td>
                <td className="imports-col-title">{r.title || <span className="muted">(sans titre)</span>}</td>
                <td>
                  <Badge tone={STATUS_TONES[r.status]}>{STATUS_LABELS[r.status]}</Badge>
                  {r.duplicateOf !== null && <div className="small">Doublon de la ligne {r.duplicateOf}</div>}
                  {r.typeLabel && <div className="small" data-imports="type-du-jalon">type : {r.typeLabel}</div>}
                  {r.parentLine !== undefined && <div className="small" data-imports="sous-la-ligne">sous la ligne {r.parentLine}</div>}
                  {r.status === 'create' && r.progress && (
                    <div className="small" data-imports="avancement">
                      avancement : {progressText(r.progress)}
                    </div>
                  )}
                  {r.status === 'create' && r.scheduling && <div className="small">{schedulingText(r.scheduling)}</div>}
                  {r.status === 'create' && r.shares && <div className="small" data-imports="partage">charge partagée : {sharesText(r.shares)}</div>}
                  {r.decisionTaken && (
                    <div>
                      <Badge tone="warning">Décision importée comme prise</Badge>
                    </div>
                  )}
                </td>
                <td>
                  {r.allowed.length > 0 ? (
                    <>
                      <label className="sr-only" htmlFor={`imports-decision-${r.index}`}>
                        Décision pour la ligne {r.line}
                      </label>
                      <select id={`imports-decision-${r.index}`} value={r.decision ?? ''} onChange={(e) => setDecision(r.index, e.target.value as ImportDecision)} disabled={busy}>
                        {r.allowed.map((d) => (
                          <option key={d} value={d}>
                            {decisionOptionLabel(d, r)}
                          </option>
                        ))}
                      </select>
                    </>
                  ) : (
                    <span className="small muted">Non importée</span>
                  )}
                </td>
                <td className="small">
                  {r.match ? (
                    <>
                      <span className="ref">{r.match.ref}</span> {r.match.title}
                      <div className="muted">par {r.match.by === 'ref' ? 'référence' : r.match.by === 'external' ? 'numéro de ticket de l’outil' : 'titre'}</div>
                    </>
                  ) : (
                    <span className="muted">aucun</span>
                  )}
                </td>
                <td className="small imports-col-cells" style={{ minWidth: 150 }}>
                  <dl className="imports-cells">
                    {r.cells
                      .filter((c) => c.target !== 'title' && columns.some((col) => col.target === c.target))
                      .map((c) => (
                        <div key={c.target}>
                          <dt>{c.label}</dt>
                          <dd>{c.sourceKind === 'null' ? <span className="muted">Valeur absente</span> : c.sourceKind === 'text' && c.raw === '' ? <span className="imports-error">Texte vide ("")</span> : c.sourceKind === 'text' && !c.raw.trim() ? <span className="imports-error">Espaces ({c.raw.length})</span> : c.display || (c.raw.trim() ? <span className="imports-error">non converti</span> : <span className="muted">—</span>)}</dd>
                        </div>
                      ))}
                  </dl>
                </td>
                <td className="small imports-col-details" style={{ minWidth: 170, maxWidth: 300, whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
                  <RowMessages row={r} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > limit && (
        <Button size="sm" onClick={() => setLimit(limit + 500)}>
          Afficher plus de lignes ({plural(rows.length - limit, 'restante', 'restantes')})
        </Button>
      )}
      <div className="imports-confirm">
        {linksOnly ? (
          <p data-testid="imports-links-only">{linksOnly.text}</p>
        ) : (
          <p>
            Confirmer enregistre {plural(toWrite, 'ligne', 'lignes')} dans le projet « {preview.project.name} »
            {preview.project.isNew ? ' (créé à cette occasion)' : ''}, en une seule opération tracée dans l’historique. Les lignes en erreur ou ignorées ne sont pas
            importées. Le fichier est conservé dans l’Espace de travail comme provenance.
          </p>
        )}
        {preview.referenceRows !== undefined && (
          <p className="small" data-testid="imports-reference-rows">
            {referenceRowsText(preview.referenceRows)}
          </p>
        )}
        {preview.links && <ImportLinksSummaryView links={preview.links} done={false} />}
        {preview.decisionsTaken > 0 && (
          <div className="banner banner-warning imports-decisions-confirm">
            <input id="imports-confirm-decisions" type="checkbox" checked={decisionsConfirmed} onChange={(e) => setDecisionsConfirmed(e.target.checked)} />
            <label htmlFor="imports-confirm-decisions">
              {plural(preview.decisionsTaken, 'décision signalée', 'décisions signalées')} « décision importée comme prise » : je confirme{' '}
              {plural(preview.decisionsTaken, 'qu’elle a bien été prise', 'qu’elles ont bien été prises')} ; {plural(preview.decisionsTaken, 'elle entrera', 'elles entreront')} au registre avec
              ce statut, et ma confirmation sera enregistrée avec le lot.
            </label>
          </div>
        )}
        <div className="imports-actions">
          <Button onClick={onBack}>Retour aux correspondances</Button>
          <Button
            variant="primary"
            onClick={() => onConfirm(decisionsConfirmed)}
            disabled={busy || preview.problems.length > 0 || linksOnly?.kind === 'nothing' || (preview.decisionsTaken > 0 && !decisionsConfirmed)}
          >
            {linksOnly?.kind === 'links' ? linksOnly.button : `Importer ${plural(toWrite, 'ligne', 'lignes')}`}
          </Button>
          {busy && <Spinner label="Traitement…" />}
        </div>
      </div>
    </section>
  );
}
