/**
 * Conflits de synchronisation de ce poste (C4, ADR-K9) : écritures du compte choisi que le point n'a pas pu appliquer
 * telles quelles, et écarts de références. Pour chacun : sorte, cause, champs (base, sa valeur, celle du point) et
 * arbitrage (« garder la mienne », « garder celle du point », « saisir », « prendre acte »). Selon le cas, la valeur de
 * ce poste y reste jusqu'à l'arbitrage (modification refusée au point), ou celle du point y est déjà reçue.
 */
import { useState } from 'react';
import type { SyncConflict } from '../../../core/contracts/api/sync';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, formatDateTime } from '../../components/ui';

const CHOICE_LABELS = { mine: 'Garder la mienne', theirs: 'Garder celle du point', manual: 'Saisir…', acknowledge: 'Prendre acte (reste sur ce poste, non synchronisée)' } as const;

/** Valeur présentée (texte, liste, valeur absente). */
const STATUS_LABELS: Record<string, string> = { pending: 'en attente', accepted: 'acceptée', rejected: 'rejetée' };

function shown(v: unknown, key?: string): string {
  if (key === 'status' && typeof v === 'string') return STATUS_LABELS[v] ?? v;
  if (v === null || v === undefined || v === '') return '(vide)';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'oui' : 'non';
  return JSON.stringify(v);
}

/** Libellé d'un choix, selon le conflit (MC15-K-5) : la décision de l'équipe est déjà appliquée ici pour une décision de proposition. */
function choiceLabel(c: SyncConflict, choice: SyncConflict['choices'][number]): string {
  if (choice === 'manual') return 'Enregistrer la valeur choisie';
  if (choice === 'acknowledge' && c.kind === 'proposal-decision') return 'Prendre acte : la décision de l’équipe est appliquée ici';
  if (c.fields.some((f) => f.key === 'exists')) {
    if (choice === 'theirs') return 'Retirer l’objet de ce poste (absent du point)';
    if (choice === 'acknowledge') return 'Prendre acte (écart gardé sur ce poste)';
  }
  return CHOICE_LABELS[choice];
}

/** Clé présentée : `fields.priorite` → « priorite », `title` → « titre ». */
function keyLabel(key: string): string {
  if (key === 'title') return 'titre';
  if (key === 'phase') return 'phase';
  if (key === 'state') return 'statut';
  if (key === 'deleted') return 'supprimé';
  if (key === 'ref') return 'référence';
  if (key === 'code') return 'code du projet';
  if (key === 'status') return 'décision de la proposition';
  if (key === 'exists') return 'objet présent';
  return key.startsWith('fields.') ? key.slice('fields.'.length) : key;
}

export function ConflictsSection({ run, busy, version }: { run: (fn: () => Promise<unknown>) => Promise<boolean>; busy: boolean; version: number }) {
  const conflicts = useQuery(() => call('sync.conflicts'), [version]);
  const [editing, setEditing] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const resolve = (c: SyncConflict, choice: 'mine' | 'theirs' | 'manual' | 'acknowledge') =>
    run(async () => {
      const manual: Record<string, unknown> = {};
      if (choice === 'manual') for (const f of c.fields) manual[f.key] = values[f.key] ?? '';
      await call('sync.resolveConflict', { id: c.id, choice, ...(choice === 'manual' ? { values: manual } : {}) });
      setEditing(null);
      setValues({});
      conflicts.reload();
    });
  const list = conflicts.data ?? [];
  return (
    <section className="card" aria-label="Conflits de synchronisation">
      <h2>Conflits de synchronisation</h2>
      {list.length === 0 ? (
        <p className="muted">Aucun conflit à arbitrer pour le compte choisi sur ce poste.</p>
      ) : (
        <>
          <p className="banner banner-warning" role="status">
            {list.length} conflit(s) à arbitrer. Sur ce poste, chaque champ garde la valeur indiquée dans la colonne « La vôtre » (votre modification refusée
            par le point y reste jusqu’à l’arbitrage) ou a déjà reçu celle du point ; « Garder celle du point » l’aligne ici, « Garder la mienne » envoie votre
            valeur à la prochaine synchronisation (les deux valeurs restent dans l’historique).
          </p>
          {list.map((c) => (
            <article key={c.id} className="card" aria-label={`Conflit : ${c.kindLabel}`} data-testid="sync-conflict">
              <h3>{c.kindLabel}</h3>
              <p className="small">{c.message}</p>
              <p className="small muted">Constaté le {formatDateTime(c.detectedAt)}</p>
              {c.fields.length > 0 && (
                <div className="table-wrap">
                  <table className="table" aria-label="Valeurs en conflit">
                    <thead>
                      <tr>
                        <th>Champ</th>
                        <th>Avant</th>
                        <th>La vôtre</th>
                        <th>Au point</th>
                        {editing === c.id && <th>Valeur choisie</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {c.fields.map((f) => (
                        <tr key={f.key}>
                          <td>{keyLabel(f.key)}</td>
                          <td>{shown(f.base, f.key)}</td>
                          <td>{shown(f.mine, f.key)}</td>
                          <td>{shown(f.theirs, f.key)}</td>
                          {editing === c.id && (
                            <td>
                              <input
                                aria-label={`Valeur choisie pour ${keyLabel(f.key)}`}
                                value={values[f.key] ?? (typeof f.mine === 'string' ? f.mine : '')}
                                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                              />
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div className="actions">
                {c.choices.map((choice) =>
                  choice === 'manual' && editing !== c.id ? (
                    <Button key={choice} disabled={busy} onClick={() => setEditing(c.id)}>
                      {CHOICE_LABELS.manual}
                    </Button>
                  ) : (
                    <Button key={choice} variant={choice === 'theirs' ? 'primary' : undefined} disabled={busy} onClick={() => void resolve(c, choice)}>
                      {choiceLabel(c, choice)}
                    </Button>
                  ),
                )}
              </div>
            </article>
          ))}
        </>
      )}
    </section>
  );
}
