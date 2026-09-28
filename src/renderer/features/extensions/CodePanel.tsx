/**
 * Extension à code (R-17, lot X2) : environnement isolé du poste, exécution en lecture seule avec résultat ou échec
 * explicite, arrêt, accords de permissions (accorder, retirer), activité (exécutions et appels au courtier tracés).
 */
import { useState } from 'react';
import type { AccessScope } from '../../../core/contracts/api/access';
import type { ExtensionDetail, ExtensionRunRecord } from '../../../core/contracts/api/extensions';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { RUN_OUTCOME_LABELS, RUN_OUTCOME_TONES } from './labels';

const refreshOn = (n: { entityKind: string }[]) => n.some((x) => x.entityKind === 'extension');

/** Portée en cours de saisie : rien n'est choisi par défaut (aucune portée « tout » implicite). */
export interface ScopeDraft {
  kind: '' | AccessScope['kind'];
  projectId: string;
  typeKey: string;
  objectId: string;
}

export const EMPTY_SCOPE: ScopeDraft = { kind: '', projectId: '', typeKey: '', objectId: '' };

/** Portée du modèle de K (`AccessScope`) d'après la saisie, ou `null` tant qu'elle est incomplète. */
export function toScope(d: ScopeDraft): AccessScope | null {
  switch (d.kind) {
    case 'workspace':
      return { kind: 'workspace' };
    case 'project':
      return d.projectId ? { kind: 'project', projectId: d.projectId } : null;
    case 'type':
      return d.typeKey.trim() ? { kind: 'type', typeKey: d.typeKey.trim(), ...(d.projectId ? { projectId: d.projectId } : {}) } : null;
    case 'object':
      return d.objectId.trim() ? { kind: 'object', objectId: d.objectId.trim() } : null;
    default:
      return null;
  }
}

/** Choix explicite de la portée : tout l'espace, un projet, un type d'objet (d'un projet ou de tous), un objet. */
export function ScopeFields({ idPrefix, projects, value, onChange }: { idPrefix: string; projects: ProjectSummary[]; value: ScopeDraft; onChange: (d: ScopeDraft) => void }) {
  return (
    <div className="extension-scope">
      <FormField label="Portée" htmlFor={`${idPrefix}-kind`}>
        <select id={`${idPrefix}-kind`} value={value.kind} onChange={(e) => onChange({ ...value, kind: e.target.value as ScopeDraft['kind'] })}>
          <option value="">— Choisir la portée —</option>
          <option value="project">Un projet (fiche et objets)</option>
          <option value="type">Un type d’objet</option>
          <option value="object">Un objet</option>
          <option value="workspace">Tout l’espace</option>
        </select>
      </FormField>
      {(value.kind === 'project' || value.kind === 'type') && (
        <FormField label="Projet" htmlFor={`${idPrefix}-project`}>
          <select id={`${idPrefix}-project`} value={value.projectId} onChange={(e) => onChange({ ...value, projectId: e.target.value })}>
            <option value="">{value.kind === 'type' ? 'Tous les projets' : '— Choisir —'}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {value.kind === 'type' && (
        <FormField label="Type d’objet" htmlFor={`${idPrefix}-type`} hint="Clé du type (ex. action).">
          <input id={`${idPrefix}-type`} value={value.typeKey} onChange={(e) => onChange({ ...value, typeKey: e.target.value })} />
        </FormField>
      )}
      {value.kind === 'object' && (
        <FormField label="Identifiant de l’objet" htmlFor={`${idPrefix}-object`}>
          <input id={`${idPrefix}-object`} value={value.objectId} onChange={(e) => onChange({ ...value, objectId: e.target.value })} />
        </FormField>
      )}
    </div>
  );
}

function GrantDialog({ ext, permission, onClose }: { ext: ExtensionDetail; permission: string; onClose: () => void }) {
  const toast = useToast();
  const projects = useQuery(() => call('projects.list'), []);
  const [draft, setDraft] = useState<ScopeDraft>(EMPTY_SCOPE);
  const [error, setError] = useState<ApiError | null>(null);
  const scope = toScope(draft);
  return (
    <Modal
      title={`Accorder « ${permission} » à « ${ext.name} »`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button
            variant="primary"
            disabled={!scope}
            onClick={async () => {
              if (!scope) return;
              setError(null);
              try {
                await call('extensions.grant', { id: ext.id, grant: { permission, scope } });
                toast.success('Permission accordée');
                onClose();
              } catch (e) {
                setError(toApiError(e));
              }
            }}
          >
            Accorder
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p>L’accord est tracé et peut être retiré à tout moment ; le retrait arrête aussitôt une exécution en cours.</p>
      <ScopeFields idPrefix="grant" projects={projects.data ?? []} value={draft} onChange={setDraft} />
    </Modal>
  );
}

export function CodePanel({ ext }: { ext: ExtensionDetail }) {
  const toast = useToast();
  const isolation = useQuery(() => call('extensions.isolation'), []);
  const projects = useQuery(() => call('projects.list'), []);
  const activity = useQuery(() => call('extensions.activity', { id: ext.id, limit: 20 }), [ext.id], refreshOn);
  const [projectId, setProjectId] = useState('');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<ApiError | null>(null);
  const [last, setLast] = useState<{ run: ExtensionRunRecord; result: unknown } | null>(null);
  const [grantFor, setGrantFor] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const manifest = ext.versions.find((v) => v.version === ext.version)?.manifest;
  const activeGrants = ext.grants.filter((g) => g.revokedAt === null);
  const ungranted = (manifest?.permissions ?? []).filter((p) => !activeGrants.some((g) => g.permission === p));

  const run = async () => {
    setRunning(true);
    setRunError(null);
    setLast(null);
    try {
      setLast(await call('extensions.run', { id: ext.id, ...(projectId ? { input: { projectId } } : {}) }));
    } catch (e) {
      setRunError(toApiError(e));
    } finally {
      setRunning(false);
      activity.reload();
    }
  };

  return (
    <section className="extension-code" aria-label="Exécution isolée">
      <h3>Code de l’extension</h3>
      <p className="small">
        Fichier <code>{manifest?.execution?.entry}</code>, exécuté seulement dans un environnement isolé par le système et vérifié avant chaque exécution ;
        lecture seule, par les seules permissions accordées ; chaque appel est tracé.
      </p>
      {isolation.data && (
        <div className={`banner ${isolation.data.available ? 'banner-info' : 'banner-warning'}`} aria-label="Environnement isolé">
          <strong>{isolation.data.available ? 'Environnement isolé disponible' : 'Aucun environnement isolé vérifié sur ce poste'} :</strong> {isolation.data.reason}
        </div>
      )}
      <ErrorBanner error={error} />

      <h4>Permissions accordées</h4>
      {ext.grants.length === 0 ? (
        <p className="muted small">Aucune permission accordée : tout appel au courtier sera refusé.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Permissions accordées</caption>
            <thead>
              <tr>
                <th>Permission</th>
                <th>Portée</th>
                <th>Accord</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {ext.grants.map((g) => (
                <tr key={g.id}>
                  <td>{g.permission}</td>
                  <td>{g.scopeText}</td>
                  <td className="small">
                    {formatDateTime(g.grantedAt)} par {g.grantedBy}
                    {g.revokedAt && (
                      <div>
                        Retirée le {formatDateTime(g.revokedAt)} par {g.revokedBy}
                        {g.revokeReason ? ` (${g.revokeReason})` : ''}
                      </div>
                    )}
                  </td>
                  <td>
                    {g.revokedAt === null && ext.state !== 'uninstalled' && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={async () => {
                          setError(null);
                          try {
                            await call('extensions.revoke', { id: ext.id, grantId: g.id });
                            toast.success('Permission retirée');
                          } catch (e) {
                            setError(toApiError(e));
                          }
                        }}
                      >
                        Retirer
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {ext.state !== 'uninstalled' &&
        ungranted.map((p) => (
          <Button key={p} size="sm" onClick={() => setGrantFor(p)}>
            Accorder « {p} »…
          </Button>
        ))}

      <h4>Exécuter</h4>
      <div className="extension-actions">
        <FormField label="Projet transmis au code" htmlFor="extension-run-project">
          <select id="extension-run-project" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">Aucun</option>
            {(projects.data ?? []).map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </FormField>
        <Button variant="primary" disabled={running || ext.state !== 'active'} onClick={() => void run()}>
          Exécuter
        </Button>
        {running && (
          <Button
            onClick={async () => {
              await call('extensions.stop', { id: ext.id });
            }}
          >
            Arrêter
          </Button>
        )}
      </div>
      {runError && (
        <div className="banner banner-error" role="alert" aria-label="Échec de l’exécution">
          <strong>Échec explicite :</strong> {runError.message}
        </div>
      )}
      {last && (
        <div aria-label="Résultat de l’exécution">
          <p>
            <Badge tone={RUN_OUTCOME_TONES[last.run.outcome]}>{RUN_OUTCOME_LABELS[last.run.outcome]}</Badge> {last.run.message} · {last.run.calls} appel(s)
            accepté(s), {last.run.refused} refusé(s)
          </p>
          {last.run.outcome === 'completed' && <pre className="extension-result">{JSON.stringify(last.result, null, 2)}</pre>}
        </div>
      )}

      <h4>Activité</h4>
      <ErrorBanner error={activity.error} />
      {activity.data && activity.data.runs.length === 0 && <p className="muted small">Aucune exécution.</p>}
      {activity.data && activity.data.runs.length > 0 && (
        <div className="table-wrap">
          <table className="table" aria-label="Activité de l’extension">
            <thead>
              <tr>
                <th>Début</th>
                <th>Issue</th>
                <th>Appels</th>
                <th>Détail</th>
              </tr>
            </thead>
            <tbody>
              {activity.data.runs.map((r) => (
                <tr key={r.id}>
                  <td className="small">
                    {formatDateTime(r.startedAt)} par {r.startedBy}
                  </td>
                  <td>
                    <Badge tone={RUN_OUTCOME_TONES[r.outcome]}>{RUN_OUTCOME_LABELS[r.outcome]}</Badge>
                  </td>
                  <td>
                    {r.calls} accepté(s), {r.refused} refusé(s)
                  </td>
                  <td className="small">
                    {r.message}
                    {r.isolation && (
                      <ul>
                        {r.isolation.checks.map((c) => (
                          <li key={c.name}>
                            {c.ok ? '✓' : '✗'} {c.name} — {c.detail}
                          </li>
                        ))}
                      </ul>
                    )}
                    <ul>
                      {activity.data!.calls
                        .filter((c) => c.runId === r.id)
                        .slice(0, 20)
                        .map((c) => (
                          <li key={c.seq}>
                            {c.allowed ? 'Accepté' : `Refusé (${c.code})`} : {c.capability} {c.target}
                            {!c.allowed && ` — ${c.message}`}
                          </li>
                        ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {grantFor && <GrantDialog ext={ext} permission={grantFor} onClose={() => setGrantFor(null)} />}
    </section>
  );
}
