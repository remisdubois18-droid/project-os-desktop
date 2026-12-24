/**
 * Encart « Visas » de la fiche d'un document (BAO-21, étape 3 ; UC-27, UC-36) : présentation seule, rendu statique essayé. L'état
 * est **écrit** (« 2 visas sur 3, 1 réserve »), jamais seulement une couleur. Les gestes proposés sont ceux que les gardes du noyau
 * permettent à la personne de l'écran. Aucun bouton ne valide le document.
 * Tranche j2b (D-291, Q23) : « 3 sections à rédiger dans la version 2 — le visa reste possible », près de la version à viser et
 * sur chaque circuit, quand le nombre est lu (jamais supposé nul).
 */
import type { DocReviewCircuit, DocReviewList, DocReviewReviewer } from '../../../core/contracts/api/docReviews';
import type { ProjectRoleView } from '../../../core/contracts/entities';
import { sectionsToWriteText } from '../../../core/documents/sources';
import { VISA_CAUSE_MAX, VISA_LIMIT_MESSAGE, VISA_TEAM_LIMIT_MESSAGE, VISA_REASON_MAX, VISA_SOURCE_MAX, VISA_VERDICTS, versionNotice, visaReasonRequired } from '../../../core/doc-reviews';
import type { ApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import {
  VISAS_CLOSE,
  VISAS_END_TEXT,
  VISAS_HISTORY_NOTE,
  VISAS_NONE,
  VISAS_NOT_DECIDING,
  VISAS_NO_VERSIONS,
  VISAS_OPEN,
  VISAS_RENEW,
  VISAS_REVIEWERS_FIXED,
  VISAS_TEAM_HINT,
  VISAS_TITLE,
  VISAS_UNREAD,
  VISAS_WITHDRAW,
  VISA_LABELS,
  addNamedReviewer,
  changedText,
  circuitStateText,
  dueOnText,
  emptyOpenDraft,
  emptyVisaDraft,
  isChangeAction,
  isOwnAction,
  localToday,
  movedUp,
  openCircuit,
  reviewerActions,
  reviewerRoleText,
  receivedOnHint,
  renewLabel,
  reviewerText,
  visaFormTitle,
  type FieldIssue,
  type OpenDraft,
  type VersionChoice,
  type VisaDraft,
  type VisaEnd,
  type VisaMode,
} from './visa-model';

export interface VisaPanelViewProps {
  list: DocReviewList;
  /** Versions du document. */
  versions: readonly VersionChoice[];
  currentVersion: number | null;
  /** Sections « à rédiger » par numéro de version (j2b) ; absent ou version absente : rien n'est dit. */
  sections?: ReadonlyMap<number, number> | null;
  /** Rôles du projet (s24a, nature de l'avis) ; absent ou `null` : non lus, rien n'est dit et l'encart est celui d'avant. */
  roles?: readonly ProjectRoleView[] | null;
  /** Jour d'aujourd'hui (j4b, « Date du visa reçu » proposée) ; absent : lu à l'horloge de l'écran. */
  today?: string;
  mode: VisaMode;
  busy: boolean;
  error: ApiError | null;
  fieldError: FieldIssue | null;
  /** Ce qui vient d'être fait (annoncé). */
  notice: string | null;
  onMode: (mode: VisaMode, fieldError?: FieldIssue | null) => void;
  onSubmit: () => void;
}

function ReviewerLine({ r, roles, shared, actions }: { r: DocReviewReviewer; shared: boolean; roles?: readonly ProjectRoleView[] | null | undefined; actions: React.ReactNode }) {
  const changed = changedText(r, formatDateTime);
  const role = reviewerRoleText(r, roles);
  return (
    <li className="doc-visas-reviewer" data-testid={`visa-reviewer-${r.id}`} data-visa-verdict={r.verdict ?? 'none'}>
      <span className={r.verdict === null ? 'muted' : undefined}>{reviewerText(r, formatDateTime, shared)}</span>
      {role && (
        <span className="small doc-visas-detail" data-testid="visa-reviewer-role">
          {role}
        </span>
      )}
      {r.reason && <span className="small doc-visas-detail">Motif : {r.reason}</span>}
      {changed && <span className="small doc-visas-detail">{changed}</span>}
      {actions}
    </li>
  );
}

/** « 3 sections à rédiger dans la version 2 — le visa reste possible » (j2b) ; rien si le nombre n'est pas lu ou est nul. */
function SectionsNote({ sections, version }: { sections: ReadonlyMap<number, number> | null | undefined; version: number | null }) {
  const text = version === null ? null : sectionsToWriteText(sections?.get(version), version);
  if (!text) return null;
  return (
    <p className="small muted" data-testid="visa-sections" data-sections-version={version ?? undefined}>
      {text} — le visa reste possible
    </p>
  );
}

function CircuitBlock({ c, shared, currentVersion, sections, roles, renderActions }: { c: DocReviewCircuit; shared: boolean; currentVersion: number | null; sections?: ReadonlyMap<number, number> | null | undefined; roles?: readonly ProjectRoleView[] | null | undefined; renderActions?: (r: DocReviewReviewer) => React.ReactNode }) {
  const notice = versionNotice(c.version, currentVersion);
  return (
    <div className="doc-visas-circuit" data-testid={`visa-circuit-${c.id}`} data-circuit-state={c.state}>
      <p>
        <strong data-testid={`visa-state-${c.id}`}>{circuitStateText(c)}</strong>
        <span className="small muted">
          {' '}
          · version {c.version}
          {c.inTurn ? ' · l’un après l’autre' : ''}
          {c.dueOn ? ` · visas souhaités pour le ${dueOnText(c.dueOn)}` : ''}
          {` · ouvert par ${c.openedByName ?? 'une personne'} le ${formatDateTime(c.openedAt)}`}
          {c.endedAt ? ` · ${c.state === 'closed' ? 'clos' : 'retiré'} par ${c.endedByName ?? 'une personne'} le ${formatDateTime(c.endedAt)}` : ''}
        </span>
      </p>
      {notice && (
        <div className="banner banner-info" role="status" data-testid="visa-version-notice">
          {notice}
        </div>
      )}
      <SectionsNote sections={sections} version={c.version} />
      <ul className="doc-visas-list">
        {c.reviewers.map((r) => (
          <ReviewerLine key={r.id} r={r} shared={shared} roles={roles} actions={renderActions ? renderActions(r) : null} />
        ))}
      </ul>
    </div>
  );
}

function VisaForm({ name, mode, receivedHint, busy, fieldError, onMode, onSubmit }: { name: string; mode: Extract<VisaMode, { kind: 'visa' }>; receivedHint?: string | null; busy: boolean; fieldError: FieldIssue | null; onMode: VisaPanelViewProps['onMode']; onSubmit: () => void }) {
  const d = mode.draft;
  const set = (patch: Partial<VisaDraft>) => onMode({ ...mode, draft: { ...d, ...patch } });
  const err = (path: string) => (fieldError?.path === path ? fieldError.message : undefined);
  const required = visaReasonRequired(d.verdict);
  const own = isOwnAction(mode.action);
  return (
    <form
      className="doc-visas-form"
      data-testid="visa-form"
      aria-label={visaFormTitle(mode.action, name)}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <h4>{visaFormTitle(mode.action, name)}</h4>
      {mode.action === 'inscribe' && <p className="small muted">Vous inscrivez un visa donné hors du logiciel par {name}. L’encart dira « inscrit par vous », jamais « posé par {name} ».</p>}
      <fieldset className="doc-visas-verdicts">
        <legend>Visa</legend>
        {VISA_VERDICTS.map((v) => (
          <label key={v}>
            <input type="radio" name="visa-verdict" value={v} checked={d.verdict === v} onChange={() => set({ verdict: v })} data-testid={`visa-verdict-${v}`} /> {VISA_LABELS[v]}
          </label>
        ))}
      </fieldset>
      <FormField label="Motif" htmlFor="visa-reason" required={required} hint={required ? `Obligatoire pour une réserve ou un refus (${VISA_REASON_MAX.toLocaleString('fr-FR')} caractères au plus).` : 'Facultatif.'} error={err('reason')}>
        <textarea id="visa-reason" rows={3} value={d.reason} onChange={(e) => set({ reason: e.target.value })} />
      </FormField>
      {isChangeAction(mode.action) && (
        <FormField label="Cause du changement" htmlFor="visa-cause" required hint={`Obligatoire : elle est gardée dans l’historique, avec l’ancien visa (${VISA_CAUSE_MAX.toLocaleString('fr-FR')} caractères au plus).`} error={err('cause')}>
          <textarea id="visa-cause" rows={2} value={d.cause} onChange={(e) => set({ cause: e.target.value })} />
        </FormField>
      )}
      {!own && (
        <>
          <FormField
            label="Date du visa reçu"
            htmlFor="visa-received-on"
            hint={
              mode.action === 'change' && receivedHint
                ? `Gardée telle quelle (${receivedHint}) ; changez-la seulement si le visa a été redonné un autre jour. Jamais dans le futur ni avant l’ouverture du circuit.`
                : 'Le jour où le visa a été donné (courriel, papier, réunion) ; aujourd’hui par défaut. Jamais dans le futur ni avant l’ouverture du circuit. La date d’inscription reste gardée à côté.'
            }
            error={err('receivedOn')}
          >
            <input id="visa-received-on" type="date" value={d.receivedOn ?? ''} onChange={(e) => set({ receivedOn: e.target.value })} data-testid="visa-received-on" />
          </FormField>
          <FormField
            label="Source du visa reçu"
            htmlFor="visa-source"
            required={mode.action === 'inscribe'}
            hint={mode.action === 'inscribe' ? `D’où vient ce visa : courriel du…, papier signé, réunion du… (${VISA_SOURCE_MAX} caractères au plus).` : 'Laissez vide pour garder la source déjà dite.'}
            error={err('source')}
          >
            <input id="visa-source" type="text" value={d.source} onChange={(e) => set({ source: e.target.value })} />
          </FormField>
        </>
      )}
      <div className="doc-visas-actions">
        <Button type="submit" variant="primary" disabled={busy} data-testid="visa-submit">
          {isChangeAction(mode.action) ? 'Enregistrer le changement' : own ? 'Donner ce visa' : 'Inscrire ce visa reçu'}
        </Button>
        <Button disabled={busy} onClick={() => onMode({ kind: 'idle' })} data-testid="visa-cancel">
          Annuler
        </Button>
      </div>
    </form>
  );
}

function OpenForm({ mode, versions, sections, members, busy, fieldError, onMode, onSubmit }: { mode: Extract<VisaMode, { kind: 'open' }>; versions: readonly VersionChoice[]; sections?: ReadonlyMap<number, number> | null | undefined; members: readonly string[] | undefined; busy: boolean; fieldError: FieldIssue | null; onMode: VisaPanelViewProps['onMode']; onSubmit: () => void }) {
  const d = mode.draft;
  const set = (draft: OpenDraft, issue: FieldIssue | null = null) => onMode({ kind: 'open', draft }, issue);
  const err = (path: string) => (fieldError?.path === path ? fieldError.message : undefined);
  const sorted = [...versions].sort((a, b) => b.version - a.version);
  return (
    <form
      className="doc-visas-form"
      data-testid="visa-open-form"
      aria-label={VISAS_OPEN}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <h4>{VISAS_OPEN}</h4>
      <FormField label="Version à viser" htmlFor="visa-open-version" required hint="Les visas portent sur cette version seulement : une version plus récente ne sera pas visée." error={err('versionId')}>
        <select id="visa-open-version" value={d.versionId} onChange={(e) => set({ ...d, versionId: e.target.value })}>
          {sorted.map((v) => (
            <option key={v.id} value={v.id}>
              Version {v.version}
            </option>
          ))}
        </select>
      </FormField>
      <SectionsNote sections={sections} version={versions.find((v) => v.id === d.versionId)?.version ?? null} />
      <FormField
        label="Relecteur"
        htmlFor="visa-open-extra"
        hint={members ? VISAS_TEAM_HINT : 'Sur ce poste, chaque visa reçu est inscrit par vous avec sa source.'}
        error={err('extra')}
      >
        <input id="visa-open-extra" type="text" list={members ? 'visa-open-members' : undefined} value={d.extra} onChange={(e) => set({ ...d, extra: e.target.value })} />
      </FormField>
      {members && (
        <datalist id="visa-open-members">
          {members.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      )}
      <Button
        disabled={busy}
        data-testid="visa-open-add"
        onClick={() => {
          const added = addNamedReviewer(d);
          set(added.draft, added.issue);
        }}
      >
        Ajouter ce relecteur
      </Button>
      {d.reviewers.length > 0 && (
        <ul className="doc-visas-list" data-testid="visa-open-named">
          {d.reviewers.map((r, i) => (
            <li key={r.name}>
              {d.inTurn && d.reviewers.length > 1 ? `${i + 1}. ` : ''}
              {r.name}{' '}
              {d.inTurn && i > 0 && (
                <Button size="sm" disabled={busy} aria-label={`Consulter ${r.name} plus tôt`} onClick={() => set(movedUp(d, i))}>
                  Monter
                </Button>
              )}
              <Button size="sm" disabled={busy} aria-label={`Retirer ${r.name} des relecteurs`} onClick={() => set({ ...d, reviewers: d.reviewers.filter((x) => x !== r) })}>
                Retirer
              </Button>
            </li>
          ))}
        </ul>
      )}
      {d.reviewers.length > 1 && (
        <label className="doc-visas-turn">
          <input type="checkbox" checked={d.inTurn} onChange={(e) => set({ ...d, inTurn: e.target.checked })} data-testid="visa-open-turn" /> L’un après l’autre, dans cet ordre
        </label>
      )}
      {err('reviewers') && (
        <div className="field-error" role="alert">
          {err('reviewers')}
        </div>
      )}
      <FormField label="Date souhaitée pour les visas" htmlFor="visa-open-due" hint="Facultative. Elle informe seulement : rien n’est bloqué ni relancé d’office." error={err('dueOn')}>
        <input id="visa-open-due" type="date" value={d.dueOn} onChange={(e) => set({ ...d, dueOn: e.target.value })} />
      </FormField>
      <p className="small muted">{VISAS_REVIEWERS_FIXED}</p>
      <div className="doc-visas-actions">
        <Button type="submit" variant="primary" disabled={busy} data-testid="visa-open-submit">
          Ouvrir le circuit
        </Button>
        <Button disabled={busy} onClick={() => onMode({ kind: 'idle' })} data-testid="visa-cancel">
          Annuler
        </Button>
      </div>
    </form>
  );
}

/** Lecture des visas en échec : dite, jamais prise pour « aucun circuit ». */
export function VisasUnread() {
  return (
    <section className="doc-visas" aria-label={VISAS_TITLE} data-testid="visa-panel">
      <h3>{VISAS_TITLE}</h3>
      <p className="muted small" data-testid="visa-unread">
        {VISAS_UNREAD}
      </p>
    </section>
  );
}

const END_LABEL: Readonly<Record<VisaEnd, string>> = { close: VISAS_CLOSE, withdraw: VISAS_WITHDRAW, renew: VISAS_RENEW };

export function VisaPanelView(p: VisaPanelViewProps) {
  const { list, mode } = p;
  const current = openCircuit(list);
  const past = list.circuits.filter((c) => c !== current);
  const editing = mode.kind === 'visa' ? (current?.reviewers.find((r) => r.id === mode.reviewerId) ?? null) : null;
  const idle = mode.kind === 'idle' && list.readOnly === undefined;
  /** D-594 : dernier circuit posé sur une autre version que la version courante. */
  const last = current ?? list.circuits[0];
  const renewable = last && p.currentVersion !== null && last.version < p.currentVersion ? last : null;
  return (
    <section className="doc-visas" aria-label={VISAS_TITLE} data-testid="visa-panel">
      <h3>{VISAS_TITLE}</h3>
      {p.notice && (
        <div className="banner banner-info" role="status" data-testid="visa-notice">
          {p.notice}
        </div>
      )}
      {list.readOnly !== undefined && (
        <p className="muted small" data-testid="visa-read-only">
          {list.readOnly}
        </p>
      )}
      {list.circuits.length === 0 && <p className="muted small">{VISAS_NONE}</p>}
      {current && (
        <CircuitBlock
          c={current}
          shared={list.members !== undefined}
          currentVersion={p.currentVersion}
          sections={p.sections}
          roles={p.roles}
          renderActions={(r) =>
            idle
              ? reviewerActions(r).map((a) => (
                  <Button key={a.action} size="sm" disabled={p.busy} data-testid={`visa-${a.action}-${r.id}`} onClick={() => p.onMode({ kind: 'visa', action: a.action, reviewerId: r.id, draft: isChangeAction(a.action) ? emptyVisaDraft(r, p.today ?? localToday()) : emptyVisaDraft(undefined, p.today ?? localToday()) })}>
                    {a.label}
                  </Button>
                ))
              : null
          }
        />
      )}
      {mode.kind === 'visa' && editing && <VisaForm name={editing.name} mode={mode} receivedHint={receivedOnHint(editing)} busy={p.busy} fieldError={p.fieldError} onMode={p.onMode} onSubmit={p.onSubmit} />}
      {mode.kind === 'open' && <OpenForm mode={mode} versions={p.versions} sections={p.sections} members={list.members} busy={p.busy} fieldError={p.fieldError} onMode={p.onMode} onSubmit={p.onSubmit} />}
      {mode.kind === 'end' && (
        <div className="doc-visas-form" role="group" aria-label={END_LABEL[mode.end]} data-testid="visa-end-confirm">
          <p>{VISAS_END_TEXT[mode.end]}</p>
          <div className="doc-visas-actions">
            <Button variant="primary" disabled={p.busy} data-testid="visa-end-submit" onClick={p.onSubmit}>
              {END_LABEL[mode.end]}
            </Button>
            <Button disabled={p.busy} onClick={() => p.onMode({ kind: 'idle' })} data-testid="visa-cancel">
              Annuler
            </Button>
          </div>
        </div>
      )}
      <ErrorBanner error={p.error} />
      {idle && renewable && (
        <Button size="sm" disabled={p.busy} data-testid="visa-renew" onClick={() => p.onMode({ kind: 'end', end: 'renew', circuitId: renewable.id })}>
          {renewLabel(p.currentVersion!)}
        </Button>
      )}
      {idle && current && (
        <div className="doc-visas-actions">
          <Button size="sm" disabled={p.busy} data-testid="visa-close" onClick={() => p.onMode({ kind: 'end', end: 'close', circuitId: current.id })}>
            {VISAS_CLOSE}
          </Button>
          <Button size="sm" disabled={p.busy} data-testid="visa-withdraw" onClick={() => p.onMode({ kind: 'end', end: 'withdraw', circuitId: current.id })}>
            {VISAS_WITHDRAW}
          </Button>
        </div>
      )}
      {idle && !current && p.versions.length > 0 && (
        <Button size="sm" disabled={p.busy} data-testid="visa-open" onClick={() => p.onMode({ kind: 'open', draft: emptyOpenDraft(p.versions, p.currentVersion) })}>
          {VISAS_OPEN}
        </Button>
      )}
      {!current && p.versions.length === 0 && <p className="muted small">{VISAS_NO_VERSIONS}</p>}
      {past.length > 0 && (
        <details className="doc-visas-past" data-testid="visa-past">
          <summary>Circuits précédents ({past.length})</summary>
          {past.map((c) => (
            <CircuitBlock key={c.id} c={c} shared={list.members !== undefined} currentVersion={null} sections={p.sections} roles={p.roles} />
          ))}
        </details>
      )}
      <p className="muted small">{VISAS_NOT_DECIDING}</p>
      {list.circuits.length > 0 && <p className="muted small">{VISAS_HISTORY_NOTE}</p>}
      <p className="muted small">{list.members ? VISA_TEAM_LIMIT_MESSAGE : VISA_LIMIT_MESSAGE}</p>
    </section>
  );
}
