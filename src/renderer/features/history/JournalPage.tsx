/**
 * Écran « Journal » (UC-37) : tous les événements de l'espace, filtres, pagination, détail avant/après,
 * export CSV. Lecture seule : l'historique n'est modifiable par personne depuis l'application.
 */
import { MoreHelp } from '../../components/MoreHelp';
import { Fragment, useContext, useId, useMemo, useState } from 'react';
import type { AuditEvent } from '../../../core/contracts/api/backup';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { ENCRYPTED_EXPORT_ANCHOR, NavigationContext } from '../../shell/navigation';
import { journalActionText } from '../projects/action-labels';
import './history.css';
import { plural } from '../../components/text';
import { changeLabel, changeValue, type JournalMethod } from './journal-labels';
import { WORKSPACE_PASSWORD_MIN, newPasswordBlocker, secretPasswordProblem } from '../../../core/domain/workspace-password';

const PAGE_SIZE = 25;

/** Libellé d'un choix du filtre « Type d'élément » : un genre rendu sous son identifiant brut prend son libellé en français. */
export function elementTypeLabel(t: { value: string; label: string }): string {
  return t.label === t.value ? (KIND_LABELS[t.value] ?? t.label) : t.label;
}

export const KIND_LABELS: Record<string, string> = {
  workspace: 'Espace de travail',
  method: 'Méthode',
  // Colonnes du tableau (D1B) et étiquettes (D2a) : sans ces entrées le mot brut s'écrirait devant chaque événement.
  board: 'Tableau',
  label: 'Étiquette',
  comment: 'Commentaire',
  flow: 'Automatisme',
  card_file: 'Pièce jointe',
  project_file: 'Fichier du projet',
  project_file_out: 'Fichier du projet déposé',
  project_relay_out: 'Don ou prêt de projet',
  project_signer_out: 'Personne reconnue',
  team: 'Équipe',
  project_relay: 'Reprise de projet',
  profile: 'Nom de session',
  project: 'Projet',
  item: 'Élément',
  link: 'Lien',
  proposal: 'Proposition',
  meeting: 'Réunion',
  communication: 'Communication',
  // BAO-7 (D8) : points d'avancement.
  report: 'Point d’avancement',
  mailsend_phrase: 'Phrase d’envoi du compte rendu',
  document: 'Document',
  document_folder: 'Dossier de documents',
  document_proof: 'Preuve d’un jalon',
  document_review: 'Visa d’un document',
  document_template: 'Modèle de document',
  // BAO-17 (DEM-BAO17-5) : priorités du portefeuille.
  portfolio_criterion: 'Critère de priorité',
  portfolio_request: 'Demande',
  portfolio_program: 'Programme',
  portfolio_arbitration: 'Arbitrage de portefeuille',
  portfolio_selection: 'Essai de choix des projets',
  portfolio_report: 'Rapport sur les projets',
  portfolio_goal: 'Objectif',
  portfolio_priority: 'Note de priorité',
  import: 'Import',
  extension: 'Extension',
  connector: 'Connecteur',
  connector_sync: 'Synchronisation de connecteur',
  // Comptes et droits (demande K-1), fournisseurs et assistants (demande M-1), point de synchronisation (K-8),
  // enregistrements (M-5).
  access_account: 'Compte',
  access_role: 'Rôle',
  access_assignment: 'Attribution',
  access_denial: 'Refus d’accès',
  access_invitation: 'Invitation',
  access_recovery: 'Clé de récupération',
  provider: 'Fournisseur',
  provider_run: 'Envoi à un assistant',
  sync_point: 'Point de synchronisation',
  recording: 'Enregistrement',
  recording_consent: 'Accord d’enregistrement',
  recording_transcript: 'Transcription',
  recording_retention: 'Conservation des enregistrements',
  recording_capture: 'Capture du micro',
  // Partage des transcriptions entre postes (demande M-17).
  recording_share: 'Partage de transcription',
  recording_share_grant: 'Demande de partage',
  recording_share_authorization: 'Autorisation de partage',
  recording_share_gap: 'Écart avec le point',
  // Packs d'éléments (mission 2 du chantier G, demande 4).
  element_pack: 'Ensemble d’éléments réutilisables',
  // Modèles de disposition partagés avec l'équipe (chantier U, lot U3 ; MC73-UA-10).
  ui_template: 'Modèle d’équipe',
  // Listes à cocher des fiches et comptes de messagerie (V2-6, D-7 d'AUD-8).
  checklist: 'Liste à cocher',
  mail_account: 'Compte de messagerie',
  connector_channel: 'Canal de discussion',
  m365_account: 'Compte Microsoft 365',
  m365_send: 'Envoi par Microsoft 365',
  m365_file: 'Dépôt sur Microsoft 365',
  google_account: 'Compte Google',
  storage_account: 'Dossier Nextcloud ou WebDAV',
  storage_file: 'Dépôt d’un document hors du poste',
  // Jours de travail (calendrier de l'équipe et des personnes) : même libellés que le serveur (`journal-kinds.ts`).
  workcal_team: 'Jours de travail de l’équipe',
  workcal_person: 'Jours de travail d’une personne',
  // SONDAGES (D9), BAO-22 (D4), BAO-4 (D7), BAO-5 (genres propres au poste).
  survey: 'Sondage',
  analysis: 'Analyse',
  timesheet: 'Temps passés',
  timesheet_remaining: 'Reste à faire réestimé',
  resource_capacity: 'Capacité d’une personne',
  resource_rate: 'Taux d’une personne',
  resource_assignment: 'Affectation des personnes',
};

/** Date locale AAAA-MM-JJ → borne ISO (début du jour local ; `end` = début du jour suivant). */
function dayBound(day: string, end: boolean): string | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return undefined;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + (end ? 1 : 0)).toISOString();
}

interface Filters {
  project: string; // '' = tous, '__workspace' = hors projet
  elementType: string;
  actor: string;
  from: string;
  to: string;
  text: string;
}
const EMPTY: Filters = { project: '', elementType: '', actor: '', from: '', to: '', text: '' };

function toParams(f: Filters) {
  return {
    ...(f.project === '__workspace' ? { projectId: null } : f.project ? { projectId: f.project } : {}),
    ...(f.elementType ? { elementTypes: [f.elementType] } : {}),
    ...(f.actor ? { actorIds: [f.actor] } : {}),
    ...(f.from && dayBound(f.from, false) ? { from: dayBound(f.from, false)! } : {}),
    ...(f.to && dayBound(f.to, true) ? { to: dayBound(f.to, true)! } : {}),
    ...(f.text.trim() ? { text: f.text.trim() } : {}),
  };
}

export function JournalPage() {
  const ids = { project: useId(), type: useId(), actor: useId(), from: useId(), to: useId(), text: useId() };
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [offset, setOffset] = useState(0);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [error, setError] = useState<ApiError | null>(null);
  // SEC-01 : l'export CSV est toujours chiffré ; le mot de passe (8+ caractères, confirmé) est demandé avant l'écriture.
  const [exportForm, setExportForm] = useState(false);
  const [exportPw, setExportPw] = useState('');
  const [exportPw2, setExportPw2] = useState('');
  const toast = useToast();
  const nav = useContext(NavigationContext);
  const params = useMemo(() => toParams(filters), [filters]);
  const facets = useQuery(() => call('backup.auditFacets'), []);
  // D-397 : empreinte notée plus tôt, comparée au maillon de sa ligne.
  const [compareSeq, setCompareSeq] = useState('');
  const [compareHead, setCompareHead] = useState('');
  const [compareAt, setCompareAt] = useState<{ seq: number; head: string } | null>(null);
  const integrity = useQuery(() => call('backup.auditIntegrity', compareAt ? { compareAt } : {}), [compareAt]);
  const page = useQuery(() => call('backup.auditQuery', { ...params, limit: PAGE_SIZE, offset }), [params, offset]);
  // Méthode de chaque projet (détail libellé comme l'historique du projet) : relue avec la liste des projets.
  const methods = useQuery(() => loadProjectMethods(), []);

  const set = (patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setOffset(0);
  };

  const exportCsv = async (password: string) => {
    setError(null);
    try {
      // Destination choisie par la fenêtre du système (R-41) : `replaceConfirmed` dit si la personne a confirmé le
      // remplacement d'un fichier existant ; il est passé en `overwrite` au service, qui seul écrit.
      const target = await call('shell.chooseSaveTarget', {
        title: 'Exporter le journal (CSV chiffré)',
        // Pas « .csv » : un tableur n'ouvrirait que des signes illisibles.
        defaultPath: 'journal.posexport',
        filters: [{ name: 'Export chiffré Project OS', extensions: ['posexport'] }],
      });
      if (!target) return;
      const r = await call('backup.auditExportCsv', { ...params, destination: target.path, password, overwrite: target.replaceConfirmed });
      setExportForm(false);
      setExportPw('');
      setExportPw2('');
      toast.success(`Journal exporté (chiffré) : ${plural(r.rows, 'événement', 'événements')}${r.replaced ? ' ; fichier existant remplacé' : ''}`);
    } catch (e) {
      setError(toApiError(e));
    }
  };

  const toggle = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const total = page.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const current = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div className="page history-audit">
      <header className="page-header">
        <div>
          <h1>Journal</h1>
          <p className="muted">Tous les événements de l’Espace de travail : qui a changé quoi, quand, avec les valeurs avant et après. Lecture seule.</p>
        </div>
        <Button onClick={() => setExportForm((v) => !v)} aria-expanded={exportForm}>
          Exporter en CSV…
        </Button>
      </header>

      {exportForm && (
        <form
          className="history-audit-filters"
          aria-label="Paramètres de l’export CSV chiffré"
          onSubmit={(e) => {
            e.preventDefault();
            void exportCsv(exportPw);
          }}
        >
          <div className="form-field">
            <label htmlFor="journal-export-pw">Mot de passe de l’export</label>
            <input id="journal-export-pw" type="password" autoComplete="off" value={exportPw} onChange={(e) => setExportPw(e.target.value)} required />
          </div>
          <div className="form-field">
            <label htmlFor="journal-export-pw2">Confirmation</label>
            <input id="journal-export-pw2" type="password" autoComplete="off" value={exportPw2} onChange={(e) => setExportPw2(e.target.value)} required />
          </div>
          <Button
            size="sm"
            variant="primary"
            type="submit"
            disabled={secretPasswordProblem(exportPw, 'fichier') !== null || exportPw !== exportPw2}
            aria-describedby={newPasswordBlocker(exportPw, exportPw2, 'fichier', true) ? 'journal-export-why' : undefined}
          >
            Exporter
          </Button>
          {exportPw2.length > 0 && exportPw !== exportPw2 && (
            <p className="field-error" role="alert">
              Les deux mots de passe ne correspondent pas.
            </p>
          )}
          {newPasswordBlocker(exportPw, exportPw2, 'fichier', true) && (
            <p className="hint" id="journal-export-why" data-testid="journal-export-why">
              {newPasswordBlocker(exportPw, exportPw2, 'fichier', true)}
            </p>
          )}
          <p className="hint">
            Le CSV est toujours chiffré ; {WORKSPACE_PASSWORD_MIN} caractères au moins, comme le mot de passe de l’Espace de travail, mots de passe courants refusés. Sans ce mot de passe le fichier est
            illisible, aucune récupération possible.
          </p>
          <p className="hint" data-testid="journal-export-reopen">
            Un tableur ne lit pas ce fichier tel quel. « Sauvegarde et restauration » le rouvre et en enregistre une copie en clair.{' '}
            <Button size="sm" onClick={() => nav?.navigate({ kind: 'section', key: 'backup', anchor: ENCRYPTED_EXPORT_ANCHOR })}>
              Ouvrir un export chiffré…
            </Button>
          </p>
        </form>
      )}

      {integrity.data && (
        // Audit de simplicité (S3) : l'intégrité en une pastille ; son détail et sa portée (DATA-N12, D-397) repliés.
        <div className="history-audit-integrity" role="status">
          <Badge tone={integrity.data.ok ? 'success' : 'warning'}>{integrity.data.ok ? 'Intégrité vérifiée' : 'Anomalie d’intégrité'}</Badge>
          <MoreHelp lead={integrity.data.ok ? undefined : integrity.data.messages.join(' ')}>
            {integrity.data.ok && <p>{integrity.data.messages.join(' ')}</p>}
            {/* DATA-N12, D-397 : portée du contrôle dite telle quelle ; la chaîne d'empreintes voit une ligne réécrite, mais qui détient
                la clé de la base peut recalculer toute la chaîne : l'empreinte de fin, notée ailleurs, le révèle. */}
            <p data-testid="history-audit-scope">
              {integrity.data.chain
                ? 'Ce contrôle vérifie la numérotation des lignes, les protections de la base et le contenu de chaque ligne, par une chaîne d’empreintes. Une personne qui détient la clé de la base pourrait recalculer toute la chaîne : notez l’empreinte de fin ailleurs (avec une sauvegarde, par exemple) pour comparer plus tard.'
                : 'Ce contrôle vérifie la numérotation des lignes et les protections de la base, pas leur contenu : une personne qui détient la clé de la base et dispose d’un outil extérieur pourrait réécrire une ligne sans qu’il le voie.'}
              {integrity.data.chain?.head && (
                <>
                  {' '}
                  Empreinte du Journal à la ligne n° {integrity.data.chain.headSeq} :{' '}
                  <code data-testid="history-audit-head">{integrity.data.chain.head.slice(0, 16)}</code>.
                </>
              )}
            </p>
          </MoreHelp>
        </div>
      )}
      {integrity.data?.chain && (
        <details className="history-audit-compare">
          <summary>Comparer à une empreinte notée…</summary>
          <form
            className="history-audit-filters"
            aria-label="Comparer à une empreinte notée"
            onSubmit={(e) => {
              e.preventDefault();
              setCompareAt({ seq: Number(compareSeq), head: compareHead.trim() });
            }}
          >
            <div className="form-field">
              <label htmlFor="journal-compare-seq">Ligne n°</label>
              <input id="journal-compare-seq" inputMode="numeric" value={compareSeq} onChange={(e) => setCompareSeq(e.target.value.replace(/\D/g, ''))} required />
            </div>
            <div className="form-field">
              <label htmlFor="journal-compare-head">Empreinte notée</label>
              <input id="journal-compare-head" autoComplete="off" spellCheck={false} value={compareHead} onChange={(e) => setCompareHead(e.target.value)} required />
            </div>
            <Button size="sm" type="submit" disabled={!/^[1-9]\d*$/.test(compareSeq) || !/^[0-9a-fA-F]{16,64}$/.test(compareHead.trim())}>
              Comparer
            </Button>
            <p className="hint">Les 16 premiers signes suffisent. Le résultat s’affiche dans le contrôle ci-dessus.</p>
          </form>
        </details>
      )}
      <ErrorBanner error={error ?? facets.error ?? page.error ?? integrity.error} />

      <form className="history-audit-filters" role="search" aria-label="Filtres du journal" onSubmit={(e) => e.preventDefault()}>
        <div className="form-field">
          <label htmlFor={ids.project}>Projet</label>
          <select id={ids.project} value={filters.project} onChange={(e) => set({ project: e.target.value })}>
            <option value="">Tous</option>
            {facets.data?.hasWorkspaceEvents && <option value="__workspace">Hors projet (Espace de travail, méthodes)</option>}
            {facets.data?.projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor={ids.type}>Type d’élément</label>
          <select id={ids.type} value={filters.elementType} onChange={(e) => set({ elementType: e.target.value })}>
            <option value="">Tous</option>
            {facets.data?.elementTypes.map((t) => (
              <option key={t.value} value={t.value}>
                {elementTypeLabel(t)}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor={ids.actor}>Auteur</label>
          <select id={ids.actor} value={filters.actor} onChange={(e) => set({ actor: e.target.value })}>
            <option value="">Tous</option>
            {facets.data?.actors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="form-field">
          <label htmlFor={ids.from}>Du</label>
          <input id={ids.from} type="date" value={filters.from} onChange={(e) => set({ from: e.target.value })} />
        </div>
        <div className="form-field">
          <label htmlFor={ids.to}>Au</label>
          <input id={ids.to} type="date" value={filters.to} onChange={(e) => set({ to: e.target.value })} />
        </div>
        <div className="form-field history-audit-text">
          <label htmlFor={ids.text}>Texte</label>
          <input id={ids.text} type="search" value={filters.text} placeholder="Titre, référence, valeur…" onChange={(e) => set({ text: e.target.value })} />
        </div>
        <Button size="sm" variant="ghost" onClick={() => set(EMPTY)} disabled={JSON.stringify(filters) === JSON.stringify(EMPTY)}>
          Réinitialiser les filtres
        </Button>
      </form>

      <p className="muted" aria-live="polite">
        {page.data ? plural(total, 'événement', 'événements') : ''}
      </p>
      {page.loading && !page.data && <Spinner />}
      {page.data && page.data.events.length === 0 && <EmptyState title="Aucun événement ne correspond aux filtres" />}
      {page.data && page.data.events.length > 0 && (
        <div className="table-wrap">
          <table aria-label="Journal" className="table history-audit-table">
            <thead>
              <tr>
                <th scope="col">N°</th>
                <th scope="col">Date</th>
                <th scope="col">Auteur</th>
                <th scope="col">Projet</th>
                <th scope="col">Élément</th>
                <th scope="col">Action</th>
                <th scope="col">
                  <span className="sr-only">Détail</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {page.data.events.map((ev) => (
                <Fragment key={ev.id}>
                  <tr data-seq={ev.seq}>
                    <td>{ev.seq}</td>
                    <td className="nowrap">{formatDateTime(ev.at)}</td>
                    <td>{ev.actorName ?? '—'}</td>
                    <td>{ev.projectName ?? <span className="muted">Espace de travail</span>}</td>
                    <td>
                      <span className="muted small">{KIND_LABELS[ev.entityKind] ?? ev.entityKind} · </span>
                      {ev.subject}
                    </td>
                    <td>{journalActionText(ev.action, ev.entityKind, ev.changes)}</td>
                    <td>
                      <Button size="sm" variant="ghost" aria-expanded={open.has(ev.id)} aria-controls={`detail-${ev.id}`} onClick={() => toggle(ev.id)}>
                        {open.has(ev.id) ? 'Masquer' : 'Détail'}
                        <span className="sr-only"> de l’événement {ev.seq}</span>
                      </Button>
                    </td>
                  </tr>
                  {open.has(ev.id) && (
                    <tr id={`detail-${ev.id}`} className="history-audit-detail">
                      <td colSpan={7}>
                        <EventDetail ev={ev} method={ev.projectId ? (methods.data?.get(ev.projectId) ?? null) : null} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {page.data && total > PAGE_SIZE && (
        <nav className="history-audit-pages" aria-label="Pagination du journal">
          <Button size="sm" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>
            Précédent
          </Button>
          <span>
            Page {current} sur {pages}
          </span>
          <Button size="sm" disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>
            Suivant
          </Button>
        </nav>
      )}
    </div>
  );
}

/** Méthode épinglée de chaque projet de l'espace (corbeille comprise), par identifiant de projet. */
async function loadProjectMethods(): Promise<Map<string, JournalMethod>> {
  const projects = await call('projects.list', { deleted: 'include' });
  const records = new Map<string, Awaited<ReturnType<typeof call<'methods.get'>>>>();
  await Promise.all(
    [...new Set(projects.map((p) => `${p.methodKey}\u0000${p.methodVersion}`))].map(async (k) => {
      const [key, version] = k.split('\u0000') as [string, string];
      try {
        records.set(k, await call('methods.get', { key, version }));
      } catch {
        /* méthode retirée : libellés génériques */
      }
    }),
  );
  const names = new Map([...records.values()].map((m) => [m.key, m.name] as const));
  return new Map(projects.flatMap((p) => {
    const m = records.get(`${p.methodKey}\u0000${p.methodVersion}`);
    return m ? [[p.id, { definition: m.definition, names }] as const] : [];
  }));
}

function EventDetail({ ev, method }: { ev: AuditEvent; method: JournalMethod | null }) {
  const data = ev.data && typeof ev.data === 'object' && Object.keys(ev.data).length > 0 ? ev.data : null;
  return (
    <div className="history-audit-detail-body">
      {ev.changes.length > 0 ? (
        <table className="table">
          <caption className="sr-only">Valeurs avant et après</caption>
          <thead>
            <tr>
              <th scope="col">Champ</th>
              <th scope="col">Avant</th>
              <th scope="col">Après</th>
            </tr>
          </thead>
          <tbody>
            {ev.changes.map((c, i) => (
              <tr key={i}>
                <td>{changeLabel(ev, c.field, method)}</td>
                <td>{changeValue(ev, c.field, c.before, method)}</td>
                <td>{changeValue(ev, c.field, c.after, method)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="muted">Aucune valeur avant/après pour cet événement.</p>
      )}
      {data !== null && (
        <>
          <h3>Données de l’événement</h3>
          <pre className="history-audit-json">{JSON.stringify(data, null, 2)}</pre>
        </>
      )}
      <p className="muted small">
        Identifiant de l’élément : {ev.entityId} · Événement {ev.id}
        {ev.correlationId ? ` · Corrélation ${ev.correlationId}` : ''}
      </p>
    </div>
  );
}
