/** Point de départ d'un organigramme (D-724) : des personnes de la liste, leur fonction et leur responsable, ou un tableau collé d'un tableur. */
import { useState } from 'react';
import { peopleFromTable, samePerson, type OrgPerson } from '../../../core/diagrams';
import { call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { PROFILE_SUFFIX } from '../../components/profile-text';
import { Button, FormField } from '../../components/ui';

const names = (list: readonly string[]) => `${list.slice(0, 5).join(', ')}${list.length > 5 ? ` et ${list.length - 5} de plus` : ''}`;

export function OrgChartStart({ rows, onChange }: { rows: readonly OrgPerson[]; onChange: (rows: OrgPerson[]) => void }) {
  const people = useQuery(() => call('people.list', undefined), []).data?.people ?? [];
  const [pasted, setPasted] = useState('');
  const [said, setSaid] = useState('');
  // Une personne choisie hors de la liste vient d'un tableau collé : elle se montre après les autres.
  const listed = people.map((p) => p.name).filter((name, k, all) => all.findIndex((n) => samePerson(n, name)) === k);
  const shown = [...listed, ...rows.filter((r) => !people.some((p) => samePerson(p.name, r.name))).map((r) => r.name)];
  const rowOf = (name: string) => rows.find((r) => samePerson(r.name, name));
  const change = (name: string, patch: Partial<OrgPerson>) => onChange(rows.map((r) => (samePerson(r.name, name) ? { ...r, ...patch } : r)));
  const toggle = (name: string, on: boolean) =>
    onChange(on ? [...rows, { name, job: '', manager: '' }] : rows.filter((r) => !samePerson(r.name, name)).map((r) => (samePerson(r.manager, name) ? { ...r, manager: '' } : r)));
  const take = () => {
    try {
      const table = peopleFromTable(pasted);
      if (table.people.length === 0) return setSaid('Aucun nom trouvé dans ce tableau.');
      onChange(table.people);
      setPasted('');
      setSaid(
        [
          `${table.people.length} personne${table.people.length > 1 ? 's' : ''} reprise${table.people.length > 1 ? 's' : ''}.`,
          table.added.length > 0 ? `Sans ligne à leur nom, placés en haut : ${names(table.added)}.` : '',
          table.selfManaged.length > 0 ? `Notés comme leur propre responsable, placés en haut : ${names(table.selfManaged)}.` : '',
          table.doubled.length > 0 ? `Écrits deux fois, première ligne gardée : ${names(table.doubled)}.` : '',
        ]
          .filter(Boolean)
          .join(' '),
      );
    } catch (e) {
      setSaid(toApiError(e).message);
    }
  };

  return (
    <fieldset className="form-field diagrams-people" data-testid="diagram-orgchart-start">
      <legend>Personnes</legend>
      {shown.length === 0 ? (
        <p className="muted small">La liste des personnes est vide. Collez un tableau, ou ajoutez les personnes sur le dessin.</p>
      ) : (
        <div className="diagrams-people-list">
          <table>
            <caption className="sr-only">Personnes de l’organigramme</caption>
            <thead>
              <tr>
                <th scope="col">Nom</th>
                <th scope="col">Fonction</th>
                <th scope="col">Responsable</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((name) => {
                const row = rowOf(name);
                return (
                  <tr key={name}>
                    <td>
                      <label>
                        <input type="checkbox" checked={row !== undefined} onChange={(e) => toggle(name, e.target.checked)} /> {name}
                        {people.some((p) => p.profile && samePerson(p.name, name)) && ` ${PROFILE_SUFFIX}`}
                      </label>
                    </td>
                    <td>{row && <input aria-label={`Fonction de ${name}`} value={row.job} maxLength={300} onChange={(e) => change(name, { job: e.target.value })} />}</td>
                    <td>
                      {row && (
                        <select aria-label={`Responsable de ${name}`} value={rows.find((r) => samePerson(r.name, row.manager))?.name ?? ''} onChange={(e) => change(name, { manager: e.target.value })}>
                          <option value="">Aucun (en haut)</option>
                          {rows
                            .filter((r) => r !== row)
                            .map((r) => (
                              <option key={r.name} value={r.name}>
                                {r.name}
                              </option>
                            ))}
                        </select>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <details>
        <summary>Coller un tableau</summary>
        <FormField label="Tableau copié d’Excel" htmlFor="diagrams-people-paste" hint="Trois colonnes : nom, fonction, responsable. Il remplace les personnes cochées.">
          <textarea id="diagrams-people-paste" rows={5} value={pasted} onChange={(e) => setPasted(e.target.value)} />
        </FormField>
        <Button size="sm" onClick={take} disabled={pasted.trim() === ''} data-testid="diagram-people-take">
          Reprendre ce tableau
        </Button>
      </details>
      <p className="small" role="status" aria-live="polite">
        {said}
      </p>
    </fieldset>
  );
}
