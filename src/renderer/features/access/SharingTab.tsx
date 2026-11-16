/**
 * Onglet « Partage » d'un projet (fiche P1a ; RC-4, RC-16, RC-17) : qui a accès au projet, au niveau Lecture ou
 * Modification seulement (les rôles du moteur de droits ne sont pas montrés), et changement de propriétaire. Visible
 * du seul propriétaire et des administrateurs ; un autre compte voit seulement le rappel de la règle (aucun appel
 * refusé n'est inscrit au Journal : le droit est lu avant d'appeler, `permissionFor`).
 */
import { useId, useState } from 'react';
import type { ProjectAccessLevel } from '../../../core/contracts/api/access';
import { LEVEL_LABELS } from '../../../core/access';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Spinner } from '../../components/ui';
import { callIfAllowed, permissionFor } from '../../components/permissions';
import { useToast } from '../../components/toast';
import type { ProjectContext } from '../types';
import './access.css';

type Level = 'read' | 'write';
type Former = 'read' | 'write' | 'none';

const FORMER_LABELS: Record<Former, string> = { read: 'Lecture', write: 'Modification', none: 'Aucun accès' };

export function SharingTab({ ctx }: { ctx: ProjectContext }) {
  const projectId = ctx.project.id;
  const allowed = useQuery(() => permissionFor('access.projectShares', projectId), [projectId], (n) => n.some((x) => x.entityKind.startsWith('access_')));
  if (allowed.loading && allowed.data === undefined) return <Spinner />;
  if (allowed.data !== 'yes') {
    return (
      <div className="access" data-sharing="lecture-seule">
        <EmptyState title="La liste des accès de ce projet est gérée par son propriétaire">
          Seuls le propriétaire du projet et les administrateurs de l’espace voient et changent qui a accès au projet. Adressez-vous au propriétaire pour modifier votre accès.
        </EmptyState>
      </div>
    );
  }
  return <SharingManager ctx={ctx} />;
}

function SharingManager({ ctx }: { ctx: ProjectContext }) {
  const id = useId();
  const toast = useToast();
  const projectId = ctx.project.id;
  const shares = useQuery(() => callIfAllowed('access.projectShares', { projectId }, projectId), [projectId], (n) => n.some((x) => x.entityKind.startsWith('access_') || x.projectId === projectId));
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [accountId, setAccountId] = useState('');
  const [level, setLevel] = useState<Level>('read');
  const [newOwner, setNewOwner] = useState('');
  const [former, setFormer] = useState<Former>('read');
  const [motif, setMotif] = useState('');
  const view = shares.data;

  const run = async (fn: () => Promise<unknown>, done?: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      shares.reload();
      if (done) toast.success(done);
      return true;
    } catch (e) {
      setError(toApiError(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  const share = (account: string, to: Level | 'none') => call('access.shareProject', { projectId, accountId: account, level: to });
  const owner = view?.shares.find((s) => s.level === 'owner');
  const eligible = view ? [...view.shares.filter((s) => s.level !== 'owner' && s.active).map((s) => ({ accountId: s.accountId, name: s.name })), ...view.candidates].sort((a, b) => a.name.localeCompare(b.name, 'fr')) : [];

  return (
    <div className="access" data-sharing="gestion">
      <h2>Partage du projet</h2>
      <p className="muted">
        Chaque personne a un accès en <strong>Lecture</strong> (voir tout le projet) ou en <strong>Modification</strong> (tout le projet, sauf la liste des accès et le
        propriétaire). Le propriétaire gère cette liste.
      </p>
      <ErrorBanner error={shares.error ?? error} />
      {shares.loading && !view && <Spinner />}
      {view && (
        <>
          <p data-sharing="proprietaire">
            Propriétaire : <strong>{owner ? owner.name : 'aucun'}</strong>
            {owner && !owner.active ? ' (compte désactivé)' : ''}
          </p>
          {view.managerReaders.length > 0 && (
            <p className="small muted" data-sharing="n-plus-un">
              Lecture seule par la hiérarchie (rien à gérer ici) :{' '}
              {view.managerReaders.map((r) => `${r.name} (équipe de ${r.viaName})`).join(', ')}.
            </p>
          )}
          <div className="table-wrap">
            <table className="table" aria-label="Accès au projet">
              <thead>
                <tr>
                  <th>Personne</th>
                  <th>Accès</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {view.shares.map((s) => (
                  <tr key={s.accountId} data-account={s.name}>
                    <td>
                      <strong>{s.name}</strong> {!s.active && <Badge tone="muted">désactivé</Badge>}
                    </td>
                    <td>
                      {s.level === 'owner' ? (
                        <Badge tone="success">{LEVEL_LABELS.owner}</Badge>
                      ) : (
                        <select
                          aria-label={`Accès de ${s.name}`}
                          value={s.level}
                          disabled={busy}
                          onChange={(e) => run(() => share(s.accountId, e.target.value as Level), `Accès de ${s.name} changé`)}
                        >
                          {(['read', 'write'] as const).map((l) => (
                            <option key={l} value={l}>
                              {LEVEL_LABELS[l as ProjectAccessLevel]}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="access-actions">
                      {s.level !== 'owner' && (
                        <Button size="sm" variant="danger" disabled={busy} onClick={() => run(() => share(s.accountId, 'none'), `Accès de ${s.name} retiré`)} aria-label={`Retirer l’accès de ${s.name}`}>
                          Retirer
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="access-spaced">Donner accès</h3>
          {view.candidates.length === 0 ? (
            <p className="muted">Toutes les personnes de l’espace ont déjà accès à ce projet.</p>
          ) : (
            <div className="access-row">
              <FormField label="Personne" htmlFor={`${id}-who`}>
                <select id={`${id}-who`} value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                  <option value="">— choisir —</option>
                  {view.candidates.map((c) => (
                    <option key={c.accountId} value={c.accountId}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Accès" htmlFor={`${id}-level`}>
                <select id={`${id}-level`} value={level} onChange={(e) => setLevel(e.target.value as Level)}>
                  <option value="read">{LEVEL_LABELS.read}</option>
                  <option value="write">{LEVEL_LABELS.write}</option>
                </select>
              </FormField>
              <Button
                variant="primary"
                disabled={busy || !accountId}
                onClick={async () => {
                  const name = view.candidates.find((c) => c.accountId === accountId)?.name ?? '';
                  if (await run(() => share(accountId, level), `${name} a maintenant accès au projet`)) setAccountId('');
                }}
              >
                Donner accès
              </Button>
            </div>
          )}

          <h3 className="access-spaced">Changer le propriétaire</h3>
          <p className="small muted">
            Un projet a toujours un propriétaire. Les projets créés avant le passage de l’espace en équipe ont pour propriétaire le compte administrateur : changez-le ici si
            besoin. Le motif est conservé au Journal.
          </p>
          <div className="access-row">
            <FormField label="Nouveau propriétaire" htmlFor={`${id}-owner`}>
              <select id={`${id}-owner`} value={newOwner} onChange={(e) => setNewOwner(e.target.value)}>
                <option value="">— choisir —</option>
                {eligible.map((c) => (
                  <option key={c.accountId} value={c.accountId}>
                    {c.name}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="L’ancien propriétaire garde" htmlFor={`${id}-former`}>
              <select id={`${id}-former`} value={former} onChange={(e) => setFormer(e.target.value as Former)}>
                {(['read', 'write', 'none'] as const).map((f) => (
                  <option key={f} value={f}>
                    {FORMER_LABELS[f]}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Motif" htmlFor={`${id}-motif`} required>
              <input id={`${id}-motif`} value={motif} onChange={(e) => setMotif(e.target.value)} />
            </FormField>
            <Button
              variant="primary"
              disabled={busy || !newOwner || !motif.trim()}
              onClick={async () => {
                const name = eligible.find((c) => c.accountId === newOwner)?.name ?? '';
                if (await run(() => call('access.transferProjectOwner', { projectId, newOwnerId: newOwner, formerAccess: former, motif: motif.trim() }), `${name} est le nouveau propriétaire`)) {
                  setNewOwner('');
                  setMotif('');
                }
              }}
            >
              Changer le propriétaire
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
