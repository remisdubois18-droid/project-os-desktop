/**
 * Compte rendu (UC-32) : brouillon généré par sections selon le type de réunion, corrigeable,
 * publié en version figée ; une correction publiée crée une nouvelle version motivée.
 */
import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { MeetingDetail, MinutesDraft, MinutesRegenerationConflictDetail, MinutesVersion } from '../../../core/contracts/api/meetings';
import { isMinutesTemplate } from '../../../core/documents/minutes-sources';
import { changedSections } from '../../../core/meetings/minutes';
import { ApiError, call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, formatDateTime, restoreFocus } from '../../components/ui';
import { clearLocalCopy, readLocalCopy, useRunner, writeLocalCopy, type LocalCopy } from './common';
import { RecoveredBanner } from './RecoveredBanner';
import { MinutesMode } from './MinutesMode';
import { MinutesProcessing } from './MinutesProcessing';
import { MinutesRegenerateButton, MinutesRegenerateConflicts, regenerationSummary, regenerationSummaryFor, rememberRegenerationSummary, takeRegenerationFocus, type RegenerateResolution } from './MinutesRegenerateConflicts';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';

const CHANGE_LABELS = { modified: 'modifiée', added: 'ajoutée', removed: 'retirée' } as const;

/** Corrections non enregistrées retrouvées pour ce brouillon (copie de secours locale). */
function recoveredBodies(key: string, draft: MinutesDraft): { copy: LocalCopy; bodies: Record<string, string> } | null {
  const copy = readLocalCopy(key);
  if (!copy) return null;
  try {
    const bodies = JSON.parse(copy.value) as Record<string, string>;
    const useful = Object.entries(bodies).filter(([k, v]) => typeof v === 'string' && draft.sections.some((s) => s.key === k && s.body !== v));
    if (useful.length === 0) {
      clearLocalCopy(key);
      return null;
    }
    return { copy, bodies: Object.fromEntries(useful) };
  } catch {
    clearLocalCopy(key);
    return null;
  }
}

/**
 * `reason` (motif de la correction) est tenu par `MinutesPanel` : l'éditeur est remonté à chaque révision du brouillon
 * (`key`), et un motif saisi pendant l'enregistrement des corrections était perdu (recette Windows du 2026-12-16).
 */
function DraftEditor({ detail, draft, reason, setReason }: { detail: MeetingDetail; draft: MinutesDraft; reason: string; setReason: Dispatch<SetStateAction<string>> }) {
  const meetingId = detail.meeting.id;
  const localKey = `minutes:${meetingId}`;
  const [bodies, setBodiesState] = useState<Record<string, string>>({});
  const [recovered, setRecovered] = useState(() => recoveredBodies(localKey, draft));
  const [confirmRegen, setConfirmRegen] = useState(false);
  // Mandat D-288, suites-cr (relance 1) : reprendre l'état d'aujourd'hui des éléments liés en régénérant (choix explicite).
  const [todayState, setTodayState] = useState(false);
  // Mandat D-288, r1-regen : conflits de la régénération à trancher, phrase d'état du dernier succès, retour du focus.
  const [conflicts, setConflicts] = useState<{ rev: number; sections: MinutesRegenerationConflictDetail[] } | null>(null);
  const [regenStatus, setRegenStatus] = useState<string | null>(() => regenerationSummaryFor(meetingId, draft.rev));
  const regenButton = useRef<HTMLButtonElement>(null);
  const hadConflicts = useRef(false);
  // Après « Appliquer » réussi, le brouillon est remonté (nouvelle révision) : le focus revient au bouton d'origine.
  useEffect(() => {
    if (takeRegenerationFocus(meetingId, draft.rev)) restoreFocus(regenButton.current);
  }, [meetingId, draft.rev]);
  useEffect(() => {
    if (conflicts) hadConflicts.current = true;
    else if (hadConflicts.current) {
      hadConflicts.current = false;
      restoreFocus(regenButton.current);
    }
  }, [conflicts]);
  const toast = useToast();
  const { run, error, busy } = useRunner();
  const editable = detail.editable.content;
  // D4 (TRV-16) : brouillon créé par « Rédiger le compte rendu » : le curseur va dans la première section.
  useEffect(() => {
    if (!focusAfterWrite.delete(meetingId)) return;
    const first = draft.sections[0];
    if (first) document.getElementById(`meetings-min-${first.key}`)?.focus();
  }, [meetingId, draft.sections]);
  const body = (key: string) => bodies[key] ?? draft.sections.find((s) => s.key === key)?.body ?? '';
  const changed = draft.sections.filter((s) => bodies[s.key] !== undefined && bodies[s.key] !== s.body);
  const last = detail.minutesVersions.at(-1);
  const nextVersion = (last?.version ?? 0) + 1;
  const isCorrection = !!last;
  const current = draft.sections.map((s) => ({ ...s, body: body(s.key).replace(/\s+$/u, '') }));
  const diff = changedSections(last?.sections, current);
  const nothingToPublish = isCorrection && diff.length === 0;

  const setBodies = (next: Record<string, string>) => {
    setBodiesState(next);
    const pending = Object.fromEntries(Object.entries(next).filter(([k, v]) => draft.sections.find((s) => s.key === k)?.body !== v));
    if (Object.keys(pending).length) writeLocalCopy(localKey, JSON.stringify(pending));
    else clearLocalCopy(localKey);
  };
  const save = async () => {
    const r = await run(() => call('meetings.saveMinutesDraft', { meetingId, rev: draft.rev, sections: changed.map((s) => ({ key: s.key, body: bodies[s.key]! })) }), 'Corrections enregistrées');
    if (r) {
      clearLocalCopy(localKey);
      setBodiesState({});
    }
    return r;
  };
  // Corrections non enregistrées, ou retrouvées et pas encore rétablies (bandeau) : la régénération attend qu'elles soient enregistrées.
  const unsavedForRegen = changed.length > 0 || (recovered !== null && editable);
  const regenerate = async (resolutions?: RegenerateResolution[]) => {
    if (unsavedForRegen) return; // corrections non enregistrées ou retrouvées : « Enregistrez d'abord vos corrections »
    let found: { rev: number; sections: MinutesRegenerationConflictDetail[] } | null = null;
    const expectedRev = conflicts?.rev ?? draft.rev;
    const r = await run(async () => {
      try {
        return await call('meetings.generateMinutes', { meetingId, expectedRev, ...(resolutions ? { resolutions } : {}), ...(todayState && draft.dayState ? { todayState: true as const } : {}) });
      } catch (e) {
        const d = e instanceof ApiError && e.code === 'CONFLICT' ? (e.details as { rev?: unknown; sections?: unknown } | undefined) : undefined;
        if (d && typeof d.rev === 'number' && Array.isArray(d.sections) && d.sections.length > 0) {
          found = { rev: d.rev, sections: d.sections as MinutesRegenerationConflictDetail[] };
          return null;
        }
        throw e;
      }
    });
    setConfirmRegen(false);
    if (found) {
      setConflicts(found);
      return;
    }
    if (r) {
      clearLocalCopy(localKey);
      setBodiesState({});
      setConflicts(null);
      const summary = r.regeneration ? regenerationSummary(r.regeneration) : null;
      rememberRegenerationSummary(meetingId, r.rev, summary, conflicts !== null);
      setRegenStatus(summary);
      toast.success(summary ? `Brouillon régénéré : ${summary}` : 'Brouillon régénéré à partir de la réunion');
    } else setConflicts(null);
  };
  const publish = async () => {
    if (changed.length > 0 && !(await save())) return;
    const sent = reason;
    const r = await run(() => call('meetings.publishMinutes', { meetingId, ...(sent.trim() ? { reason: sent } : {}) }), (v) => `Compte rendu publié : version ${v.version}`);
    // Vidé seulement si le motif n'a pas été retouché pendant l'envoi.
    if (r) setReason((t) => (t === sent ? '' : t));
  };

  return (
    <section className="meetings-block" aria-labelledby="meetings-draft-h">
      <h3 id="meetings-draft-h">Brouillon</h3>
      <p className="small muted">
        Généré le {formatDateTime(draft.generatedAt)} ; dernière modification par {draft.updatedBy} le {formatDateTime(draft.updatedAt)}. {' '}
        {!editable
          ? `Brouillon en lecture seule : ${detail.category === 'cancelled' ? 'la réunion est annulée' : 'le projet est clôturé, archivé ou rendu depuis ce poste'}.`
          : last
            ? 'Corriger le brouillon ne modifie aucune version publiée.'
            : 'Le brouillon reste corrigeable jusqu’à sa publication.'}
      </p>
      <ErrorBanner error={error} />
      {draft.sourceChanged === true && editable && (
        <div className="meetings-confirm" role="alert" data-source-changed>
          Données modifiées depuis la génération du brouillon : la publication est refusée tant que le compte rendu n’est pas régénéré. Utilisez « Régénérer à partir de la réunion »
          {last ? ` ; la version ${last.version} publiée reste conservée` : ''}.
        </div>
      )}
      {/* Mandat D-288, suites-cr (D-310 Q8) : une correction garde l'état du jour de la réunion ; ce qui a changé depuis est dit. */}
      {draft.dayState && (
        <div className="small meetings-day-state" role="note" data-day-state={draft.dayState.changes.length > 0 ? 'changed' : 'same'}>
          {draft.dayState.retaken
            ? `Ce compte rendu garde l’état des éléments liés repris à votre demande le ${formatDateTime(draft.dayState.since)} : une correction ne le change pas.`
            : `Ce compte rendu garde l’état des éléments liés au jour de la réunion (reconstitué depuis leur historique, fixé à la publication de la version 1 le ${formatDateTime(draft.dayState.since)}) : une correction ne le change pas.`}{' '}
          {draft.dayState.changes.length === 0 ? (
            'Rien n’a changé depuis.'
          ) : (
            <>
              Depuis, l’état a changé ; ces changements ne sont pas repris d’office (corrigez le texte, ou régénérez en cochant « Reprendre l’état d’aujourd’hui ») :
              <ul>
                {draft.dayState.changes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {/* Mandat D-288, suites-cr (relance 2, D-311) : rien n'est deviné ; un élément dont l'état du jour n'a pas pu être reconstitué est dit. */}
      {draft.dayGaps && draft.dayGaps.length > 0 && (
        <div className="small meetings-day-state" role="note" data-day-gaps>
          L’état de ces éléments liés au jour de la réunion n’a pas pu être reconstitué :
          <ul>
            {draft.dayGaps.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </div>
      )}
      {recovered && editable && (
        <RecoveredBanner
          what={`corrections du compte rendu (${plural(Object.keys(recovered.bodies).length, 'section', 'sections')})`}
          copy={recovered.copy}
          onRestore={() => {
            setBodies({ ...bodies, ...recovered.bodies });
            setRecovered(null);
          }}
          onDiscard={() => {
            clearLocalCopy(localKey);
            setRecovered(null);
          }}
        />
      )}
      <div className="meetings-minutes-sections">
        {draft.sections.map((s) => (
          <FormField key={s.key} label={s.title} htmlFor={`meetings-min-${s.key}`}>
            <textarea
              id={`meetings-min-${s.key}`}
              data-section-kind={s.kind}
              rows={Math.min(14, Math.max(3, body(s.key).split('\n').length + 1))}
              value={body(s.key)}
              disabled={!editable}
              onChange={(e) => setBodies({ ...bodies, [s.key]: e.target.value })}
            />
          </FormField>
        ))}
      </div>
      {editable && (
        <>
          <div className="meetings-point-tools">
            <Button disabled={busy || changed.length === 0} onClick={() => void save()}>
              Enregistrer les corrections
            </Button>
            <MinutesRegenerateButton
              unsaved={unsavedForRegen}
              hasBase={draft.regenerationBase === true}
              busy={busy}
              confirming={confirmRegen && !unsavedForRegen}
              onAsk={() => {
                setRegenStatus(null);
                setConfirmRegen(true);
              }}
              onConfirm={() => void regenerate()}
              onCancel={() => {
                setConfirmRegen(false);
                setTodayState(false);
              }}
              buttonRef={regenButton}
              today={draft.dayState ? { checked: todayState, onChange: setTodayState } : undefined}
            />
            {changed.length > 0 && <span className="small meetings-dirty">Corrections non enregistrées</span>}
          </div>
          {regenStatus && (
            <p className="small" role="status" data-regeneration-summary>
              {regenStatus}
            </p>
          )}
          {conflicts && (
            <MinutesRegenerateConflicts key={`${conflicts.rev}:${conflicts.sections.map((c) => c.key).join(',')}`} conflicts={conflicts.sections} busy={busy} onApply={(res) => void regenerate(res)} onCancel={() => setConflicts(null)} />
          )}
          <div className="meetings-publish-info small" role="status" data-publish-info>
            {last ? (
              <>
                La version {last.version} est publiée et figée ({formatDateTime(last.publishedAt)}, {last.publishedBy}) : corriger le brouillon ne la
                modifie pas. Publier crée la version {nextVersion} ; la version {last.version} reste consultable telle quelle.{' '}
                {nothingToPublish
                  ? `Aucune différence avec la version ${last.version} : rien à publier.`
                  : `Sections qui changeront : ${diff.map((d) => `${d.title} (${CHANGE_LABELS[d.change]})`).join(', ')}.`}
              </>
            ) : (
              <>Première publication : la version 1 sera figée ; toute correction ultérieure créera une nouvelle version.</>
            )}
          </div>
          <div className="meetings-publish">
            {isCorrection && !nothingToPublish && (
              <FormField label="Motif de la correction" htmlFor="meetings-min-reason" required hint={`La version ${nextVersion - 1} reste consultable telle quelle.`}>
                <input id="meetings-min-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} />
              </FormField>
            )}
            <Button disabled={busy || nothingToPublish || draft.sourceChanged === true || (isCorrection && !reason.trim())} onClick={() => void publish()}>
              Publier la version {nextVersion}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/** Formats du fichier avec un modèle (contrat v3) : le format du modèle (`docx` → Word, `odt` → ODT) et le PDF, converti par LibreOffice s'il est installé. */
export type TemplatedFormat = 'docx' | 'odt' | 'pdf';
export const PDF_ABSENT_NOTE = 'PDF indisponible sur ce poste : LibreOffice n’est pas installé. Exportez en Word ou en ODT.';
export function templatedFormats(templateFormat: 'docx' | 'odt', pdfAvailable: boolean): { format: TemplatedFormat; label: string; disabledReason?: string }[] {
  return [
    templateFormat === 'odt' ? { format: 'odt', label: 'Document ODT (LibreOffice)' } : { format: 'docx', label: 'Document Word (DOCX)' },
    pdfAvailable ? { format: 'pdf', label: 'PDF' } : { format: 'pdf', label: 'PDF (LibreOffice absent)', disabledReason: PDF_ABSENT_NOTE },
  ];
}
/** Présélection (C-b) : le dernier modèle publié (liste déjà triée, le plus récent d'abord) ; le choix se refait à chaque création. */
export function preselectedTemplate<T extends { id: string }>(templates: readonly T[]): string {
  return templates[0]?.id ?? '';
}
const FILE_FILTERS: Record<'html' | TemplatedFormat | 'docx', { name: string; extensions: string[] }> = {
  html: { name: 'Page web (HTML)', extensions: ['html'] },
  docx: { name: 'Document Word (DOCX)', extensions: ['docx'] },
  odt: { name: 'Document ODT', extensions: ['odt'] },
  pdf: { name: 'Document PDF', extensions: ['pdf'] },
};

/** Modèle de compte rendu publié proposé à l'export. */
export interface MinutesTemplateOption {
  id: string;
  name: string;
  format: 'docx' | 'odt';
  publishedVersion: number;
}
/**
 * Modèles de compte rendu **publiés** de l'espace, le dernier publié d'abord (présélection C-b). Marque déduite (C-d, règle écrite :
 * sans rattachement à une méthode, non archivé, correspondances de la dernière version nommant `cr.*`, `reunion.*` ou
 * `@cr.sections`, `isMinutesTemplate`). Sans droit de lire les modèles ou en cas d'erreur : liste vide, l'export sans modèle reste
 * possible. (Cette lecture est l'écho de celle de l'écran des modèles : un module d'interface n'en importe pas un autre.)
 */
async function loadMinutesTemplates(): Promise<MinutesTemplateOption[]> {
  try {
    const list = await call('documents.listTemplates', {});
    const candidates = list.filter((t) => !t.methodKey && !t.archived && t.scope === 'private' && t.publishedVersion !== null && (t.format === 'docx' || t.format === 'odt'));
    const details = await Promise.all(candidates.map((t) => call('documents.getTemplate', { templateId: t.id })));
    return details
      .filter((d) => isMinutesTemplate(d.methodKey, d.versions.at(-1)?.bindings ?? []))
      .flatMap((d) => {
        const published = d.versions.filter((v) => v.status === 'published').at(-1);
        return published ? [{ id: d.id, name: d.name, format: d.format as 'docx' | 'odt', publishedVersion: published.version, publishedAt: published.publishedAt ?? '' }] : [];
      })
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt) || a.name.localeCompare(b.name, 'fr'))
      .map(({ publishedAt: _publishedAt, ...rest }) => rest);
  } catch {
    return [];
  }
}

/**
 * Export d'une version publiée (SCR-A5) : copie rangée dans la réunion, ou fichier à un emplacement choisi hors de l'espace (R-41).
 * Sans modèle (par défaut, inchangé) : page web ou Word simple. Avec un modèle de l'organisation (CR-MODELE) : Word ou ODT selon le
 * modèle, PDF si LibreOffice est installé ; le modèle se choisit à chaque création, le dernier publié est présélectionné.
 */
function VersionExport({ detail, version }: { detail: MeetingDetail; version: MinutesVersion }) {
  const { run, error, busy } = useRunner();
  const toast = useToast();
  const meetingId = detail.meeting.id;
  const [format, setFormat] = useState<'html' | 'docx'>('html');
  const templates = useQuery(loadMinutesTemplates, []);
  const templateList = templates.data ?? [];
  const converter = useQuery(() => call('documents.converterStatus').catch(() => null), []);
  const [withTemplate, setWithTemplate] = useState(false);
  const [chosenTemplate, setChosenTemplate] = useState('');
  const [chosenFormat, setChosenFormat] = useState<TemplatedFormat>('docx');
  const template = templateList.find((t) => t.id === (chosenTemplate || preselectedTemplate(templateList)));
  const pdfAvailable = converter.data?.state === 'available' || converter.data?.families.text === true;
  const formats = template ? templatedFormats(template.format, pdfAvailable) : [];
  const templated = withTemplate && !!template;
  const tFormat = formats.find((f) => f.format === chosenFormat && !f.disabledReason)?.format ?? formats.find((f) => !f.disabledReason)?.format ?? 'docx';
  const ext: 'html' | 'docx' | TemplatedFormat = templated ? tFormat : format;
  const request = () => ({ meetingId, version: version.version, ...(templated ? { templateId: template.id, format: tFormat } : { format }) });
  const store = () => run(() => call('meetings.exportMinutes', request()), (r) => `Copie rangée dans la réunion : ${r.fileName}`);
  const saveAs = async () => {
    const r = await run(
      async () => {
        const target = await call('shell.chooseSaveTarget', {
          title: `Enregistrer le compte rendu (version ${version.version})`,
          defaultPath: `CR-${detail.meeting.ref}-v${version.version}.${ext}`,
          filters: [FILE_FILTERS[ext]],
        });
        if (!target) return null;
        return call('meetings.exportMinutes', { ...request(), targetPath: target.path, overwrite: target.replaceConfirmed });
      },
    );
    if (r) toast.success(`Compte rendu enregistré : ${r.written?.path ?? r.fileName}`);
  };
  return (
    <div className="meetings-version-export">
      {!withTemplate && (
        <label>
          Format{' '}
          <select value={format} onChange={(e) => setFormat(e.target.value === 'docx' ? 'docx' : 'html')} disabled={busy}>
            <option value="html">Page web (HTML)</option>
            <option value="docx">Document Word (DOCX)</option>
          </select>
        </label>
      )}
      {templateList.length > 0 && (
        <>
          {' '}
          <label className="checkbox" data-minutes-template-toggle="true">
            <input type="checkbox" checked={withTemplate} disabled={busy} onChange={(e) => setWithTemplate(e.target.checked)} /> Avec un modèle de l’organisation
          </label>
        </>
      )}
      {withTemplate && template && (
        <span data-minutes-template-choice="true">
          {' '}
          <label>
            Modèle{' '}
            <select value={template.id} onChange={(e) => setChosenTemplate(e.target.value)} disabled={busy}>
              {templateList.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} (v{t.publishedVersion})
                </option>
              ))}
            </select>
          </label>{' '}
          <label>
            Format{' '}
            <select value={tFormat} onChange={(e) => setChosenFormat(e.target.value as TemplatedFormat)} disabled={busy} aria-label="Format avec le modèle">
              {formats.map((f) => (
                <option key={f.format} value={f.format} disabled={!!f.disabledReason} title={f.disabledReason}>
                  {f.label}
                </option>
              ))}
            </select>
          </label>
          {!pdfAvailable && <span className="small muted"> {PDF_ABSENT_NOTE}</span>}
        </span>
      )}
      {' '}
      <Button disabled={busy || !detail.editable.content} onClick={() => void store()}>
        Ranger dans la réunion
      </Button>{' '}
      <Button disabled={busy} onClick={() => void saveAs()}>
        Enregistrer sous…
      </Button>
      <ErrorBanner error={error} />
    </div>
  );
}

/** D4 de l'audit du 18/12/2026 (TRV-16) : textes de l'onglet « Compte rendu » sans brouillon. */
export const MINUTES_START_TEXTS = {
  intro: 'Aucun texte pour l’instant. « Rédiger le compte rendu » ouvre les sections à remplir, préremplies avec ce que la réunion contient déjà :',
  write: 'Rédiger le compte rendu',
  readOnly: 'Le compte rendu ne peut plus être rédigé : la réunion est en lecture seule.',
} as const;

/** Réunions dont le brouillon vient d'être demandé par « Rédiger le compte rendu » : leur éditeur prend le curseur à son montage. */
const focusAfterWrite = new Set<string>();

export function MinutesPanel({ detail: loaded }: { detail: MeetingDetail }) {
  const { run, error, busy } = useRunner();
  const [reason, setReason] = useState('');
  // Le choix du compte rendu et les repères sont propres au poste et sans événement : après un changement, le bandeau
  // « Données modifiées » est relu ici (même révision de brouillon seulement).
  const [stamp, setStamp] = useState(0);
  const fresh = useQuery(() => (stamp > 0 ? call('meetings.get', { meetingId: loaded.meeting.id }) : Promise.resolve(null)), [stamp, loaded.meeting.id]);
  const freshDraft = fresh.data?.minutesDraft;
  const detail: MeetingDetail =
    stamp > 0 && freshDraft && loaded.minutesDraft && freshDraft.rev === loaded.minutesDraft.rev ? { ...loaded, minutesDraft: { ...loaded.minutesDraft, sourceChanged: freshDraft.sourceChanged } } : loaded;
  const draft = detail.minutesDraft;
  const versions = [...detail.minutesVersions].reverse();
  // Le brouillon est généré à la clôture par le crochet du module (SCR-A2b) ; sinon (ou en cas d'échec), « Rédiger le compte
  // rendu » ci-dessous le crée et pose le curseur dans sa première section (D4, TRV-16).
  return (
    <div className="meetings-minutes">
      {/* Mandat D-288, r2-source (RD-3a, D-300) : suivi de la transcription et du brouillon après la clôture. */}
      <MinutesProcessing detail={detail} />
      <MinutesMode detail={detail} onChanged={() => setStamp((n) => n + 1)} />
      {draft ? (
        <DraftEditor key={`${draft.rev}`} detail={detail} draft={draft} reason={reason} setReason={setReason} />
      ) : (
        <section className="meetings-block" aria-labelledby="meetings-minutes-start-h" data-minutes-start>
          <h3 id="meetings-minutes-start-h">Compte rendu</h3>
          <p>
            {MINUTES_START_TEXTS.intro} {detail.meetingType.sections.map((s) => s.title).join(', ')}.
          </p>
          {detail.editable.content ? (
            <Button
              disabled={busy}
              data-minutes-write
              onClick={() =>
                void run(async () => {
                  // D4 (TRV-16) : le brouillon est créé, puis le curseur posé dans sa première section (`DraftEditor`).
                  focusAfterWrite.add(detail.meeting.id);
                  try {
                    return await call('meetings.generateMinutes', { meetingId: detail.meeting.id });
                  } catch (e) {
                    focusAfterWrite.delete(detail.meeting.id);
                    throw e;
                  }
                })
              }
            >
              {MINUTES_START_TEXTS.write}
            </Button>
          ) : (
            <p className="small muted">{MINUTES_START_TEXTS.readOnly}</p>
          )}
          <ErrorBanner error={error} />
        </section>
      )}
      <section className="meetings-block" aria-labelledby="meetings-versions-h">
        <h3 id="meetings-versions-h">Versions publiées ({versions.length})</h3>
        {versions.length === 0 ? (
          <p className="muted">Aucune version publiée.</p>
        ) : (
          versions.map((v, i) => (
            <details key={v.id} className="meetings-version" open={i === 0} data-version={v.version}>
              <summary>
                Version {v.version} — publiée le {formatDateTime(v.publishedAt)} par {v.publishedBy} <Badge tone="neutral">Figée</Badge>
                {v.reason && <span className="small"> — correction : {v.reason}</span>}
              </summary>
              {v.sections.map((s) => (
                <div key={s.key} className="meetings-version-section">
                  <h4>{s.title}</h4>
                  <p className="meetings-pre">{s.body}</p>
                </div>
              ))}
              <VersionExport detail={detail} version={v} />
            </details>
          ))
        )}
      </section>
    </div>
  );
}
