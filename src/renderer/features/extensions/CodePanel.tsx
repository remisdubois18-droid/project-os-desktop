/**
 * Extension à code (R-17, lot X2) : environnement isolé du poste, exécution avec résultat ou échec
 * explicite, arrêt, accords de permissions (accorder, retirer), activité (exécutions et appels au courtier tracés).
 */
import { useState } from 'react';
import type { ExtensionDetail, ExtensionGrant, ExtensionRunRecord, ExtensionScope } from '../../../core/contracts/api/extensions';
import type { ProjectSummary } from '../../../core/contracts/entities';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { APPLY_NETWORK_WARNING, SCHEDULE_MAX_MINUTES, SCHEDULE_MIN_MINUTES, grantHostsText, isUnscopedPermission, ONE_PROJECT_RULE, permissionName, readsAndSends } from '../../../core/extensions/permissions';
import { AppliedWritesNotice } from './AppliedWrites';
import { useCodePlatformGate } from './code-platform';
import { isOneProjectRead, scopeKinds, typeChoices } from './scope-choices';
import { RUN_OUTCOME_LABELS, RUN_OUTCOME_TONES } from './labels';
import { plural } from '../../components/text';
import { CheckSign } from '../../components/icons';

const refreshOn = (n: { entityKind: string }[]) => n.some((x) => x.entityKind === 'extension');

/** Portée en cours de saisie : rien n'est choisi par défaut (aucune portée « tout » implicite). */
export interface ScopeDraft {
  kind: '' | ExtensionScope['kind'];
  projectId: string;
  typeKey: string;
  objectId: string;
}

export const EMPTY_SCOPE: ScopeDraft = { kind: '', projectId: '', typeKey: '', objectId: '' };

/** Portée d’accord (`ExtensionScope`) d'après la saisie, ou `null` tant qu'elle est incomplète ou que la permission ne l'admet pas. */
export function toScope(d: ScopeDraft, permission: string, requested: readonly string[] = []): ExtensionScope | null {
  if (d.kind === '' || !scopeKinds(permission, requested).includes(d.kind)) return null;
  switch (d.kind) {
    case 'workspace':
      return { kind: 'workspace' };
    case 'project':
      return d.projectId ? { kind: 'project', projectId: d.projectId } : null;
    case 'type':
      return d.typeKey && (d.projectId || !isOneProjectRead(permission, requested)) ? { kind: 'type', typeKey: d.typeKey, ...(d.projectId ? { projectId: d.projectId } : {}) } : null;
    case 'object':
      return d.objectId ? { kind: 'object', objectId: d.objectId } : null;
  }
}

const KIND_OPTIONS: Record<ExtensionScope['kind'], string> = {
  project: 'Un projet (fiche et éléments)',
  type: 'Un type d’élément',
  object: 'Un élément',
  workspace: 'Tout l’Espace de travail',
};

/** Choix explicite de la portée, dans des listes : tout l'espace, un projet, un type d'élément (d'un projet ou de tous), un élément. */
export function ScopeFields({
  idPrefix,
  permission,
  requested = [],
  projects,
  value,
  onChange,
}: {
  idPrefix: string;
  /** Permission à accorder : elle décide des portées proposées. */
  permission: string;
  /** Permissions demandées par la version : la lecture se limite à un projet si elle joint aussi le réseau. */
  requested?: readonly string[];
  projects: ProjectSummary[];
  value: ScopeDraft;
  onChange: (d: ScopeDraft) => void;
}) {
  const oneProject = isOneProjectRead(permission, requested);
  const allTypes = value.kind === 'type' && !oneProject;
  const types = useQuery(
    () => (value.kind === 'type' && (value.projectId || allTypes) ? typeChoices(projects, value.projectId) : Promise.resolve([])),
    [value.kind, value.projectId, allTypes, projects.map((p) => p.id).join()],
    (n) => n.some((x) => x.entityKind === 'method' || x.entityKind === 'project'),
  );
  const items = useQuery(() => (value.kind === 'object' && value.projectId ? call('items.list', { projectId: value.projectId }) : Promise.resolve([])), [value.kind, value.projectId]);
  return (
    <div className="extension-scope">
      {oneProject && <p className="small">{ONE_PROJECT_RULE} Un accord sur un autre projet remplace le précédent.</p>}
      <FormField label="Portée" htmlFor={`${idPrefix}-kind`}>
        <select id={`${idPrefix}-kind`} value={value.kind} onChange={(e) => onChange({ ...value, kind: e.target.value as ScopeDraft['kind'] })}>
          <option value="">— Choisir la portée —</option>
          {scopeKinds(permission, requested).map((k) => (
            <option key={k} value={k}>
              {KIND_OPTIONS[k]}
            </option>
          ))}
        </select>
      </FormField>
      {value.kind !== '' && value.kind !== 'workspace' && (
        <FormField label="Projet" htmlFor={`${idPrefix}-project`}>
          {/* Un autre projet n'a ni les mêmes types ni les mêmes éléments : le choix qui en dépend est à refaire. */}
          <select id={`${idPrefix}-project`} value={value.projectId} onChange={(e) => onChange({ ...value, projectId: e.target.value, typeKey: '', objectId: '' })}>
            <option value="">{allTypes ? 'Tous les projets' : '— Choisir —'}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {value.kind === 'type' && (value.projectId || allTypes) && (
        <FormField label="Type d’élément" htmlFor={`${idPrefix}-type`}>
          <select id={`${idPrefix}-type`} value={value.typeKey} onChange={(e) => onChange({ ...value, typeKey: e.target.value })}>
            <option value="">— Choisir —</option>
            {(types.data ?? []).map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {value.kind === 'object' && value.projectId && (
        <FormField label="Élément" htmlFor={`${idPrefix}-object`}>
          <select id={`${idPrefix}-object`} value={value.objectId} onChange={(e) => onChange({ ...value, objectId: e.target.value })}>
            <option value="">— Choisir —</option>
            {(items.data ?? []).map((i) => (
              <option key={i.id} value={i.id}>{`${i.ref} — ${i.title}`}</option>
            ))}
          </select>
        </FormField>
      )}
    </div>
  );
}

/** Accord en cours de saisie : portée (permissions à portée de données) ou hôtes (`network.hosts`). */
export interface GrantDraft {
  scope: ScopeDraft;
  hosts: string[];
  /** Origines (déclarées « hôte local ») pour lesquelles l'accès au réseau local est accordé explicitement. */
  localHosts: string[];
  /** `schedule` : intervalle en minutes, saisi (aucun intervalle par défaut). */
  everyMinutes: string;
}

export const EMPTY_GRANT: GrantDraft = { scope: EMPTY_SCOPE, hosts: [], localHosts: [], everyMinutes: '' };

/** Accord à envoyer, ou `null` tant qu'il est incomplet (aucune portée ni aucun hôte par défaut). */
export function toGrant(
  permission: string,
  d: GrantDraft,
  requested: readonly string[],
): { permission: string; scope: ExtensionScope; hosts?: { origin: string; local: boolean }[]; schedule?: { everyMinutes: number } } | null {
  if (permission === 'schedule') {
    const every = Number(d.everyMinutes);
    return d.everyMinutes.trim() && Number.isInteger(every) && every >= SCHEDULE_MIN_MINUTES && every <= SCHEDULE_MAX_MINUTES
      ? { permission, scope: { kind: 'workspace' }, schedule: { everyMinutes: every } }
      : null;
  }
  if (permission === 'network.hosts') {
    return d.hosts.length ? { permission, scope: { kind: 'workspace' }, hosts: d.hosts.map((origin) => ({ origin, local: d.localHosts.includes(origin) })) } : null;
  }
  if (isUnscopedPermission(permission)) return { permission, scope: { kind: 'workspace' } };
  const scope = toScope(d.scope, permission, requested);
  if (!scope) return null;
  return { permission, scope };
}

/** Champs d'un accord selon la permission : portée, hôtes déclarés, ou rien (fichier choisi). */
export function GrantFields({
  idPrefix,
  permission,
  requested,
  projects,
  declaredHosts,
  value,
  onChange,
}: {
  idPrefix: string;
  permission: string;
  /** Permissions demandées par la version : la lecture se limite à un projet si elle joint aussi le réseau. */
  requested: readonly string[];
  projects: ProjectSummary[];
  declaredHosts: { origin: string; local: boolean }[];
  value: GrantDraft;
  onChange: (d: GrantDraft) => void;
}) {
  if (permission === 'network.hosts') {
    return (
      <fieldset className="extension-scope" aria-label="Hôtes accordés">
        <legend className="small">Hôtes joints (HTTPS seulement ; aucun identifiant de l’application n’est transmis)</legend>
        {declaredHosts.map((h) => (
          <div key={h.origin} className="extension-host">
            <label>
              <input
                type="checkbox"
                checked={value.hosts.includes(h.origin)}
                onChange={(e) =>
                  onChange({
                    ...value,
                    hosts: e.target.checked ? [...value.hosts, h.origin] : value.hosts.filter((x) => x !== h.origin),
                    localHosts: e.target.checked ? value.localHosts : value.localHosts.filter((x) => x !== h.origin),
                  })
                }
              />{' '}
              {h.origin}
              {h.local && <span className="text-warning"> — déclaré hôte local (poste ou réseau local)</span>}
            </label>
            {h.local && (
              // Accès au réseau local : accord distinct et explicite (M2-N-1), jamais coché par défaut.
              <label className="small extension-host-local">
                <input
                  type="checkbox"
                  disabled={!value.hosts.includes(h.origin)}
                  checked={value.localHosts.includes(h.origin)}
                  onChange={(e) => onChange({ ...value, localHosts: e.target.checked ? [...value.localHosts, h.origin] : value.localHosts.filter((x) => x !== h.origin) })}
                />{' '}
                Accorder l’accès au réseau local pour {h.origin}
              </label>
            )}
          </div>
        ))}
      </fieldset>
    );
  }
  if (permission === 'schedule') {
    return (
      <div className="extension-scope">
        <FormField label="Intervalle des exécutions planifiées (minutes)" htmlFor={`${idPrefix}-every`}>
          <input
            id={`${idPrefix}-every`}
            type="number"
            min={SCHEDULE_MIN_MINUTES}
            max={SCHEDULE_MAX_MINUTES}
            step={1}
            value={value.everyMinutes}
            onChange={(e) => onChange({ ...value, everyMinutes: e.target.value })}
          />
        </FormField>
        <p className="small muted">
          De {SCHEDULE_MIN_MINUTES} minutes à {SCHEDULE_MAX_MINUTES / 1440} jours. Exécutions seulement pendant que l’application est ouverte, avec les
          seules permissions accordées et les mêmes limites ; aucune exécution rattrapée.
        </p>
      </div>
    );
  }
  if (isUnscopedPermission(permission)) {
    return <p className="small muted">Aucune donnée de l’Espace de travail n’est ouverte : chaque fichier est choisi par vous, dans le dialogue du système, au moment de l’exécution.</p>;
  }
  return <ScopeFields idPrefix={idPrefix} permission={permission} requested={requested} projects={projects} value={value.scope} onChange={(scope) => onChange({ ...value, scope })} />;
}

function GrantDialog({ ext, permission, onClose }: { ext: ExtensionDetail; permission: string; onClose: () => void }) {
  const toast = useToast();
  const projects = useQuery(() => call('projects.list'), []);
  const [draft, setDraft] = useState<GrantDraft>(EMPTY_GRANT);
  const [error, setError] = useState<ApiError | null>(null);
  const manifest = ext.versions.find((v) => v.version === ext.version)?.manifest;
  const requested = manifest?.permissions ?? [];
  const grant = toGrant(permission, draft, requested);
  const declared = manifest?.network?.hosts ?? [];
  return (
    <Modal
      title={`Accorder « ${permissionName(permission)} » à « ${ext.name} »`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button
            variant="primary"
            disabled={!grant}
            onClick={async () => {
              if (!grant) return;
              setError(null);
              try {
                await call('extensions.grant', { id: ext.id, grant });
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
      {permission === 'data.apply' && requested.includes('network.hosts') && (
        // SEC-G-1 (CH-86) : réseau + application sans confirmation — combinaison refusée ; atteignable seulement pour
        // une version installée avant la règle qui déclare encore les deux permissions.
        <div className="banner banner-warning" role="note">
          {APPLY_NETWORK_WARNING}
        </div>
      )}
      <GrantFields idPrefix="grant" permission={permission} requested={requested} projects={projects.data ?? []} declaredHosts={declared} value={draft} onChange={setDraft} />
    </Modal>
  );
}

/** Pourquoi un accord non retiré n'ouvre rien ici ; `null` s'il est en vigueur, ou retiré. */
function idleReason(g: ExtensionGrant): string | null {
  if (g.revokedAt !== null || g.activeHere) return null;
  if (g.station === 'other') return 'Donné sur un autre poste : sans effet ici.';
  return g.station === 'unknown' ? 'Le poste où il a été donné n’est pas connu : sans effet ici.' : 'Donné sous un autre profil : sans effet ici.';
}

/** Ce que le code peut faire ici, selon les accords en vigueur (une extension reliée au réseau n'applique jamais elle-même). */
function reachText(active: readonly ExtensionGrant[]): string {
  const has = (permission: string) => active.some((g) => g.permission === permission);
  const network = has('network.hosts');
  const writes = !has('data.write')
    ? 'Ici, il travaille en lecture seule, dans la limite des permissions accordées.'
    : has('data.apply') && !network
      ? 'Ici, il peut appliquer des écritures sans confirmation, dans la limite des permissions accordées.'
      : 'Ici, il peut proposer des écritures ; chacune attend la validation d’une personne.';
  return network ? `${writes} Il peut envoyer des données aux hôtes accordés.` : writes;
}

export function CodePanel({ ext }: { ext: ExtensionDetail }) {
  const toast = useToast();
  const gate = useCodePlatformGate();
  const projects = useQuery(() => call('projects.list'), []);
  const activity = useQuery(() => call('extensions.activity', { id: ext.id, limit: 20 }), [ext.id], refreshOn);
  const [projectId, setProjectId] = useState('');
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState<ApiError | null>(null);
  const [last, setLast] = useState<{ run: ExtensionRunRecord; result: unknown } | null>(null);
  const [grantFor, setGrantFor] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const manifest = ext.versions.find((v) => v.version === ext.version)?.manifest;
  // Accord d'un autre poste, ou planification d'un autre profil : sans effet ici, la permission reste à accorder.
  const activeGrants = ext.grants.filter((g) => g.activeHere);
  const ungranted = (manifest?.permissions ?? []).filter((p) => !activeGrants.some((g) => g.permission === p));
  // REV-IA-5 (a) : plateforme où le code est refusé — refus affiché, ni exécution ni accord proposés. Fermé par défaut
  // (reprise SEC-2d, m-4) : tant que le statut de l'isolation n'a pas répondu, rien de cela n'est proposé non plus.
  const platformRefusal = gate.refusal;
  const codeBlocked = gate.blocked;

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

  /** Redonne l'accord tel quel sur ce poste : mêmes portée, hôtes et intervalle. */
  const renew = async (g: ExtensionGrant) => {
    if (!g.scope) return;
    setError(null);
    try {
      await call('extensions.grant', { id: ext.id, grant: { permission: g.permission, scope: g.scope, ...(g.hosts ? { hosts: g.hosts } : {}), ...(g.schedule ? { schedule: { everyMinutes: g.schedule.everyMinutes } } : {}) } });
      toast.success('Permission accordée sur ce poste');
    } catch (e) {
      setError(toApiError(e));
    }
  };

  return (
    <section className="extension-code" aria-label="Exécution isolée">
      <h3>Code de l’extension</h3>
      <p className="small">
        Fichier <code>{manifest?.execution?.entry}</code>, exécuté seulement dans un environnement isolé par le système et vérifié avant chaque exécution.{' '}
        {reachText(activeGrants)} Chaque appel est tracé.
      </p>
      {platformRefusal && (
        <div className="banner banner-warning" role="note" aria-label="Extension désactivée sur ce poste">
          <strong>Désactivée sur ce poste :</strong> {platformRefusal}
        </div>
      )}
      {gate.status && !platformRefusal && (
        <div className={`banner ${gate.status.available ? 'banner-info' : 'banner-warning'}`} aria-label="Environnement isolé">
          <strong>{gate.status.available ? 'Environnement isolé disponible' : 'Aucun environnement isolé vérifié sur ce poste'} :</strong> {gate.status.reason}
        </div>
      )}
      {!gate.status && (
        <p className="small muted" role="status">
          {gate.unreadable
            ? 'L’état de l’environnement isolé de ce poste n’a pas pu être lu : exécution et permissions indisponibles.'
            : 'Vérification de l’environnement isolé de ce poste…'}
        </p>
      )}
      <ErrorBanner error={error} />

      <h4>Permissions accordées</h4>
      {!codeBlocked && ext.grants.some((g) => g.toRenew) && (
        <div className="banner banner-warning" role="note" aria-label="Accords à redonner">
          Un accord ne vaut que sur le poste où il a été donné. Ceux marqués « À redonner » n’ouvrent rien ici tant que vous ne les redonnez pas.
        </div>
      )}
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
                <th>
                  <span className="sr-only">Gestes</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {ext.grants.map((g) => (
                <tr key={g.id}>
                  <td>{permissionName(g.permission)}</td>
                  <td>
                    {g.scopeText}
                    {g.hosts && <div className="small">Hôtes : {grantHostsText(g.hosts)}</div>}
                    {g.schedule && (
                      <div className="small">
                        Toutes les {g.schedule.everyMinutes} min, au nom de {g.grantedBy}
                        {/* Reprise SEC-2d (m-5) : aucune échéance annoncée là où rien ne sera lancé. */}
                        {g.schedule.nextDueAt && g.activeHere && !codeBlocked ? ` — prochaine échéance : ${formatDateTime(g.schedule.nextDueAt)}` : ''}
                        {codeBlocked && platformRefusal ? ' — non lancée sur ce poste' : ''}
                      </div>
                    )}
                  </td>
                  <td className="small">
                    {formatDateTime(g.grantedAt)} par {g.grantedBy}
                    {idleReason(g) && (
                      <div>
                        {g.toRenew && <Badge tone="warning">À redonner</Badge>} {idleReason(g)}
                      </div>
                    )}
                    {g.revokedAt && (
                      <div>
                        Retirée le {formatDateTime(g.revokedAt)} par {g.revokedBy}
                        {g.revokeReason ? ` (${g.revokeReason})` : ''}
                      </div>
                    )}
                  </td>
                  <td>
                    {g.toRenew && !codeBlocked && (
                      <Button size="sm" onClick={() => void renew(g)}>
                        Redonner sur ce poste
                      </Button>
                    )}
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
        !codeBlocked &&
        ungranted.map((p) => (
          <Button key={p} size="sm" onClick={() => setGrantFor(p)}>
            Accorder « {permissionName(p)} »…
          </Button>
        ))}
      {ext.state !== 'uninstalled' && !codeBlocked && !ungranted.includes('data.read') && readsAndSends(manifest?.permissions ?? []) && (
        <Button size="sm" onClick={() => setGrantFor('data.read')}>
          Choisir le projet à lire…
        </Button>
      )}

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
        <Button variant="primary" disabled={running || ext.state !== 'active' || codeBlocked} onClick={() => void run()}>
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
            <Badge tone={RUN_OUTCOME_TONES[last.run.outcome]}>{RUN_OUTCOME_LABELS[last.run.outcome]}</Badge> {last.run.message} · {plural(last.run.calls, 'appel accepté', 'appels acceptés')},{' '}
            {plural(last.run.refused, 'refusé', 'refusés')}
          </p>
          <AppliedWritesNotice applied={last.run.appliedWrites} />
          {last.run.outcome === 'completed' && <pre className="extension-result">{JSON.stringify(last.result, null, 2)}</pre>}
        </div>
      )}

      <h4>Activité</h4>
      {/* Tout ce que l'Espace de travail a gardé, y compris d'un autre poste (dossier partagé, sauvegarde restaurée) : la ligne le dit. */}
      <p className="muted small">Dernières exécutions dans cet Espace de travail.</p>
      <ErrorBanner error={activity.error} />
      {activity.data && activity.data.runs.length === 0 && <p className="muted small">Aucune exécution pour l’instant.</p>}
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
                    {r.trigger === 'schedule' ? ' (planifiée)' : r.trigger === 'panel' ? ' (panneau)' : ''}
                    {r.station !== 'here' && <div>{r.station === 'other' ? 'sur un autre poste' : 'poste non noté'}</div>}
                  </td>
                  <td>
                    <Badge tone={RUN_OUTCOME_TONES[r.outcome]}>{RUN_OUTCOME_LABELS[r.outcome]}</Badge>
                  </td>
                  <td>
                    {plural(r.calls, 'appel accepté', 'appels acceptés')}, {plural(r.refused, 'refusé', 'refusés')}
                    {r.appliedWrites && (
                      <>
                        <br />
                        <Badge tone="warning">
                          {r.appliedWrites.count > 1 ? `${r.appliedWrites.count} appliquées` : `${r.appliedWrites.count} appliquée`} sans confirmation{r.appliedWrites.networkOrigins.length ? ' — accès au réseau' : ''}
                        </Badge>
                      </>
                    )}
                  </td>
                  <td className="small">
                    {r.message}
                    {/* Compte rendu complet de toute exécution qui a appliqué, planifiée comprise (R-36, LN5-1). */}
                    <AppliedWritesNotice applied={r.appliedWrites} when={formatDateTime(r.startedAt)} live={false} />
                    {r.isolation && (
                      <ul>
                        {r.isolation.checks.map((c) => (
                          <li key={c.name}>
                            <CheckSign ok={c.ok} /> {c.name} — {c.detail}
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
      {grantFor && !codeBlocked && <GrantDialog ext={ext} permission={grantFor} onClose={() => setGrantFor(null)} />}
    </section>
  );
}
