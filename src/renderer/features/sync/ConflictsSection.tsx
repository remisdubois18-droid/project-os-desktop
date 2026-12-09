/**
 * Conflits de synchronisation de ce poste (C4, ADR-K9) : écritures du compte choisi que le point n'a pas pu appliquer
 * telles quelles, et écarts de références. Pour chacun : sorte, cause, champs (base, sa valeur, celle du point) et
 * arbitrage (« garder la mienne », « garder celle du point », « saisir », « prendre acte »). Selon le cas, la valeur de
 * ce poste y reste jusqu'à l'arbitrage (modification refusée au point), ou celle du point y est déjà reçue.
 * Donnée qui n'est pas un objet (tranche T6 : capacité d'une ressource, date d'un jalon, rôle de projet) : la donnée visée
 * est nommée en clair (ressource, unité, période ; projet dans le message), et seuls les choix qui écrivent vraiment sont
 * offerts par le poste (« saisir », nouvelle saisie ordinaire envoyée ; « renvoyer ma saisie » après un droit rendu ;
 * « prendre acte »). Saisie qui prendrait un autre sens au point (clés `context.*` : unité ou période d'une capacité relue
 * dans une méthode du projet migrée sur un autre poste, relecture du tour 2, défaut R7) : dit en clair, jamais saisi ; la
 * nouvelle saisie est faite selon la méthode du projet reçue du point. Unité et période d'une capacité du projet sont
 * relues par la méthode : présentées, jamais saisies.
 */
import { useState } from 'react';
import type { SyncConflict } from '../../../core/contracts/api/sync';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, formatDateTime } from '../../components/ui';
import { plural } from '../../components/text';

const CHOICE_LABELS = { mine: 'Garder la mienne', theirs: 'Garder celle du point', manual: 'Saisir…', acknowledge: 'Prendre acte (reste sur ce poste, non synchronisée)' } as const;

/** Valeur présentée (texte, liste, valeur absente). */
const STATUS_LABELS: Record<string, string> = { pending: 'en attente', accepted: 'acceptée', rejected: 'rejetée' };

/** Période d'une capacité (T6), en clair. */
const PERIOD_LABELS: Record<string, string> = { week: 'semaine', month: 'mois' };

/** Compte associé à un rôle (S1) : présenté par son nom, jamais par son identifiant. */
const isRoleAccount = (key?: string): boolean => !!key && /^roles\..+\.accountId$/.test(key);

function shown(v: unknown, key?: string, accountNames?: ReadonlyMap<string, string>, unknownAccounts?: ReadonlyMap<string, string>): string {
  if (isRoleAccount(key) && typeof v === 'string' && v !== '') return accountNames?.get(v) ?? unknownAccounts?.get(v) ?? 'un compte de l’espace';
  if (key === 'status' && typeof v === 'string') return STATUS_LABELS[v] ?? v;
  if ((key === 'period' || key === 'context.period') && typeof v === 'string') return PERIOD_LABELS[v] ?? v;
  if (v === null || v === undefined || v === '') return '(vide)';
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'oui' : 'non';
  return JSON.stringify(v);
}

/**
 * Comptes que la liste des comptes ne nomme pas (droit « Lister les comptes » absent, QA-14) : distingués sans rien révéler
 * de plus, dans l'ordre « la vôtre », « au point », « avant » ; le compte courant du poste est dit « le vôtre ». Une même
 * valeur garde le même libellé.
 */
function unknownAccountLabels(f: { base: unknown; mine: unknown; theirs: unknown }, names: ReadonlyMap<string, string>, selfId: string | null): Map<string, string> {
  const labels = new Map<string, string>();
  const others = ['un compte de l’espace', 'un autre compte de l’espace', 'un troisième compte de l’espace'];
  let n = 0;
  for (const v of [f.mine, f.theirs, f.base]) {
    if (typeof v !== 'string' || v === '' || names.has(v) || labels.has(v)) continue;
    if (v === selfId) n = Math.max(n, 1);
    labels.set(v, v === selfId ? 'un compte de l’espace (le vôtre)' : others[n++] ?? 'un autre compte de l’espace');
  }
  return labels;
}

/** Les trois valeurs d'une ligne du tableau, en clair. */
export function shownRow(
  f: { key: string; base: unknown; mine: unknown; theirs: unknown },
  names: ReadonlyMap<string, string>,
  selfId: string | null,
): { base: string; mine: string; theirs: string } {
  const unknown = isRoleAccount(f.key) ? unknownAccountLabels(f, names, selfId) : undefined;
  return { base: shown(f.base, f.key, names, unknown), mine: shown(f.mine, f.key, names, unknown), theirs: shown(f.theirs, f.key, names, unknown) };
}

/**
 * Conflit « même champ » d'une donnée qui n'est pas un objet (capacité d'une ressource, date d'un jalon, rôle de projet ;
 * tranche T6) : la valeur du point est appliquée ici à la réception de l'écriture concurrente ; seuls « saisir » (nouvelle
 * saisie ordinaire, envoyée) et « prendre acte » sont offerts.
 */
function isEntityWrite(c: SyncConflict): boolean {
  return c.kind === 'same-field' && c.entityKind !== 'item';
}

/**
 * Clé du contexte de l'écriture (préfixe `context.`) : valeur que le point écrirait autrement que ce poste pour la même
 * saisie (unité d'une capacité relue dans une méthode du projet migrée entre-temps, par exemple) — présentée, jamais saisie.
 */
function isContextField(key: string): boolean {
  return key.startsWith('context.');
}

/** Conflit d'une saisie qui prendrait un autre sens au point (méthode du projet changée sur un autre poste, T6). */
function contextChanged(c: SyncConflict): boolean {
  return isEntityWrite(c) && c.fields.some((f) => isContextField(f.key));
}

/**
 * Valeur saisie de nouveau par « Saisir… » (T6) : jamais une clé du contexte, ni l'unité et la période d'une capacité du
 * projet (relues par la méthode du projet ; le poste ne les accepte pas en saisie, `enterableKeys`).
 */
function isEnterable(c: SyncConflict, key: string): boolean {
  if (isContextField(key)) return false;
  return !(c.entityKind === 'finance_capacity' && (key === 'unit' || key === 'period'));
}

/** Refus « droit retiré » d'une écriture d'une donnée qui n'est pas un objet, renvoyable une fois le droit rendu (T6). */
function resendable(c: SyncConflict): boolean {
  return c.kind === 'right-removed' && c.entityKind !== 'item' && c.choices.includes('mine');
}

/** Identifiant borné par le point (47 caractères, « # », empreinte) : partie lisible suivie de « … ». */
function readable(part: string, entityId: string): string {
  return entityId.length === 64 && /#[0-9a-f]{16}$/.test(entityId) ? `${part.replace(/#[0-9a-f]{0,16}$/, '')}…` : part;
}

/**
 * Donnée visée, en clair, pour une donnée qui n'est pas un objet : ressource (et unité, période) d'une capacité, projet.
 * Le nom du projet et la saisie sont dans le message du conflit. `null` pour un objet du noyau.
 */
function entityLabel(c: Pick<SyncConflict, 'entityKind' | 'entityId' | 'projectId'>): string | null {
  if (c.entityKind === 'item' || !c.entityId) return null;
  if (c.entityKind === 'finance_capacity') {
    const resource = c.projectId && c.entityId.startsWith(`${c.projectId}:`) ? c.entityId.slice(c.projectId.length + 1) : c.entityId;
    return `Capacité de la ressource « ${readable(resource, c.entityId)} » dans le projet`;
  }
  if (c.entityKind === 'portfolio_capacity') {
    const m = /^(.*):([^:]*):(week|month)$/.exec(c.entityId);
    if (!m) return `Capacité partagée « ${readable(c.entityId, c.entityId)} »`;
    return `Capacité partagée de la ressource « ${m[1]} » (${m[2]} par ${m[3] === 'week' ? 'semaine' : 'mois'})`;
  }
  if (c.entityKind === 'meeting') return 'Réunion (notes générales, points de l’ordre du jour)';
  if (c.entityKind === 'project') return 'Projet (jalons, rôles, informations du projet)';
  return `Donnée « ${c.entityKind} »`;
}

/** Valeur proposée dans le champ « Valeur choisie » : celle de ce poste (texte ou nombre), sinon vide. */
function initialValue(v: unknown): string {
  if (typeof v === 'string') return v;
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return '';
}

/** Libellé d'un choix, selon le conflit (MC15-K-5) : la décision de l'équipe est déjà appliquée ici pour une décision de proposition. */
function choiceLabel(c: SyncConflict, choice: SyncConflict['choices'][number]): string {
  if (choice === 'manual') return isEntityWrite(c) ? 'Enregistrer et envoyer la valeur choisie' : 'Enregistrer la valeur choisie';
  if (choice === 'acknowledge' && c.kind === 'proposal-decision') return 'Prendre acte : la décision de l’équipe est appliquée ici';
  if (choice === 'acknowledge' && contextChanged(c)) return 'Prendre acte : ma saisie reste sur ce poste seulement (non synchronisée)';
  if (choice === 'acknowledge' && isEntityWrite(c)) return 'Prendre acte : la valeur du point est gardée';
  if (resendable(c)) {
    if (choice === 'mine') return 'Renvoyer ma saisie au point (droit d’écriture rendu)';
    if (choice === 'acknowledge') return 'Prendre acte : ma saisie reste sur ce poste seulement (non synchronisée)';
  }
  if (c.fields.some((f) => f.key === 'exists')) {
    if (choice === 'theirs') return 'Retirer l’objet de ce poste (absent du point)';
    if (choice === 'acknowledge') return 'Prendre acte (écart gardé sur ce poste)';
  }
  return CHOICE_LABELS[choice];
}

/** Clé présentée : `fields.priorite` → « priorite », `title` → « titre ». */
function keyLabel(key: string, pointTitles?: ReadonlyMap<string, string>): string {
  if (key === 'title') return 'titre';
  if (key === 'phase') return 'phase';
  if (key === 'state') return 'statut';
  if (key === 'deleted') return 'supprimé';
  if (key === 'ref') return 'référence';
  if (key === 'code') return 'code du projet';
  if (key === 'status') return 'décision de la proposition';
  if (key === 'exists') return 'objet présent';
  if (key === 'capacity') return 'capacité';
  if (key === 'unit') return 'unité';
  if (key === 'period') return 'période';
  if (isContextField(key)) return `${keyLabel(key.slice('context.'.length), pointTitles)} (même saisie, au point)`;
  if (key === 'currentPhase') return 'étape en cours';
  if (key === 'generalNotes') return 'notes de la réunion';
  // Point d'ordre du jour : nommé par son titre, jamais par son identifiant (inconnu de cette copie : libellé seul).
  const agenda = /^agenda\.([^.]+)\.(title|notes|uncertain)$/.exec(key);
  if (agenda) {
    const label = { title: 'titre du point', notes: 'notes du point', uncertain: 'point incertain' }[agenda[2] as 'title' | 'notes' | 'uncertain'];
    const title = pointTitles?.get(agenda[1]!);
    return title ? `${label} « ${title} »` : label;
  }
  // Absence datée du titulaire (mandat D-288, j4a) : jamais l'identifiant brut ; les dates sont dans les valeurs montrées à côté.
  const absence = /^absences\.([^.]+)\.[^.]+$/.exec(key);
  if (absence) return `absence du titulaire du rôle « ${absence[1]} »`;
  const roleAccount = /^roles\.(.+)\.accountId$/.exec(key);
  if (roleAccount) return `compte associé au rôle « ${roleAccount[1]} »`;
  const role = /^roles\.(.+)$/.exec(key);
  if (role) return `rôle « ${role[1]} »`;
  const milestone = /^phases\.(.+)\.plannedEnd$/.exec(key);
  if (milestone) return `date prévue du jalon (étape « ${milestone[1]} »)`;
  return key.startsWith('fields.') ? key.slice('fields.'.length) : key;
}

/**
 * Message du point (QA-13) : « Conflit : <clés> modifié aussi sur un autre poste… » (pluriel : « modifiés ») nomme les clés brutes ; elles sont
 * remplacées par les libellés du tableau, seulement quand la liste citée est exactement celle des champs du conflit. Depuis D-267 l'écran
 * rend une forme neutre, sans accord (« changement fait aussi sur un autre poste depuis votre lecture — <libellés> ») ; le texte du point et le
 * journal ne changent pas. Formes anciennes « modifié », « modifiés » et « modifié(s) » (conflits déjà gardés dans un espace) toujours reconnues.
 */
export function conflictMessage(c: Pick<SyncConflict, 'message' | 'fields'>, pointTitles?: ReadonlyMap<string, string>): string {
  const m = /^Conflit : (.+?) modifié(?:s|\(s\))? aussi sur un autre poste( depuis votre lecture)?(.*)$/s.exec(c.message);
  if (!m || m[1] !== c.fields.map((f) => f.key).join(', ')) return c.message;
  return `Conflit : changement fait aussi sur un autre poste${m[2] ?? ''} — ${c.fields.map((f) => keyLabel(f.key, pointTitles)).join(', ')}${m[3]}`;
}

export function ConflictsSection({ run, busy, version }: { run: (fn: () => Promise<unknown>) => Promise<boolean>; busy: boolean; version: number }) {
  const conflicts = useQuery(() => call('sync.conflicts'), [version]);
  const accounts = useQuery(() => call('access.accounts').catch(() => []), [version]);
  const status = useQuery(() => call('access.status').catch(() => null), [version]);
  const selfId = status.data?.currentAccount?.id ?? null;
  const accountNames = new Map((accounts.data ?? []).map((a) => [a.id, a.name] as const));
  // Titres des points d'ordre du jour des réunions en conflit (lus dans la copie de ce poste ; absents : libellé sans titre).
  const pointTitles = useQuery(async () => {
    const titles = new Map<string, string>();
    for (const id of new Set((conflicts.data ?? []).filter((c) => c.entityKind === 'meeting').map((c) => c.entityId))) {
      const detail = await call('meetings.get', { meetingId: id }).catch(() => null);
      for (const point of detail?.agenda ?? []) titles.set(point.id, point.title);
    }
    return titles;
  }, [version, conflicts.data]);
  const [editing, setEditing] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const resolve = (c: SyncConflict, choice: 'mine' | 'theirs' | 'manual' | 'acknowledge') =>
    run(async () => {
      const manual: Record<string, unknown> = {};
      // Valeur envoyée : celle affichée dans le champ (saisie, sinon celle de ce poste) — jamais un vide non vu. Clés du
      // contexte, unité et période d'une capacité : jamais saisies.
      if (choice === 'manual') for (const f of c.fields) if (isEnterable(c, f.key)) manual[f.key] = values[f.key] ?? initialValue(f.mine);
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
            {plural(list.length, 'conflit à arbitrer', 'conflits à arbitrer')}. Sur ce poste, chaque champ garde la valeur indiquée dans la colonne « La vôtre » (votre modification refusée
            par le point y reste jusqu’à l’arbitrage) ou a déjà reçu celle du point ; quand ces choix sont offerts, « Garder celle du point » l’aligne ici,
            « Garder la mienne » envoie votre valeur à la prochaine synchronisation (les deux valeurs restent dans l’historique).
          </p>
          {list.map((c) => (
            <article key={c.id} className="card" aria-label={`Conflit : ${c.kindLabel}`} data-testid="sync-conflict">
              <h3>{c.kindLabel}</h3>
              {entityLabel(c) && (
                <p className="small" data-testid="sync-conflict-entity">
                  <strong>{entityLabel(c)}</strong>
                </p>
              )}
              <p className="small">{conflictMessage(c, pointTitles.data)}</p>
              {isEntityWrite(c) && !contextChanged(c) && (
                <p className="small muted">
                  Donnée qui n’est pas un objet : la valeur du point est appliquée sur ce poste dès la réception de l’écriture concurrente. « Saisir… » enregistre une
                  nouvelle valeur par une saisie ordinaire, envoyée à la prochaine synchronisation (vide : retirer la valeur).
                </p>
              )}
              {contextChanged(c) && (
                <p className="small muted" data-testid="sync-conflict-context">
                  La même saisie aurait au point un autre sens (ligne « même saisie, au point ») : la méthode du projet y a changé depuis votre saisie (unité ou période
                  d’une capacité, par exemple). Rien n’est appliqué au point ; votre saisie reste sur ce poste, non synchronisée, et aucune écriture reçue ne la
                  remplace. « Saisir… » l’enregistre de nouveau selon la méthode du projet reçue du point et l’envoie à la prochaine synchronisation ; « Prendre
                  acte » la laisse sur ce poste seulement.
                </p>
              )}
              {resendable(c) && (
                <p className="small muted">
                  Votre saisie est restée sur ce poste, non synchronisée. Une fois votre droit d’écriture rendu (et reçu ici), « Renvoyer ma saisie » la refait par une
                  saisie ordinaire, envoyée à la prochaine synchronisation ; elle n’est renvoyée que si la valeur de ce poste est encore la vôtre.
                </p>
              )}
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
                      {c.fields.map((f) => {
                        const row = shownRow(f, accountNames, selfId);
                        return (
                        <tr key={f.key}>
                          <td>{keyLabel(f.key, pointTitles.data)}</td>
                          <td>{row.base}</td>
                          <td>{row.mine}</td>
                          <td>{row.theirs}</td>
                          {editing === c.id && (
                            <td>
                              {!isEnterable(c, f.key) ? (
                                <span className="muted">selon la méthode du projet</span>
                              ) : (
                                <input
                                  aria-label={`Valeur choisie pour ${keyLabel(f.key, pointTitles.data)}`}
                                  value={values[f.key] ?? initialValue(f.mine)}
                                  onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                                />
                              )}
                            </td>
                          )}
                        </tr>
                        );
                      })}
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
