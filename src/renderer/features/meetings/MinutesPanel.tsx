/**
 * Compte rendu (UC-32) : brouillon généré par sections selon le type de réunion, corrigeable,
 * publié en version figée ; une correction publiée crée une nouvelle version motivée.
 */
import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { MeetingDetail, MinutesDraft, MinutesRegenerationConflictDetail, MinutesVersion } from '../../../core/contracts/api/meetings';
import { isMinutesTemplate } from '../../../core/documents/minutes-sources';
import { changedSections, editableBody, SECTION_PLACEHOLDERS, storedBody } from '../../../core/meetings/minutes';
import { ApiError, call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { Badge, Button, EmptyState, ErrorBanner, FormField, formatDateTime, restoreFocus } from '../../components/ui';
import { clearRecoveryCopy, dropStoredCopy, flushRecoveryCopy, joinTyping, readRecoveryCopy, writeRecoveryCopy, type LocalCopy } from './common';
import { RecoveredBanner } from './RecoveredBanner';
import { MinutesMode } from './MinutesMode';
import { MinutesProcessing } from './MinutesProcessing';
import { MinutesRegenerateButton, MinutesRegenerateConflicts, regenerationSummary, regenerationSummaryFor, rememberRegenerationSummary, takeRegenerationFocus, type RegenerateResolution } from './MinutesRegenerateConflicts';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';
import { useRunner, type Runner } from '../../components/use-runner';

const CHANGE_LABELS = { modified: 'modifiée', added: 'ajoutée', removed: 'retirée' } as const;

/** Texte comme il est enregistré : sans blancs à la fin. */
const tidy = (body: string) => body.replace(/\s+$/u, '');

/** Corrections non enregistrées retrouvées pour ce brouillon (copie de secours dans la base chiffrée de l'espace, SAP-01). */
export async function recoveredBodies(key: string, draft: MinutesDraft): Promise<{ copy: LocalCopy; bodies: Record<string, string> } | null> {
  const copy = await readRecoveryCopy(key);
  if (!copy) return null;
  try {
    const bodies = JSON.parse(copy.value) as Record<string, string>;
    const useful = Object.entries(bodies).filter(([k, v]) => typeof v === 'string' && draft.sections.some((s) => s.key === k && tidy(s.body) !== tidy(v)));
    if (useful.length === 0) {
      dropStoredCopy(key);
      return null;
    }
    return { copy, bodies: Object.fromEntries(useful) };
  } catch {
    dropStoredCopy(key);
    return null;
  }
}

/**
 * Textes à garder à l'écran après un enregistrement. `typed` : ceux de maintenant ; `shown` : ceux de l'envoi ; `stored` : le brouillon rendu.
 * Une section où le service a réuni deux écritures montre la sienne ; ce qui y a été tapé pendant l'envoi est mis à part, pour le bandeau.
 */
export function afterSave(typed: Record<string, string>, shown: (key: string) => string, stored: readonly { key: string; body: string }[]) {
  const kept: Record<string, string> = {};
  const aside: Record<string, string> = {};
  for (const [key, body] of Object.entries(typed)) {
    const now = stored.find((s) => s.key === key)?.body;
    if (now !== undefined && tidy(now) === tidy(shown(key))) kept[key] = body;
    else if (tidy(body) !== tidy(shown(key))) aside[key] = body;
  }
  return { kept, aside };
}

type Recovered = { copy: LocalCopy; bodies: Record<string, string> };

/** Saisie retrouvée (`first`) réunie avec la suivante, section par section (`joinTyping`) ; `base` : texte enregistré d'une section. */
function joinBodies(sections: MinutesDraft['sections'], base: (key: string) => string, first: Record<string, string>, next: Record<string, string>): Record<string, string> {
  const out = { ...first };
  for (const [key, body] of Object.entries(next)) {
    const kind = sections.find((s) => s.key === key)?.kind ?? 'free';
    out[key] = first[key] === undefined ? body : storedBody(kind, joinTyping(editableBody(kind, base(key)), editableBody(kind, first[key]), editableBody(kind, body)));
  }
  return out;
}

/** Saisie en cours, gardée quand l'éditeur est remonté : textes à l'écran pour la révision `rev`, champ qui a le curseur, saisie du bandeau, derniers textes enregistrés d'ici. */
interface Typing {
  rev: number;
  bodies: Record<string, string>;
  field: { id: string; start: number | null; end: number | null; scroll: number } | null;
  recovered: Recovered | null;
  saved: Record<string, string>;
  /** Dernières copies de secours demandées par cet écran : lue ensuite, l'une d'elles n'est que l'étape d'avant de ce qui est tapé. */
  copies: string[];
}

/** Bien plus de frappes qu'il n'en passe entre une copie de secours et sa lecture. */
const COPIES_KEPT = 100;

/**
 * L'éditeur est remonté à chaque révision du brouillon (`key`). `MinutesPanel` tient donc ce qui doit survivre à un enregistrement fait
 * sans cesser d'écrire (Ctrl+S) : `reason`, le motif de la correction (recette Windows du 2026-12-16), `typing` (celle du 2026-12-22) et
 * `runner`, l'attente et le refus d'une publication qui enregistre d'abord.
 */
function DraftEditor({
  detail,
  draft,
  reason,
  setReason,
  typing,
  runner,
}: {
  detail: MeetingDetail;
  draft: MinutesDraft;
  reason: string;
  setReason: Dispatch<SetStateAction<string>>;
  typing: RefObject<Typing>;
  runner: Runner;
}) {
  const meetingId = detail.meeting.id;
  const localKey = `minutes:${meetingId}`;
  const [bodies, setBodiesState] = useState<Record<string, string>>(() => (typing.current.rev === draft.rev ? typing.current.bodies : {}));
  // Brouillon rendu par le dernier enregistrement, en attendant que la nouvelle révision arrive.
  const [stored, setStored] = useState<Record<string, string>>({});
  const [recovered, setRecoveredState] = useState(typing.current.recovered);
  const setRecovered = (next: Recovered | null) => {
    typing.current.recovered = next;
    setRecoveredState(next);
  };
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
  const root = useRef<HTMLElement>(null);
  // Le curseur revient dans le champ où la personne écrivait, avant l'affichage : aucune touche ne tombe à côté.
  useLayoutEffect(() => {
    const here = root.current;
    const kept = typing.current;
    const { field } = kept;
    kept.field = null;
    if (kept.rev !== draft.rev) Object.assign(kept, { rev: draft.rev, bodies: {} });
    const target = field && here?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`#${CSS.escape(field.id)}`);
    if (target) {
      target.focus({ preventScroll: true });
      target.setSelectionRange(field.start, field.end);
      target.scrollTop = field.scroll;
    }
    return () => {
      const active = document.activeElement;
      if ((active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) && active.type.startsWith('text') && active.id && here?.contains(active))
        kept.field = { id: active.id, start: active.selectionStart, end: active.selectionEnd, scroll: active.scrollTop };
    };
  }, [typing, draft.rev]);
  /** Texte enregistré d'une section : dans `base`, sinon dans le brouillon. */
  const savedIn = (base: Record<string, string>) => (key: string) => base[key] ?? draft.sections.find((s) => s.key === key)?.body ?? '';
  /** Copie de secours de ce qui n'est pas enregistré, saisie du bandeau comprise tant que la personne n'a pas répondu ; `base` : textes enregistrés. */
  const keepCopy = (typed: Record<string, string>, base: Record<string, string>) => {
    const savedBody = savedIn(base);
    const own = Object.entries(typed).filter(([k, v]) => tidy(savedBody(k)) !== tidy(v));
    const pending = joinBodies(draft.sections, savedBody, typing.current.recovered?.bodies ?? {}, Object.fromEntries(own));
    if (Object.keys(pending).length) {
      const copy = JSON.stringify(pending);
      typing.current.copies = [...typing.current.copies, copy].slice(-COPIES_KEPT);
      writeRecoveryCopy(localKey, copy);
    } else void clearRecoveryCopy(localKey);
  };
  // Copie de secours lue à l'ouverture du brouillon (l'éditeur est remonté à chaque révision : `draft` est fixe ici) ;
  // une copie en attente part tout de suite quand l'éditeur est quitté.
  useEffect(() => {
    let live = true;
    void recoveredBodies(localKey, draft).then((copied) => {
      // Une autre révision est affichée : son éditeur relit la copie. L'écran seulement quitté, lui, laisse finir : la frappe d'avant la
      // lecture ne doit pas remplacer la saisie retrouvée.
      if (!live && typing.current.rev !== draft.rev) return;
      const { bodies: mine, recovered: before, saved } = typing.current;
      const text = (key: string) => tidy(draft.sections.find((s) => s.key === key)?.body ?? '');
      // À ne pas proposer : ce qui est tapé en ce moment, déjà à l'écran (réuni ou non à la saisie du bandeau) ; un texte enregistré
      // d'ici, même réuni depuis avec un autre ; une copie faite par cet écran (`own`), dont la suite est tapée.
      const own = copied !== null && typing.current.copies.includes(copied.copy.value);
      const typed = Object.keys(mine).filter((k) => tidy(mine[k]!) !== text(k));
      const onScreen = (k: string, v: string) => typed.includes(k) && (own || before?.bodies[k] !== undefined || tidy(v) === tidy(mine[k]!));
      const done = ([k, v]: [string, string]) => tidy(v) === text(k) || (saved[k] !== undefined && tidy(v) === tidy(saved[k]));
      const found = Object.entries(copied?.bodies ?? {});
      const fresh = found.filter((e) => !onScreen(...e) && !done(e));
      const offered = Object.fromEntries([...Object.entries(before?.bodies ?? {}).filter((e) => !done(e)), ...fresh]);
      const copy = (fresh.length ? copied?.copy : null) ?? before?.copy;
      setRecovered(copy && Object.keys(offered).length ? { copy, bodies: offered } : null);
      if (Object.keys(mine).length || fresh.length < found.length) keepCopy(mine, {});
    });
    return () => {
      live = false;
      flushRecoveryCopy(localKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- lu une fois par révision du brouillon (éditeur remonté)
  }, [localKey]);
  const toast = useToast();
  const { run, error, busy } = runner;
  const editable = detail.editable.content;
  const body = (key: string) => bodies[key] ?? stored[key] ?? draft.sections.find((s) => s.key === key)?.body ?? '';
  const changed = draft.sections.filter((s) => bodies[s.key] !== undefined && tidy(bodies[s.key]!) !== tidy(stored[s.key] ?? s.body));
  const last = detail.minutesVersions.at(-1);
  const nextVersion = (last?.version ?? 0) + 1;
  const isCorrection = !!last;
  const current = draft.sections.map((s) => ({ ...s, body: tidy(body(s.key)) }));
  const diff = changedSections(last?.sections, current);
  const nothingToPublish = isCorrection && diff.length === 0;

  /** Révision que l'enregistrement complète : celle du brouillon, ou celle du dernier enregistrement si elle n'est pas encore arrivée. */
  const rev = () => Math.max(typing.current.rev, draft.rev);
  const setBodies = (next: Record<string, string>) => {
    typing.current.rev = rev();
    typing.current.bodies = next;
    // Retouchée depuis : une section n'est plus « enregistrée d'ici ».
    for (const [k, v] of Object.entries(next)) if (v !== bodies[k]) delete typing.current.saved[k];
    setBodiesState(next);
    keepCopy(next, stored);
  };
  const save = async () => {
    const sentRev = rev();
    const sections = changed.map((s) => ({ key: s.key, body: bodies[s.key]! }));
    const r = await run(() => call('meetings.saveMinutesDraft', { meetingId, rev: sentRev, sections }), 'Corrections enregistrées');
    if (!r) return r;
    for (const s of sections) typing.current.saved[s.key] = s.body;
    // Une autre révision est déjà à l'écran : elle a son éditeur, et la copie de secours garde la saisie.
    if (typing.current.rev !== sentRev) return r;
    const { kept, aside } = afterSave(typing.current.bodies, body, r.sections);
    const base = Object.fromEntries(r.sections.map((s) => [s.key, s.body]));
    // Saisie du bandeau sans réponse : elle garde aussi le texte enregistré de sa section, que la reprendre ne doit pas effacer.
    const before = typing.current.recovered;
    const sent = sections.filter((s) => before?.bodies[s.key] !== undefined).map((s) => [s.key, s.body] as const);
    const left = joinBodies(draft.sections, savedIn(stored), before?.bodies ?? {}, Object.fromEntries(sent));
    for (const [k, v] of sent) if (tidy(left[k]!) === tidy(v)) delete left[k];
    const waiting = joinBodies(draft.sections, savedIn(base), left, aside);
    const copy = Object.keys(aside).length ? { value: '', at: new Date().toISOString() } : before?.copy;
    setRecovered(copy && Object.keys(waiting).length ? { copy, bodies: waiting } : null);
    typing.current.rev = r.rev;
    typing.current.bodies = kept;
    setStored(base);
    setBodiesState(kept);
    keepCopy(kept, base);
    return r;
  };
  // Corrections non enregistrées, ou retrouvées et pas encore rétablies (bandeau) : la régénération attend qu'elles soient enregistrées.
  const unsavedForRegen = changed.length > 0 || (recovered !== null && editable);
  const regenerate = async (resolutions?: RegenerateResolution[]) => {
    if (unsavedForRegen) return; // corrections non enregistrées ou retrouvées : « Enregistrez d'abord vos corrections »
    let found: { rev: number; sections: MinutesRegenerationConflictDetail[] } | null = null;
    const expectedRev = conflicts?.rev ?? rev();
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
      // Rien à enregistrer au départ (contrôlé plus haut) : ce qui a été tapé pendant la génération reste dans la copie de secours, proposée ensuite.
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
    const r = await run(() => call('meetings.publishMinutes', { meetingId, ...(sent.trim() ? { reason: sent } : {}) }), (v) => `Compte rendu validé : version ${v.version}`);
    // Vidé seulement si le motif n'a pas été retouché pendant l'envoi.
    if (r) setReason((t) => (t === sent ? '' : t));
  };

  return (
    <section className="meetings-block" aria-labelledby="meetings-draft-h" ref={root}>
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
          Ces éléments liés ne peuvent pas être repris dans leur état du jour de la réunion :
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
            // Ce qui a été tapé depuis dans ces sections reste, à la suite de la saisie reprise.
            const here = Object.fromEntries(Object.keys(recovered.bodies).map((k) => [k, body(k)]));
            setRecovered(null);
            setBodies({ ...bodies, ...joinBodies(draft.sections, savedIn(stored), recovered.bodies, here) });
          }}
          onDiscard={() => {
            setRecovered(null);
            keepCopy(bodies, stored);
          }}
        />
      )}
      <div className="meetings-minutes-sections">
        {draft.sections.map((s) => (
          <FormField key={s.key} label={s.title} htmlFor={`meetings-min-${s.key}`}>
            {/* Audit du 21/12 (NOV-07) : section vide montrée vide, avec un exemple grisé ; laissée vide, elle reste « Aucun élément. ». */}
            <textarea
              id={`meetings-min-${s.key}`}
              data-section-kind={s.kind}
              rows={Math.min(14, Math.max(3, body(s.key).split('\n').length + 1))}
              value={editableBody(s.kind, body(s.key))}
              placeholder={SECTION_PLACEHOLDERS[s.kind]}
              disabled={!editable}
              onChange={(e) => setBodies({ ...bodies, [s.key]: storedBody(s.kind, e.target.value) })}
            />
          </FormField>
        ))}
      </div>
      {editable && (
        <>
          <div className="meetings-point-tools">
            <Button data-shortcut="save" disabled={busy || changed.length === 0} onClick={() => void save()}>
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
              <>Valider le compte rendu le fige (version 1) ; toute correction ultérieure créera une nouvelle version.</>
            )}
          </div>
          <div className="meetings-publish">
            {isCorrection && !nothingToPublish && (
              <FormField label="Motif de la correction" htmlFor="meetings-min-reason" required hint={`La version ${nextVersion - 1} reste consultable telle quelle.`}>
                <input id="meetings-min-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} />
              </FormField>
            )}
            <Button variant="primary" disabled={busy || nothingToPublish || draft.sourceChanged === true || (isCorrection && !reason.trim())} onClick={() => void publish()}>
              {/* Audit du 21/12 (NOV-07) : « Valider », le mot de la personne ; « Marquer la réunion comme tenue » est proposé ensuite. */}
              {isCorrection ? `Valider la version ${nextVersion}` : 'Valider le compte rendu'}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/** Formats du fichier avec un modèle (contrat v3) : le format du modèle (`docx` → Word, `odt` → ODT) et le PDF, converti par Word ou LibreOffice s'il est installé. */
export type TemplatedFormat = 'docx' | 'odt' | 'pdf';
export const PDF_ABSENT_NOTE = 'PDF indisponible : il faut Word ou LibreOffice, et Project OS n’en a trouvé aucun utilisable sur ce poste. Exportez en Word ou en ODT.';
export function templatedFormats(templateFormat: 'docx' | 'odt', pdfAvailable: boolean): { format: TemplatedFormat; label: string; disabledReason?: string }[] {
  return [
    templateFormat === 'odt' ? { format: 'odt', label: 'Document ODT (LibreOffice)' } : { format: 'docx', label: 'Document Word (DOCX)' },
    pdfAvailable ? { format: 'pdf', label: 'PDF' } : { format: 'pdf', label: 'PDF (indisponible sur ce poste)', disabledReason: PDF_ABSENT_NOTE },
  ];
}
/** Présélection (C-b) : le dernier modèle publié (liste déjà triée, le plus récent d'abord) ; le choix se refait à chaque création. */
export function preselectedTemplate<T extends { id: string }>(templates: readonly T[]): string {
  return templates[0]?.id ?? '';
}
type PlainFormat = 'html' | 'docx' | 'pdf';
const FILE_FILTERS: Record<PlainFormat | TemplatedFormat, { name: string; extensions: string[] }> = {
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
 * `@cr.sections`, `isMinutesTemplate`). Lecture en échec : dite par l'encart, l'export sans modèle
 * reste possible. (Cette lecture est l'écho de celle de l'écran des modèles : un module d'interface n'en importe pas un autre.)
 */
async function loadMinutesTemplates(): Promise<MinutesTemplateOption[]> {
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
}

/**
 * Export d'une version publiée (SCR-A5) : copie rangée dans la réunion, ou fichier à un emplacement choisi hors de l'espace (R-41).
 * Sans modèle (par défaut) : page web, Word simple ou PDF (D-1405). Avec un modèle de l'organisation (CR-MODELE) : Word ou ODT selon le
 * modèle, PDF si Word ou LibreOffice est installé ; le modèle se choisit à chaque création, le dernier publié est présélectionné.
 */
function VersionExport({ detail, version }: { detail: MeetingDetail; version: MinutesVersion }) {
  const { run, error, busy } = useRunner();
  const toast = useToast();
  const meetingId = detail.meeting.id;
  const [format, setFormat] = useState<PlainFormat>('html');
  const templates = useQuery(loadMinutesTemplates, []);
  const templateList = templates.data ?? [];
  const converter = useQuery(() => call('documents.converterStatus'), [], exceptProjectContent);
  const [withTemplate, setWithTemplate] = useState(false);
  const [chosenTemplate, setChosenTemplate] = useState('');
  const [chosenFormat, setChosenFormat] = useState<TemplatedFormat>('docx');
  const template = templateList.find((t) => t.id === (chosenTemplate || preselectedTemplate(templateList)));
  const pdfAvailable = converter.data?.state === 'available' || converter.data?.families.text === true;
  const formats = template ? templatedFormats(template.format, pdfAvailable) : [];
  const templated = withTemplate && !!template;
  const tFormat = formats.find((f) => f.format === chosenFormat && !f.disabledReason)?.format ?? formats.find((f) => !f.disabledReason)?.format ?? 'docx';
  const ext: PlainFormat | TemplatedFormat = templated ? tFormat : format;
  const request = () => ({ meetingId, version: version.version, minutesId: version.id, ...(templated ? { templateId: template.id, format: tFormat } : { format }) });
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
          <select value={format} onChange={(e) => setFormat(e.target.value as PlainFormat)} disabled={busy}>
            <option value="html">Page web (HTML)</option>
            <option value="docx">Document Word (DOCX)</option>
            <option value="pdf">Document PDF</option>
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

export function MinutesPanel({ detail: loaded }: { detail: MeetingDetail }) {
  const runner = useRunner();
  const { run, error, busy } = runner;
  const [reason, setReason] = useState('');
  const typing = useRef<Typing>({ rev: 0, bodies: {}, field: null, recovered: null, saved: {}, copies: [] });
  // Le choix du compte rendu et les repères sont propres au poste et sans événement : après un changement, le bandeau
  // « Données modifiées » est relu ici (même révision de brouillon seulement).
  const [stamp, setStamp] = useState(0);
  const fresh = useQuery(() => (stamp > 0 ? call('meetings.get', { meetingId: loaded.meeting.id }) : Promise.resolve(null)), [stamp, loaded.meeting.id]);
  const freshDraft = fresh.data?.minutesDraft;
  const detail: MeetingDetail =
    stamp > 0 && freshDraft && loaded.minutesDraft && freshDraft.rev === loaded.minutesDraft.rev ? { ...loaded, minutesDraft: { ...loaded.minutesDraft, sourceChanged: freshDraft.sourceChanged } } : loaded;
  const draft = detail.minutesDraft;
  const versions = [...detail.minutesVersions].reverse();
  // Le brouillon est généré à la clôture par le crochet du module (SCR-A2b) ; en cas d'échec, le bouton « Commencer le
  // compte rendu » ci-dessous relance.
  return (
    <div className="meetings-minutes">
      {/* Mandat D-288, r2-source (RD-3a, D-300) : suivi de la transcription et du brouillon après la clôture. */}
      <MinutesProcessing detail={detail} />
      <MinutesMode detail={detail} onChanged={() => setStamp((n) => n + 1)} />
      {draft ? (
        <DraftEditor key={`${draft.rev}`} detail={detail} draft={draft} reason={reason} setReason={setReason} typing={typing} runner={runner} />
      ) : (
        <EmptyState
          title="Compte rendu pas encore commencé"
          action={
            detail.editable.content && (
              <Button variant="primary" disabled={busy} onClick={() => void run(() => call('meetings.generateMinutes', { meetingId: detail.meeting.id }), 'Compte rendu commencé')}>
                Commencer le compte rendu
              </Button>
            )
          }
        >
          Le compte rendu s’ouvre prérempli avec l’ordre du jour et ce qui a été noté ou décidé ; vous écrivez ensuite dans chaque rubrique. Rubriques du type «{' '}
          {detail.meetingType.label} » : {detail.meetingType.sections.map((s) => s.title).join(', ')}.
          <ErrorBanner error={error} />
        </EmptyState>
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
