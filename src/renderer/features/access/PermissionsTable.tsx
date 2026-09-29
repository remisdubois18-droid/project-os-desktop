/** Aperçu des permissions effectives (UC-36) : décision par capacité et « pourquoi » (attribution, rôle, portée). */
import { useMemo, useState } from 'react';
import type { EffectiveCapability, EffectivePermissions } from '../../../core/contracts/api/access';
import { ACCESS_GROUPS, NATURE_LABELS, groupLabel } from '../../../core/access';
import { Badge, FormField } from '../../components/ui';

const ACCESS_DECISION_LABELS: Record<EffectiveCapability['decision'], string> = {
  always: 'toujours permise',
  granted: 'accordée',
  partial: 'accordée ailleurs ou sous condition',
  denied: 'refusée',
};
const DECISION_TONES: Record<EffectiveCapability['decision'], string> = { always: 'neutral', granted: 'success', partial: 'warning', denied: 'danger' };

type Filter = 'all' | 'granted' | 'denied';

export function PermissionsTable({ data, idPrefix }: { data: EffectivePermissions; idPrefix: string }) {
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
        {data.target.kind === 'workspace' ? 'tout l’espace' : `projet « ${data.target.projectName} »`} : {data.counts.granted} accordée(s), {data.counts.partial}{' '}
        accordée(s) ailleurs ou sous condition, {data.counts.denied} refusée(s), {data.counts.always} toujours permise(s).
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
