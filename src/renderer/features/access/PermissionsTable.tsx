/** Aperçu des permissions effectives (UC-36) : décision par capacité et « pourquoi » (attribution, rôle, portée). */
import { useMemo, useState } from 'react';
import type { EffectiveCapability, EffectivePermissions, ProjectReach } from '../../../core/contracts/api/access';
import type { GuestMeetingSummary } from '../../../core/contracts/api/meetings';
import { ACCESS_GROUPS, NATURE_LABELS, groupLabel } from '../../../core/access';
import { formatDateFr } from '../../../core/domain/dates';
import { plural } from '../../components/text';
import { Badge, FormField } from '../../components/ui';

const ACCESS_DECISION_LABELS: Record<EffectiveCapability['decision'], string> = {
  always: 'toujours permise',
  granted: 'accordée',
  partial: 'accordée ailleurs ou sous condition',
  denied: 'refusée',
};
const DECISION_TONES: Record<EffectiveCapability['decision'], string> = { always: 'neutral', granted: 'success', partial: 'warning', denied: 'danger' };

/**
 * Ce que le poste du compte recevra d'un projet à la synchronisation (R-48, lot L3). « Partie en lecture seule » :
 * seuls les éléments lisibles par le compte, et les écritures qu'il y détient ne passent pas d'un poste à l'autre.
 * « Invité » : seules les réunions où le compte est invité, en lecture seule — celles déjà remises à ce poste sont
 * listées sous « Réunions où ce compte est invité » (lot L3.4, `meetings.listInvited` — compte courant seulement).
 */
const REACH_LABELS: Record<ProjectReach, string> = {
  entire: 'Projet entier',
  partial: 'Partie en lecture seule',
  guest: 'Invité : lecture seule',
  none: 'Rien',
};
const REACH_TONES: Record<ProjectReach, string> = { entire: 'success', partial: 'warning', guest: 'info', none: 'muted' };

type Filter = 'all' | 'granted' | 'denied';

/**
 * `invited` : copies de réunion reçues par ce poste où le **compte courant** est invité (`meetings.listInvited`,
 * toujours permise) — n'est fourni que pour l'aperçu du compte courant (« Mes permissions ») : l'aperçu d'un autre
 * compte (« Aperçu des permissions ») ne peut pas la lister, la donnée n'existe que pour le compte courant.
 */
export function PermissionsTable({ data, idPrefix, invited }: { data: EffectivePermissions; idPrefix: string; invited?: GuestMeetingSummary[] }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [text, setText] = useState('');
  const rows = useMemo(() => {
    const q = text.trim().toLowerCase();
    return data.capabilities.filter((c) => {
      if (filter === 'granted' && !['granted', 'always', 'partial'].includes(c.decision)) return false;
      if (filter === 'denied' && c.decision !== 'denied') return false;
      return !q || c.label.toLowerCase().includes(q) || c.method.toLowerCase().includes(q);
    });
  }, [data, filter, text]);
  const order = (g: string) => {
    const i = ACCESS_GROUPS.findIndex((x) => x.key === g);
    return i < 0 ? ACCESS_GROUPS.length : i;
  };
  const groups = [...new Set(rows.map((r) => r.group))].sort((a, b) => order(a) - order(b));
  return (
    <div className="access-effective">
      <p className="muted">
        {data.account ? `Compte « ${data.account.name} »${data.account.active ? '' : ' (désactivé)'}` : 'Aucun compte'} —{' '}
        {data.target.kind === 'workspace' ? 'tout l’espace' : `projet « ${data.target.projectName} »`} : {plural(data.counts.granted, 'accordée', 'accordées')},{' '}
        {plural(data.counts.partial, 'accordée', 'accordées')} ailleurs ou sous condition, {plural(data.counts.denied, 'refusée', 'refusées')},{' '}
        {plural(data.counts.always, 'toujours permise', 'toujours permises')}.
      </p>
      {data.consequences.length > 0 && (
        <div className="access-consequences" role="note" aria-label="Conséquences pour ce compte">
          <strong>Conséquences pour ce compte</strong>
          <ul className="small">
            {data.consequences.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}
      {data.reach.length > 0 && (
        <div className="access-reach" aria-label="Reçu par le poste">
          <strong>Reçu par le poste de ce compte à la synchronisation</strong>
          <div className="table-wrap">
            <table className="table" aria-label="Réception par projet">
              <thead>
                <tr>
                  <th>Projet</th>
                  <th>Reçu</th>
                </tr>
              </thead>
              <tbody>
                {data.reach.map((r, i) => (
                  <tr key={r.projectId ?? `masked-${i}`}>
                    <td>{r.projectName}</td>
                    <td>
                      <Badge tone={REACH_TONES[r.reach]}>{REACH_LABELS[r.reach]}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="small muted">
            « Partie en lecture seule » : seuls les éléments que le compte peut lire ; les écritures qu’il y détient ne passent pas d’un poste à l’autre. « Invité » :
            seules les réunions où le compte est invité, en lecture seule.
          </p>
        </div>
      )}
      {invited !== undefined && (
        <div className="access-invited" role="note" aria-label="Réunions où ce compte est invité">
          <strong>Réunions où ce compte est invité</strong>
          {invited.length === 0 ? (
            <p className="small muted">Aucune copie de réunion reçue sur ce poste.</p>
          ) : (
            <>
              <ul className="access-invited-list">
                {invited.map((m) => (
                  <li key={m.meetingId}>
                    <strong>{m.title}</strong>
                    <span className="small muted">
                      {' — '}
                      {m.meetingTypeLabel}, {m.date ? formatDateFr(m.date) : 'sans date'}, projet « {m.projectName} »
                    </span>
                  </li>
                ))}
              </ul>
              <p className="small muted">Copies remises à ce poste à la synchronisation, en lecture seule.</p>
            </>
          )}
        </div>
      )}
      {data.notices.length > 0 && (
        <details className="access-notices">
          <summary>Règles et limites du contrôle des droits</summary>
          <ul className="small">
            {data.notices.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </details>
      )}
      <div className="access-filters">
        <FormField label="Afficher" htmlFor={`${idPrefix}-filter`}>
          <select id={`${idPrefix}-filter`} value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
            <option value="all">Toutes les capacités</option>
            <option value="granted">Accordées</option>
            <option value="denied">Refusées</option>
          </select>
        </FormField>
        <FormField label="Rechercher" htmlFor={`${idPrefix}-search`}>
          <input id={`${idPrefix}-search`} value={text} onChange={(e) => setText(e.target.value)} placeholder="ex. créer un objet, items.create" />
        </FormField>
      </div>
      <div className="table-wrap">
        <table className="table" aria-label="Permissions effectives">
          <thead>
            <tr>
              <th>Capacité</th>
              <th>Nature</th>
              <th>Décision</th>
              <th>Pourquoi</th>
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g}>
              <tr className="access-group-row">
                <th colSpan={4}>{groupLabel(g)}</th>
              </tr>
              {rows
                .filter((r) => r.group === g)
                .map((c) => (
                  <tr key={c.method} data-method={c.method}>
                    <td>
                      {c.label}
                      <div className="small muted">{c.method}</div>
                    </td>
                    <td>{NATURE_LABELS[c.nature]}</td>
                    <td>
                      <Badge tone={DECISION_TONES[c.decision]}>{ACCESS_DECISION_LABELS[c.decision]}</Badge>
                    </td>
                    <td className="small">{c.explanation}</td>
                  </tr>
                ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  );
}
