/**
 * Encart « Visas » de la fiche d'un document (BAO-21, étape 3 ; UC-27, UC-36) : présentation seule, rendu statique essayé. L'état
 * est **écrit** (« 2 visas sur 3, 1 réserve »), jamais seulement une couleur. Les gestes proposés sont ceux que les gardes du noyau
 * permettent à la personne de l'écran ; rien n'est dit des droits d'une autre personne. Aucun bouton ne valide le document.
 * Tranche j2b (D-291, Q23) : « 3 sections à rédiger dans la version 2 — le visa reste possible », près de la version à viser et
 * sur chaque circuit, quand le nombre est lu (jamais supposé nul).
 */
import type { DocReviewCircuit, DocReviewList, DocReviewReviewer } from '../../../core/contracts/api/docReviews';
import type { ProjectRoleView } from '../../../core/contracts/entities';
import { sectionsToWriteText } from '../../../core/documents/sources';
import { SOLO_LIMIT_MESSAGE, VISA_CAUSE_MAX, VISA_REASON_MAX, VISA_SOURCE_MAX, VISA_VERDICTS, versionNotice, visaReasonRequired } from '../../../core/doc-reviews';
import type { ApiError } from '../../api/client';
import type { PersonChoice } from '../../components/people-context';
import { Button, ErrorBanner, FormField, formatDateTime } from '../../components/ui';
import {
  VISAS_CLOSE,
  VISAS_END_TEXT,
  VISAS_HISTORY_NOTE,
  VISAS_NONE,
  VISAS_NOT_DECIDING,
  VISAS_NO_VERSIONS,
  VISAS_NO_WRITE,
  VISAS_OPEN,
  VISAS_REVIEWERS_FIXED,
  VISAS_TITLE,
  VISAS_UNREAD,
  VISAS_WITHDRAW,
  VISA_LABELS,
  accountChoices,
  addNamedReviewer,
  changedText,
  circuitStateText,
  dueOnText,
  emptyOpenDraft,
  emptyVisaDraft,
  localToday,
  openCircuit,
  reviewerActions,
  reviewerRoleText,
  receivedOnHint,
  reviewerText,
  toggleAccountReviewer,
  visaFormTitle,
  type FieldIssue,
  type OpenDraft,
  type VersionChoice,
  type VisaDraft,
  type VisaMode,
} from './visa-model';

export interface VisaPanelViewProps {
  /** `null` : visas non lus par le compte (l'encart s'abstient, sans appel refusé). */
  list: DocReviewList | null;
  /** Versions du document ; `null` : non lues. */
  versions: readonly VersionChoice[] | null;
  currentVersion: number | null;
  /** Sections « à rédiger » par numéro de version (j2b) ; absent ou version absente : rien n'est dit. */
  sections?: ReadonlyMap<number, number> | null;
  /** Rôles du projet (s24a, nature de l'avis) ; absent ou `null` : non lus, rien n'est dit et l'encart est celui d'avant. */
  roles?: readonly ProjectRoleView[] | null;
  /** Le compte a l'écriture des documents (les gardes du noyau décident ensuite de chaque geste). */
  canWrite: boolean;
  /** Jour d'aujourd'hui (j4b, « Date du visa reçu » proposée) ; absent : lu à l'horloge de l'écran. */
  today?: string;
  people: readonly PersonChoice[] | null;
  mode: VisaMode;
  busy: boolean;
  error: ApiError | null;
  fieldError: FieldIssue | null;
  /** Ce qui vient d'être fait (annoncé). */
  notice: string | null;
  onMode: (mode: VisaMode, fieldError?: FieldIssue | null) => void;
  onSubmit: () => void;
}

function ReviewerLine({ r, team, roles, actions }: { r: DocReviewReviewer; team: boolean; roles?: readonly ProjectRoleView[] | null | undefined; actions: React.ReactNode }) {
  const changed = changedText(r, formatDateTime);
  const role = reviewerRoleText(r, roles);
  return (
    <li className="doc-visas-reviewer" data-testid={`visa-reviewer-${r.id}`} data-visa-verdict={r.verdict ?? 'none'}>
      <span className={r.verdict === null ? 'muted' : undefined}>{reviewerText(r, team, formatDateTime)}</span>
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

function CircuitBlock({ c, team, currentVersion, sections, roles, renderActions }: { c: DocReviewCircuit; team: boolean; currentVersion: number | null; sections?: ReadonlyMap<number, number> | null | undefined; roles?: readonly ProjectRoleView[] | null | undefined; renderActions?: (r: DocReviewReviewer) => React.ReactNode }) {
  const notice = versionNotice(c.version, currentVersion);
  return (
    <div className="doc-visas-circuit" data-testid={`visa-circuit-${c.id}`} data-circuit-state={c.state}>
      <p>
        <strong data-testid={`visa-state-${c.id}`}>{circuitStateText(c)}</strong>
        <span className="small muted">
          {' '}
          · version {c.version}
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
          <ReviewerLine key={r.id} r={r} team={team} roles={roles} actions={renderActions ? renderActions(r) : null} />
        ))}
      </ul>
    </div>
  );
}

function VisaForm({ name, mode, inscribed, receivedHint, busy, fieldError, onMode, onSubmit }: { name: string; mode: Extract<VisaMode, { kind: 'visa' }>; inscribed: boolean; receivedHint?: string | null; busy: boolean; fieldError: FieldIssue | null; onMode: VisaPanelViewProps['onMode']; onSubmit: () => void }) {
  const d = mode.draft;
  const set = (patch: Partial<VisaDraft>) => onMode({ ...mode, draft: { ...d, ...patch } });
  const err = (path: string) => (fieldError?.path === path ? fieldError.message : undefined);
  const required = visaReasonRequired(d.verdict);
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
      {mode.action === 'inscribe' && <p className="small muted">Vous inscrivez le visa que {name} vous a donné hors du logiciel. L’encart dira « inscrit par vous », jamais « posé par {name} ».</p>}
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
      {mode.action === 'change' && (
        <FormField label="Cause du changement" htmlFor="visa-cause" required hint={`Obligatoire : elle est gardée dans l’historique, avec l’ancien visa (${VISA_CAUSE_MAX.toLocaleString('fr-FR')} caractères au plus).`} error={err('cause')}>
          <textarea id="visa-cause" rows={2} value={d.cause} onChange={(e) => set({ cause: e.target.value })} />
        </FormField>
      )}
      {(mode.action === 'inscribe' || (mode.action === 'change' && inscribed)) && (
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
      )}
      {(mode.action === 'inscribe' || (mode.action === 'change' && inscribed)) && (
        <FormField
          label="Source du visa reçu"
          htmlFor="visa-source"
          required={mode.action === 'inscribe'}
          hint={mode.action === 'inscribe' ? `D’où vient ce visa : courriel du…, papier signé, réunion du… (${VISA_SOURCE_MAX} caractères au plus).` : 'Laissez vide pour garder la source déjà dite.'}
          error={err('source')}
        >
          <input id="visa-source" type="text" value={d.source} onChange={(e) => set({ source: e.target.value })} />
        </FormField>
      )}
      <div className="doc-visas-actions">
        <Button type="submit" variant="primary" disabled={busy} data-testid="visa-submit">
          {mode.action === 'change' ? 'Enregistrer le changement' : mode.action === 'inscribe' ? 'Inscrire ce visa reçu' : 'Poser mon visa'}
        </Button>
        <Button disabled={busy} onClick={() => onMode({ kind: 'idle' })} data-testid="visa-cancel">
          Annuler
        </Button>
      </div>
    </form>
  );
}

function OpenForm({ mode, versions, sections, people, team, busy, fieldError, onMode, onSubmit }: { mode: Extract<VisaMode, { kind: 'open' }>; versions: readonly VersionChoice[]; sections?: ReadonlyMap<number, number> | null | undefined; people: readonly PersonChoice[] | null; team: boolean; busy: boolean; fieldError: FieldIssue | null; onMode: VisaPanelViewProps['onMode']; onSubmit: () => void }) {
  const d = mode.draft;
  const set = (draft: OpenDraft, issue: FieldIssue | null = null) => onMode({ kind: 'open', draft }, issue);
  const err = (path: string) => (fieldError?.path === path ? fieldError.message : undefined);
  const accounts = team ? accountChoices(people) : [];
  const named = d.reviewers.filter((r) => r.accountId === null);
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
      {accounts.length > 0 && (
        <fieldset className="doc-visas-verdicts" data-testid="visa-open-accounts">
          <legend>Relecteurs de l’équipe (chacun posera son visa lui-même)</legend>
          {accounts.map((a) => (
            <label key={a.accountId}>
              <input type="checkbox" checked={d.reviewers.some((r) => r.accountId === a.accountId)} onChange={() => set(toggleAccountReviewer(d, a))} data-testid={`visa-open-account-${a.name}`} /> {a.name}
            </label>
          ))}
        </fieldset>
      )}
      <FormField
        label={team ? 'Relecteur sans compte (prestataire, personne extérieure)' : 'Relecteur'}
        htmlFor="visa-open-extra"
        hint={team ? 'Son visa, reçu par courriel ou sur papier, sera inscrit par vous avec sa source.' : 'Sur ce poste, chaque visa reçu est inscrit par vous avec sa source.'}
        error={err('extra')}
      >
        <input id="visa-open-extra" type="text" value={d.extra} onChange={(e) => set({ ...d, extra: e.target.value })} />
      </FormField>
      <Button
        disabled={busy}
        data-testid="visa-open-add"
        onClick={() => {
          const added = addNamedReviewer(d, team ? people : null);
          set(added.draft, added.issue);
        }}
      >
        Ajouter ce relecteur
      </Button>
      {named.length > 0 && (
        <ul className="doc-visas-list" data-testid="visa-open-named">
          {named.map((r) => (
            <li key={r.name}>
              {r.name}{' '}
              <Button size="sm" disabled={busy} aria-label={`Retirer ${r.name} des relecteurs`} onClick={() => set({ ...d, reviewers: d.reviewers.filter((x) => x !== r) })}>
                Retirer
              </Button>
            </li>
          ))}
        </ul>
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

export function VisaPanelView(p: VisaPanelViewProps) {
  const { list, mode } = p;
  if (list === null) {
    return (
      <section className="doc-visas" aria-label={VISAS_TITLE} data-testid="visa-panel">
        <h3>{VISAS_TITLE}</h3>
        <p className="muted small" data-testid="visa-unread">
          {VISAS_UNREAD}
        </p>
      </section>
    );
  }
  const current = openCircuit(list);
  const past = list.circuits.filter((c) => c !== current);
  const editing = mode.kind === 'visa' ? (current?.reviewers.find((r) => r.id === mode.reviewerId) ?? null) : null;
  const idle = mode.kind === 'idle';
  return (
    <section className="doc-visas" aria-label={VISAS_TITLE} data-testid="visa-panel">
      <h3>{VISAS_TITLE}</h3>
      {p.notice && (
        <div className="banner banner-info" role="status" data-testid="visa-notice">
          {p.notice}
        </div>
      )}
      {list.circuits.length === 0 && <p className="muted small">{VISAS_NONE}</p>}
      {current && (
        <CircuitBlock
          c={current}
          team={list.team}
          currentVersion={p.currentVersion}
          sections={p.sections}
          roles={p.roles}
          renderActions={(r) =>
            p.canWrite && idle
              ? reviewerActions(r).map((a) => (
                  <Button key={a.action} size="sm" disabled={p.busy} data-testid={`visa-${a.action}-${r.id}`} onClick={() => p.onMode({ kind: 'visa', action: a.action, reviewerId: r.id, draft: a.action === 'change' ? emptyVisaDraft(r, p.today ?? localToday()) : emptyVisaDraft(undefined, a.action === 'inscribe' ? (p.today ?? localToday()) : '') })}>
                    {a.label}
                  </Button>
                ))
              : null
          }
        />
      )}
      {mode.kind === 'visa' && editing && <VisaForm name={editing.name} mode={mode} inscribed={editing.inscribed} receivedHint={receivedOnHint(editing)} busy={p.busy} fieldError={p.fieldError} onMode={p.onMode} onSubmit={p.onSubmit} />}
      {mode.kind === 'open' && p.versions && <OpenForm mode={mode} versions={p.versions} sections={p.sections} people={p.people} team={list.team} busy={p.busy} fieldError={p.fieldError} onMode={p.onMode} onSubmit={p.onSubmit} />}
      {mode.kind === 'end' && (
        <div className="doc-visas-form" role="group" aria-label={mode.end === 'close' ? VISAS_CLOSE : VISAS_WITHDRAW} data-testid="visa-end-confirm">
          <p>{VISAS_END_TEXT[mode.end]}</p>
          <div className="doc-visas-actions">
            <Button variant="primary" disabled={p.busy} data-testid="visa-end-submit" onClick={p.onSubmit}>
              {mode.end === 'close' ? VISAS_CLOSE : VISAS_WITHDRAW}
            </Button>
            <Button disabled={p.busy} onClick={() => p.onMode({ kind: 'idle' })} data-testid="visa-cancel">
              Annuler
            </Button>
          </div>
        </div>
      )}
      <ErrorBanner error={p.error} />
      {p.canWrite && idle && current && (
        <div className="doc-visas-actions">
          <Button size="sm" disabled={p.busy} data-testid="visa-close" onClick={() => p.onMode({ kind: 'end', end: 'close', circuitId: current.id })}>
            {VISAS_CLOSE}
          </Button>
          <Button size="sm" disabled={p.busy} data-testid="visa-withdraw" onClick={() => p.onMode({ kind: 'end', end: 'withdraw', circuitId: current.id })}>
            {VISAS_WITHDRAW}
          </Button>
        </div>
      )}
      {p.canWrite && idle && !current && p.versions && p.versions.length > 0 && (
        <Button size="sm" disabled={p.busy} data-testid="visa-open" onClick={() => p.onMode({ kind: 'open', draft: emptyOpenDraft(p.versions!, p.currentVersion) })}>
          {VISAS_OPEN}
        </Button>
      )}
      {p.canWrite && !current && (!p.versions || p.versions.length === 0) && <p className="muted small">{VISAS_NO_VERSIONS}</p>}
      {!p.canWrite && <p className="muted small">{VISAS_NO_WRITE}</p>}
      {past.length > 0 && (
        <details className="doc-visas-past" data-testid="visa-past">
          <summary>Circuits précédents ({past.length})</summary>
          {past.map((c) => (
            <CircuitBlock key={c.id} c={c} team={list.team} currentVersion={null} sections={p.sections} roles={p.roles} />
          ))}
        </details>
      )}
      <p className="muted small">{VISAS_NOT_DECIDING}</p>
      {list.circuits.length > 0 && <p className="muted small">{VISAS_HISTORY_NOTE}</p>}
      {!list.team && <p className="muted small">{SOLO_LIMIT_MESSAGE}</p>}
    </section>
  );
}
