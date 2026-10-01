/**
 * Écran « Journal » (UC-37) : tous les événements de l'espace, filtres, pagination, détail avant/après,
 * export CSV. Lecture seule : l'historique n'est modifiable par personne depuis l'application.
 */
import { Fragment, useId, useMemo, useState } from 'react';
import type { AuditEvent } from '../../../core/contracts/api/backup';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import './history.css';

const PAGE_SIZE = 25;

export const ACTION_LABELS: Record<string, string> = {
  created: 'Création',
  updated: 'Modification',
  transitioned: 'Changement d’état',
  deleted: 'Suppression',
  restored: 'Rétablissement',
  accepted: 'Proposition acceptée',
  policy_applied: 'Proposition appliquée par une politique',
  rejected: 'Proposition rejetée',
  // Décision locale remplacée par celle du point : la proposition revient « en attente » (K-15, MC18-R-3).
  reset_from_point: 'Décision remise en attente (décision reçue du point)',
  role_assigned: 'Attribution de rôle',
  renamed: 'Renommage',
  installed: 'Installation',
  draft_created: 'Brouillon créé',
  draft_updated: 'Brouillon modifié',
  draft_deleted: 'Brouillon supprimé',
  imported: 'Import',
  exported: 'Export',
  published: 'Publication',
  deprecated: 'Dépréciation',
  reinstated: 'Remise en service',
  migrated: 'Migration de méthode',
  migration_reverted: 'Annulation de migration',
  'imports.reverted': 'Annulation d’import',
  milestone_decided: 'Décision de jalon',
  milestone_planned: 'Planification de jalon',
  baseline_captured: 'Nouvelle référence',
  closed: 'Clôture',
  reopened: 'Réouverture',
  archived: 'Archivage',
  unarchived: 'Sortie des archives',
  'backup.created': 'Sauvegarde',
  'backup.restored_as_copy': 'Restauration comme copie',
  'data.exported': 'Export des données',
  lock_taken_over: 'Reprise de l’espace',
  // Fournisseurs et connecteurs (demande M-1).
  tested: 'Test de connexion',
  enabled: 'Activation',
  disabled: 'Désactivation',
  key_set: 'Clé enregistrée',
  key_cleared: 'Clé retirée',
  secret_set: 'Secret enregistré',
  secret_cleared: 'Secret retiré',
  policy_set: 'Politique d’écriture',
  // Conservation des enregistrements et transcriptions (demande M-6 (2) ; le détail est dans le résumé).
  applied: 'Application',
  applied_auto: 'Application automatique',
  auto_enabled: 'Application automatique activée',
  auto_disabled: 'Application automatique désactivée',
  auto_failed: 'Application automatique non faite',
  discarded: 'Non conservé',
  // Enregistrements : accords, notice, captures du micro, transcriptions (revue LM4-6 ; le détail est dans le résumé).
  recording_granted: 'Accord d’enregistrement donné',
  recording_refused: 'Enregistrement refusé',
  recording_withdrawn: 'Accord d’enregistrement retiré',
  notice_set: 'Notice modifiée',
  rule_set: 'Règle de conservation',
  send_granted: 'Envoi accordé',
  started: 'Capture démarrée',
  paused: 'Capture en pause',
  resumed: 'Capture reprise',
  aborted: 'Capture abandonnée',
  interrupted: 'Interruption',
  captured: 'Audio capté',
  captured_partial: 'Audio capté (partie conservée)',
  open_failed: 'Traitement à l’ouverture non fait',
  failed: 'Échec',
  actions_extracted: 'Actions extraites',
};

/** Actions propres à un module (`meetings.agenda_added`) : libellé du module, le détail est dans le résumé. */
const MODULE_ACTION_LABELS: Record<string, string> = {
  meetings: 'Réunion',
  backup: 'Sauvegarde',
  studio: 'Méthode',
  data: 'Données',
  documents: 'Document',
  risks: 'Risques',
  finance: 'Budget et charge',
  portfolio: 'Portefeuille',
  imports: 'Import',
  extensions: 'Extension',
  access: 'Comptes et droits',
  providers: 'Fournisseurs',
  sync: 'Point de synchronisation',
  recordings: 'Enregistrements',
};

function actionText(action: string): string {
  return ACTION_LABELS[action] ?? MODULE_ACTION_LABELS[action.split('.')[0]!] ?? action;
}

const KIND_LABELS: Record<string, string> = {
  workspace: 'Espace',
  method: 'Méthode',
  project: 'Projet',
  item: 'Objet',
  link: 'Lien',
  proposal: 'Proposition',
  meeting: 'Réunion',
  finance_capacity: 'Capacité',
  document: 'Document',
  document_template: 'Modèle de document',
  portfolio_capacity: 'Capacité partagée',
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
  provider: 'Fournisseur',
  provider_run: 'Envoi à un assistant',
  sync_point: 'Point de synchronisation',
  recording: 'Enregistrement',
  recording_consent: 'Accord d’enregistrement',
  recording_transcript: 'Transcription',
  recording_retention: 'Conservation des enregistrements',
  recording_capture: 'Capture du micro',
  // Packs d'éléments (mission 2 du chantier G, demande 4).
  element_pack: 'Pack d’éléments',
};

function fieldLabel(field: string): string {
  if (field === 'title') return 'Titre';
  if (field === 'state') return 'État';
  if (field === 'name') return 'Nom';
  if (field === 'id') return 'Identifiant';
  return field.replace(/^fields\./, '');
}

function show(v: unknown): string {
  if (v === null || v === undefined || v === '') return '(vide)';
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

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
  const toast = useToast();
  const params = useMemo(() => toParams(filters), [filters]);
  const facets = useQuery(() => call('backup.auditFacets'), []);
  const integrity = useQuery(() => call('backup.auditIntegrity'), []);
  const page = useQuery(() => call('backup.auditQuery', { ...params, limit: PAGE_SIZE, offset }), [params, offset]);

  const set = (patch: Partial<Filters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setOffset(0);
  };

  const exportCsv = async () => {
    setError(null);
    try {
      const destination = await call('shell.chooseSaveFile', {
        title: 'Exporter le journal (CSV)',
        defaultPath: 'journal.csv',
        filters: [{ name: 'Fichier CSV', extensions: ['csv'] }],
      });
      if (!destination) return;
      const r = await call('backup.auditExportCsv', { ...params, destination });
      toast.success(`Journal exporté : ${r.rows} événement${r.rows > 1 ? 's' : ''}`);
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
          <p className="muted">Tous les événements de l’espace : qui a changé quoi, quand, avec les valeurs avant et après. Lecture seule.</p>
        </div>
        <Button onClick={() => void exportCsv()}>Exporter en CSV…</Button>
      </header>

      {integrity.data && (
        <p className="history-audit-integrity" role="status">
          <Badge tone={integrity.data.ok ? 'success' : 'warning'}>{integrity.data.ok ? 'Intégrité vérifiée' : 'Anomalie d’intégrité'}</Badge>{' '}
          {integrity.data.messages.join(' ')}
        </p>
      )}
      <ErrorBanner error={error ?? facets.error ?? page.error} />

      <form className="history-audit-filters" role="search" aria-label="Filtres du journal" onSubmit={(e) => e.preventDefault()}>
        <div className="form-field">
          <label htmlFor={ids.project}>Projet</label>
          <select id={ids.project} value={filters.project} onChange={(e) => set({ project: e.target.value })}>
            <option value="">Tous</option>
            {facets.data?.hasWorkspaceEvents && <option value="__workspace">Hors projet (espace, méthodes)</option>}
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
                {t.label}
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
        {page.data ? `${total} événement${total > 1 ? 's' : ''}` : ''}
      </p>
      {page.loading && !page.data && <Spinner />}
      {page.data && page.data.events.length === 0 && <EmptyState title="Aucun événement ne correspond aux filtres" />}
      {page.data && page.data.events.length > 0 && (
        <div className="table-wrap">
          <table className="table history-audit-table">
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
                    <td>{ev.projectName ?? <span className="muted">Espace</span>}</td>
                    <td>
                      <span className="muted small">{KIND_LABELS[ev.entityKind] ?? ev.entityKind} · </span>
                      {ev.subject}
                    </td>
                    <td>{actionText(ev.action)}</td>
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
                        <EventDetail ev={ev} />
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

function EventDetail({ ev }: { ev: AuditEvent }) {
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
                <td>{fieldLabel(c.field)}</td>
                <td>{show(c.before)}</td>
                <td>{show(c.after)}</td>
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
