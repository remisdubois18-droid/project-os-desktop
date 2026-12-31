/**
 * Onglet « Communications » d'un projet (COM-1a) : choisir, créer ou copier un standard, rédiger le modèle (objet et corps
 * à variables), voir l'aperçu aux valeurs réelles du projet, choisir le format (texte, mail, Teams, Word) et copier.
 * Aucune planification. La copie passe par le processus principal (`communications.copy`). L'envoi par courriel (BAO-9) est
 * facultatif : boîte commune `components/send-by-mail/`, par une voie existante, toujours après aperçu exact et accord.
 *
 * MANDAT-AUTONOMIE, tranche l3-1b (L3.8-a ; Demande BAO-7-D6) : ouvert par « Préparer le rapport » d'un point (`ctx.opening`),
 * l'onglet sélectionne la copie du projet du standard « Rapport d'avancement ou de comité » (non archivée), ou, s'il n'y en a pas,
 * règle « Partir d’un modèle » sur lui pour « Ajouter ce standard » ; un bandeau dit « Rapport du point du JJ/MM/AAAA ». Point
 * disparu ou illisible : le bandeau le dit et les valeurs restent « à compléter », jamais le dernier point à sa place. Ouvert
 * directement, l'onglet garde son comportement d'avant (aucune sélection, premier standard, dernier point).
 *
 * Audit US-020 (FUN-10) : un seul lieu pour communiquer. Si la méthode porte un plan de communication (bloc `modules.stakeholders`,
 * `plan`), il s'affiche en tête de l'onglet ; « Ouvrir » sur une ligne sélectionne sa communication dans « Vos communications ».
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useDirtyGuard } from '../../components/leave-guard';
import {
  COMMUNICATION_FORMAT_LABELS,
  COMMUNICATION_FORMATS,
  COMMUNICATION_VARIABLES,
  overdueAssignees,
  renderCommunication,
  STANDARD_COMMUNICATIONS,
  usedVariables,
  type CommunicationFormat,
} from '../../../core/communications';
import type { CommunicationRecord } from '../../../core/contracts/api/communications';
import { resolveStakeholdersConfig } from '../../../core/stakeholders';
import { formatDateFr } from '../../../core/domain/dates';
import { projectWritable, teamRightNote } from '../../../core/domain/project-writable';
import { besideBridge } from '../../api/beside';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { PageActions } from '../../components/page-actions';
import { Badge, Button, EmptyState, ErrorBanner, Spinner } from '../../components/ui';
import { OtherActions } from '../../components/OtherActions';
import { useToast } from '../../components/toast';
import { ChannelSend } from '../../components/channel-send/ChannelSend';
import { SendByMail } from '../../components/send-by-mail/SendByMail';
// BAO-9 (relance D-264/D-265, R-2) : phrase d'envoi du compte rendu réglée pour ce projet.
import { MinutesPhraseSettings } from '../../components/send-by-mail/PhraseSettings';
import type { ProjectContext } from '../types';
import { useMessageTemplates } from '../../components/message-templates';
import { CommunicationPlanView } from './CommunicationPlan';
import { REPORT_STANDARD_KEY, reportStandardCopy, useChosenPoint, useCommunicationContext, type ChosenPointState } from './data';

const OWN = 'modele:';

const variableLabel = (name: string) => COMMUNICATION_VARIABLES.find((v) => v.name === name)?.label ?? name;

interface Draft {
  title: string;
  subject: string;
  body: string;
}

export function CommunicationsTab({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const toast = useToast();
  // Tranche l3-1b : point choisi par « Préparer le rapport » (lu une fois ici, pour le bandeau et pour le texte), ou `null`.
  const chosen = useChosenPoint(ctx);
  const [showArchived, setShowArchived] = useState(false);
  const list = useQuery(
    () => call('communications.list', { projectId, includeArchived: showArchived }),
    [projectId, showArchived],
    (n) => n.some((x) => x.entityKind === 'communication'),
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Ouvert depuis l'avis d'un automatisme (D-707) : le message préparé, déjà choisi.
  const opening = ctx.opening;
  useEffect(() => {
    if (opening?.anchor) setSelectedId(opening.anchor);
  }, [opening]);
  // Textes modifiés et non enregistrés, par communication : ouvrir une autre communication ne les perd pas (AUD-4).
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const keepDraft = (id: string, d: Draft | null) =>
    setDrafts((all) => {
      if (d === null) {
        if (!(id in all)) return all;
        const { [id]: _gone, ...rest } = all;
        return rest;
      }
      return { ...all, [id]: d };
    });
  // RCI-05 (audit du 21/12/2026) : une communication modifiée et non enregistrée (affichée ou gardée par la liste) : quitter la
  // rubrique demande confirmation.
  // Seulement les communications encore dans la liste : un brouillon d'une communication archivée puis masquée ne bloque pas.
  useDirtyGuard(Object.keys(drafts).some((id) => list.data?.some((r) => r.id === id) ?? true));
  // Ouvert sur un point choisi : « Partir d’un modèle » réglé d'avance sur « Rapport d'avancement ou de comité ».
  const [standardChoice, setStandardKey] = useState<string | null>(null);
  const standardKey = standardChoice ?? (chosen ? REPORT_STANDARD_KEY : STANDARD_COMMUNICATIONS[0]!.key);
  /** Modèles de messages de l'Espace de travail (D-624), proposés avant ceux qui sont fournis ; valeur du choix : « modele:<id> ». */
  const own = useMessageTemplates();
  const ownKey = standardKey.startsWith(OWN) ? standardKey.slice(OWN.length) : null;
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const standardId = useId();

  const records = list.data ?? [];
  // Ouvert sur un point choisi et rien encore sélectionné : la copie du projet du standard du rapport (non archivée), puis gardée
  // (une autre copie modifiée ensuite ne prend pas sa place).
  const reportCopy = chosen ? reportStandardCopy(records) : null;
  useEffect(() => {
    if (selectedId === null && reportCopy) setSelectedId(reportCopy.id);
  }, [reportCopy?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownId = selectedId ?? reportCopy?.id ?? null;
  const selected = records.find((r) => r.id === shownId) ?? null;
  // V-20 : rien encore à choisir, pas de second encart vide à droite de la liste.
  const showMain = selected !== null || records.length > 0 || chosen !== null;

  const run = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(toApiError(e));
      return null;
    } finally {
      setBusy(false);
    }
  };

  /** Communication tout juste créée : son titre provisoire prend le clavier, prêt à être remplacé. */
  const [fresh, setFresh] = useState<string | null>(null);
  const create = async () => {
    const r = await run(() => call('communications.create', { projectId, title: 'Nouvelle communication', subject: '', body: '' }));
    if (!r) return;
    setFresh(r.id);
    setSelectedId(r.id);
  };
  const addStandard = async () => {
    const r = await run(() => (ownKey ? call('communications.copyTemplate', { projectId, templateId: ownKey }) : call('communications.copyStandard', { projectId, standardKey })));
    if (r) {
      setSelectedId(r.id);
      toast.success(`« ${r.title} » ajoutée à vos communications`);
    }
  };

  if (list.loading && !list.data) return <Spinner />;
  const writable = projectWritable(ctx.project, 'pilotage');
  const standard = STANDARD_COMMUNICATIONS.find((s) => s.key === standardKey);
  const planConfig = resolveStakeholdersConfig(ctx.method.definition).config;
  // « Ouvrir » d'une ligne du plan : la communication trouvée (titre unique, non archivée) est sélectionnée dans la liste.
  const openFromPlan = (title: string) => {
    const found = records.find((r) => !r.archived && r.title === title);
    if (found) setSelectedId(found.id);
  };

  // Sans plan de communication, c'est le geste principal de la page : au bout du titre (UXE-20). Avec un plan, « + » du plan l'est déjà.
  const createButton = (
    <Button size={planConfig?.plan ? 'sm' : undefined} variant={planConfig?.plan || selected ? 'secondary' : 'primary'} data-shortcut={planConfig?.plan ? undefined : 'new'} disabled={busy} onClick={() => void create()}>
      + Communication
    </Button>
  );

  return (
    <div className="comm" data-comm="racine">
      {!planConfig?.plan && writable && <PageActions>{createButton}</PageActions>}
      {planConfig?.plan && <CommunicationPlanView ctx={ctx} config={planConfig} onOpen={openFromPlan} />}
      <aside className="comm-side" aria-label="Vos communications">
        <h2>Vos communications</h2>
        <ErrorBanner error={list.error} />
        {records.length === 0 && !list.data ? null : records.length === 0 ? (
          <p className="small muted">Aucune communication pour ce projet. Ajoutez un modèle standard ou créez le vôtre.</p>
        ) : (
          <ul className="comm-list" data-comm="liste">
            {records.map((r) => (
              <li key={r.id}>
                <button type="button" className="comm-item" aria-current={r.id === shownId} onClick={() => setSelectedId(r.id)}>
                  {r.title} {r.archived && <Badge>archivée</Badge>}
                </button>
              </li>
            ))}
          </ul>
        )}
        <label className="small">
          <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Afficher les archivées
        </label>
        <div className="comm-field">
          <label htmlFor={standardId}>Partir d’un modèle</label>
          <select id={standardId} value={standardKey} onChange={(e) => setStandardKey(e.target.value)}>
            {(own.data?.length ?? 0) > 0 && (
              <optgroup label="Vos modèles">
                {own.data!.map((t) => (
                  <option key={t.id} value={`${OWN}${t.id}`}>
                    {t.title}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Fournis avec Project OS">
              {STANDARD_COMMUNICATIONS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.title}
                </option>
              ))}
            </optgroup>
          </select>
          {standard && <span className="small muted">{standard.purpose}</span>}
        </div>
        <div className="comm-row">
          <Button size="sm" disabled={busy || !writable} onClick={() => void addStandard()}>
            {ownKey ? 'Ajouter ce modèle' : 'Ajouter ce standard'}
          </Button>
          {planConfig?.plan && writable && createButton}
          <ChannelSend projectId={projectId} choices={[{ key: 'progress', label: 'Point d’avancement', content: { kind: 'progress' } }, { key: 'text', label: 'Texte libre', content: null }]} />
        </div>
        <ErrorBanner error={error} />
      </aside>
      {showMain && (
      <section className="comm-main" aria-label="Communication">
        {chosen && <ChosenPointBanner chosen={chosen} hasCopy={reportCopy !== null} />}
        {selected ? (
          <Editor key={selected.id} fresh={fresh === selected.id} onFresh={() => setFresh(null)} ctx={ctx} record={selected} kept={drafts[selected.id]} onKeep={keepDraft} onChanged={(r) => setSelectedId(r.id)} onError={setError} run={run} chosen={chosen} />
        ) : (
          <EmptyState title="Choisissez une communication">Le texte s’affiche avec les valeurs réelles du projet (retards, décisions, prochaine réunion…), prêt à copier.</EmptyState>
        )}
      </section>
      )}
      {/* BAO-9 (R-2) : réglage de la phrase d'envoi du compte rendu de ce projet (sur toute la largeur, sous la communication). */}
      {!besideBridge() && (
        <div className="send-mail-phrase-row">
          {/* V-20 : réglage rare, replié comme sur la page « Connecteurs ». */}
          <OtherActions label="Texte d’envoi des comptes rendus">
            <MinutesPhraseSettings level="project" projectId={projectId} />
          </OtherActions>
        </div>
      )}
    </div>
  );
}

/**
 * Tranche l3-1b : bandeau de l'onglet ouvert sur un point choisi. Il dit la date du point lu, ou que le point est introuvable ou
 * illisible (aucune date, rien du dernier point) ; sans copie du texte du rapport, il dit comment l'ajouter.
 */
function ChosenPointBanner({ chosen, hasCopy }: { chosen: ChosenPointState; hasCopy: boolean }) {
  const state = chosen.loading ? 'lecture' : chosen.found ? 'lu' : 'introuvable';
  return (
    <div className="banner banner-info" role="status" data-comm="point-choisi" data-point={state}>
      {chosen.loading ? (
        <strong>Rapport d’un point choisi : lecture du point…</strong>
      ) : chosen.found && chosen.point.reportDate ? (
        <>
          <strong>Rapport du point du {formatDateFr(chosen.point.reportDate)}</strong>
          <span className="small"> — les valeurs du texte sont celles de ce point, et de lui seul. Ouverte directement, la rubrique reprend le dernier point.</span>
        </>
      ) : (
        <>
          <strong>Rapport d’un point choisi : point introuvable ou illisible.</strong>
          <span className="small"> Les valeurs du rapport restent « à compléter » ; le dernier point n’est pas repris à sa place.</span>
        </>
      )}
      {!hasCopy && <p className="small" data-comm="point-sans-texte">Ajoutez le standard « Rapport d’avancement ou de comité » (déjà choisi dans « Partir d’un modèle ») pour préparer ce rapport.</p>}
    </div>
  );
}

function Editor({
  ctx,
  fresh,
  onFresh,
  record,
  kept,
  onKeep,
  onChanged,
  onError,
  run,
  chosen,
}: {
  ctx: ProjectContext;
  /** Tout juste créée ici : le clavier va à son titre. */
  fresh: boolean;
  onFresh: () => void;
  record: CommunicationRecord;
  /** Texte non enregistré gardé par la liste, s'il y en a un. */
  kept: Draft | undefined;
  onKeep: (id: string, draft: Draft | null) => void;
  onChanged: (r: CommunicationRecord) => void;
  onError: (e: ApiError | null) => void;
  run: <T>(fn: () => Promise<T>) => Promise<T | null>;
  /** Point choisi de l'onglet (tranche l3-1b), ou `null` : onglet ouvert directement. */
  chosen: ChosenPointState | null;
}) {
  const projectId = ctx.project.id;
  const toast = useToast();
  const ids = { title: useId(), subject: useId(), body: useId(), assignee: useId(), meeting: useId(), variable: useId() };
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!fresh) return;
    titleRef.current?.focus();
    titleRef.current?.select();
    onFresh();
  }, [fresh]); // eslint-disable-line react-hooks/exhaustive-deps -- à la création seulement
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState<Draft>(kept ?? { title: record.title, subject: record.subject, body: record.body });
  const [format, setFormat] = useState<CommunicationFormat>('text');
  const [assignee, setAssignee] = useState<string | null>(null);
  const [meetingChoice, setMeetingChoice] = useState<string | null>(null);

  const dirty = draft.title !== record.title || draft.subject !== record.subject || draft.body !== record.body;
  useEffect(() => {
    onKeep(record.id, dirty ? draft : null);
  }, [dirty, draft, record.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const used = useMemo(() => usedVariables({ title: draft.title, subject: draft.subject, body: draft.body }), [draft]);
  const needs = {
    risks: used.includes('risques'),
    minutes: used.some((v) => v === 'compte_rendu' || v === 'reunion' || v === 'version_compte_rendu'),
  };
  const wantsAssignee = used.includes('responsable') || used.includes('retards_responsable');
  const { context, cockpit, published, publishedUnread, meetingId, minutesLoading } = useCommunicationContext(ctx, needs, { assignee, meetingId: meetingChoice }, chosen);
  const rendered = useMemo(() => renderCommunication(draft, context, format), [draft, context, format]);
  const assignees = overdueAssignees(cockpit);

  const save = async () => {
    const r = await run(() => call('communications.update', { projectId, id: record.id, ...draft, rev: record.rev }));
    if (r) {
      setDraft({ title: r.title, subject: r.subject, body: r.body });
      toast.success('Communication enregistrée');
    }
  };
  const archive = async () => {
    const r = await run(() => call('communications.archive', { projectId, id: record.id, archived: !record.archived }));
    if (r) onChanged(r);
  };
  const share = () => run(() => call('communications.createTemplate', draft)).then((r) => r && toast.success(`« ${r.title} » est maintenant un modèle, proposé dans tous vos projets`));
  const copy = async () => {
    onError(null);
    const r = await run(() => call('communications.copy', { projectId, text: rendered.text, ...(rendered.html ? { html: rendered.html } : {}) }));
    if (r) toast.success(r.withHtml ? 'Copié avec mise en forme : collez dans Word' : `Copié au format « ${COMMUNICATION_FORMAT_LABELS[format]} »`);
  };
  const insertVariable = (name: string) => {
    const el = bodyRef.current;
    const token = `{{${name}}}`;
    const at = el ? el.selectionStart : draft.body.length;
    const end = el ? el.selectionEnd : at;
    setDraft((d) => ({ ...d, body: d.body.slice(0, at) + token + d.body.slice(end) }));
    el?.focus();
  };

  return (
    <>
      <div className="comm-field">
        <label htmlFor={ids.title}>Titre</label>
        <input ref={titleRef} id={ids.title} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
      </div>
      <div className="comm-field">
        <label htmlFor={ids.subject}>Objet</label>
        <input id={ids.subject} value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
      </div>
      <div className="comm-field">
        <label htmlFor={ids.body}>Corps du message</label>
        <textarea id={ids.body} ref={bodyRef} className="comm-body" value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
        <span className="small muted">« ## » devant une ligne en fait un intertitre, « - » une puce, « {'{{nom}}'} » une valeur du projet.</span>
      </div>
      <div className="comm-row">
        <label htmlFor={ids.variable} className="small">Insérer une valeur</label>
        <select
          id={ids.variable}
          value=""
          onChange={(e) => {
            if (e.target.value) insertVariable(e.target.value);
          }}
        >
          <option value="">Choisir…</option>
          {COMMUNICATION_VARIABLES.map((v) => (
            <option key={v.name} value={v.name} title={v.description}>
              {v.label}
            </option>
          ))}
        </select>
        <Button data-shortcut="save" variant="primary" size="sm" disabled={!projectWritable(ctx.project, 'pilotage') || !dirty || !draft.title.trim()} onClick={() => void save()}>
          Enregistrer
        </Button>
        <Button size="sm" disabled={!projectWritable(ctx.project, 'pilotage', 'delete')} title={teamRightNote(ctx.project, 'pilotage', 'delete') ?? undefined} onClick={() => void archive()}>
          {record.archived ? 'Restaurer' : 'Archiver'}
        </Button>
        <Button size="sm" variant="ghost" disabled={!draft.title.trim()} title="Crée un modèle de message dans le Studio, avec ce texte" onClick={() => void share()}>
          Proposer dans tous les projets
        </Button>
      </div>

      <h2>Aperçu et copie</h2>
      {wantsAssignee && (
        <div className="comm-field">
          <label htmlFor={ids.assignee}>Responsable à relancer</label>
          <select id={ids.assignee} value={assignee ?? ''} onChange={(e) => setAssignee(e.target.value || null)}>
            <option value="">— choisir —</option>
            {assignees.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
          {assignees.length === 0 && <span className="small muted">Aucun responsable n’a d’élément en retard.</span>}
        </div>
      )}
      {needs.minutes && (
        <div className="comm-field">
          <label htmlFor={ids.meeting}>Réunion du compte rendu</label>
          <select id={ids.meeting} value={meetingId ?? ''} onChange={(e) => setMeetingChoice(e.target.value || null)} disabled={published.length === 0}>
            {published.length === 0 && <option value="">{publishedUnread ? 'Comptes rendus non lus' : 'Aucun compte rendu publié'}</option>}
            {published.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
                {m.date ? ` (${formatDateFr(m.date)})` : ''} — version {m.version}
              </option>
            ))}
          </select>
          <span className="small muted">La dernière version publiée est reprise telle quelle, section par section.</span>
        </div>
      )}
      <fieldset className="comm-formats">
        <legend>Format de copie</legend>
        {COMMUNICATION_FORMATS.map((f) => (
          <label key={f}>
            <input type="radio" name={`comm-format-${record.id}`} checked={format === f} onChange={() => setFormat(f)} /> {COMMUNICATION_FORMAT_LABELS[f]}
          </label>
        ))}
      </fieldset>
      {(rendered.missing.length > 0 || rendered.unknown.length > 0) && (
        <p className="comm-missing" role="note" data-comm="a-completer">
          À compléter dans le texte copié :{' '}
          {[...rendered.missing.map(variableLabel), ...rendered.unknown.map((u) => `« ${u} » (valeur inconnue)`)].join(', ')}.
        </p>
      )}
      {minutesLoading && <Spinner />}
      <div className="comm-preview" role="group" data-comm="apercu" aria-label="Aperçu de la communication à copier">
        {rendered.html !== null ? (
          // HTML produit par le noyau : tout texte du projet y est échappé, aucune balise active.
          <div dangerouslySetInnerHTML={{ __html: rendered.html }} />
        ) : (
          <>
            {format === 'mail' && rendered.subject && <p className="comm-subject">Objet : {rendered.subject}</p>}
            <pre>{format === 'teams' ? rendered.text : rendered.body}</pre>
          </>
        )}
      </div>
      <div className="comm-row">
        <Button variant="primary" onClick={() => void copy()} disabled={!rendered.text.trim()}>
          Copier
        </Button>
        <SendByMail projectId={projectId} mail={renderCommunication(draft, context, 'mail')} missing={rendered.missing} unknown={rendered.unknown} meetingId={meetingId} published={published} />
        {dirty && <span className="small muted">Le texte copié est celui affiché, enregistré ou non.</span>}
      </div>
    </>
  );
}
