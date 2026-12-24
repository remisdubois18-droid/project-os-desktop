/**
 * Chantier BAO-12 — matrice RACI d'un projet. Lignes : les activités (types choisis par la méthode) ; colonnes : les parties
 * prenantes ; une lettre = un lien du noyau (`links.create` / `links.delete`, tels quels). Calcul par la règle pure
 * `computeRaciMatrix` sur `ctx.items` : un lien vers un élément supprimé n'est pas montré.
 *
 * Un projet en lecture seule n'offre aucune écriture.
 * Écriture (`applyRaciChange`) : un changement à la fois, chacun relisant d'abord les liens ; la nouvelle lettre est créée
 * **puis** l'ancienne retirée ; après un échec, l'écran relit et montre l'état réel (deux lettres peuvent rester : « à
 * corriger »).
 * Une même lettre portée par deux liens (le même lien créé sur deux postes) est dite « en double », avec le geste qui retire
 * le lien en trop.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeNotice, Link } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { itemReadOnlyReason, itemWritable, typesWritable } from '../../../core/domain/project-writable';
import { RACI_LABELS, RACI_LETTERS, computeRaciMatrix, isRaciKind, type RaciCell, type RaciLetter, type RaciScope, type StakeholdersConfig } from '../../../core/stakeholders';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { ErrorBanner, FormField, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { applyRaciChange } from './raci-write';

/** Pourquoi la matrice ne se modifie pas ; `null` : elle se modifie. Une lettre demande d'écrire l'activité et la partie prenante. */
export function raciReadOnlyReason(project: ProjectContext['project'], def: MethodDefinition, config: Pick<StakeholdersConfig, 'raci' | 'types'>): string | null {
  const refused = [config.raci?.activityTypes ?? [], config.types.map((t) => t.typeKey)].find((keys) => !typesWritable(project, def, keys));
  return refused ? itemReadOnlyReason(project, def, refused[0] ?? '') : null;
}

interface Loaded {
  links: Link[];
}

function lettersText(cell: RaciCell): string {
  return cell.letters.map((l) => l.letter).join(', ');
}

/**
 * Liste d'une case. Elle n'est jamais désactivée pendant une écriture (elle perdrait le focus du clavier) : la valeur choisie
 * est montrée tout de suite (`pending`), puis l'écran relit l'état réel.
 */
function CellControl({
  cell,
  label,
  pending,
  onChange,
  onLeave,
}: {
  cell: RaciCell;
  label: string;
  pending: RaciLetter | '' | undefined;
  onChange: (target: RaciLetter | null) => void;
  /** La liste perd le focus : le choix en attente est écrit tout de suite. */
  onLeave: () => void;
}) {
  const current = cell.letters.length === 1 ? cell.letters[0]!.letter : '';
  const shown = cell.conflict ? 'conflict' : current;
  const value = pending ?? shown;
  return (
    <select
      className="stk-raci-select"
      aria-label={label}
      value={value}
      onBlur={onLeave}
      onChange={(e) => {
        const v = e.target.value;
        // « Retirer le doublon » : garder la lettre déjà là ; le plan ne retire que le lien en trop.
        if (v === 'dedupe' && current !== '') return onChange(current);
        if (v === 'conflict' || v === value) return;
        onChange(v === '' ? null : (v as RaciLetter));
      }}
    >
      {cell.conflict ? (
        <>
          <option value="conflict">À corriger : {lettersText(cell)}</option>
          {cell.letters.map((l) => (
            <option key={l.letter} value={l.letter}>
              Garder {l.letter} seulement
            </option>
          ))}
          <option value="">Tout retirer</option>
        </>
      ) : (
        <>
          <option value="">—</option>
          {RACI_LETTERS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
          {current !== '' && cell.duplicates > 0 && <option value="dedupe">Retirer le doublon de {current}</option>}
        </>
      )}
    </select>
  );
}

const cellKey = (cell: { stakeholderId: string; activityId: string }) => `${cell.stakeholderId}|${cell.activityId}`;

/** Répit avant d'écrire le choix d'une case : au clavier, les lettres survolées par les flèches ne sont pas écrites. */
const WRITE_DELAY_MS = 600;

export function RaciMatrixView({ ctx, config }: { ctx: ProjectContext; config: StakeholdersConfig }) {
  const projectId = ctx.project.id;
  const def = ctx.method.definition;
  const items = ctx.items;
  const [scope, setScope] = useState<RaciScope>('open');
  const [failure, setFailure] = useState<string | null>(null);
  /** Valeurs choisies en attente d'écriture, par case : montrées tout de suite, effacées quand l'écran a relu l'état réel. */
  const [pending, setPending] = useState<Record<string, RaciLetter | ''>>({});
  const queue = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef(0);
  /** Dernier choix de chaque case, pas encore écrit : au clavier, chaque flèche change la liste ; seule la dernière valeur compte. */
  const targets = useRef(new Map<string, { cell: RaciCell; target: RaciLetter | null }>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  /** Éléments du projet au moment d'écrire (pas ceux du moment du choix) : une activité supprimée entre-temps est vue. */
  const latestItems = useRef(items);
  latestItems.current = items;
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId);
  const q = useQuery<Loaded>(
    async () => ({ links: await call('links.list', { projectId }) }),
    [projectId],
    concerns,
  );
  const reload = q.reload;
  useEffect(() => {
    if (waiting.current === 0 && targets.current.size === 0) setPending({});
  }, [q.data]);

  /**
   * Écrit le dernier choix d'une case. Les écritures passent **une par une** (file) ; chacune est faite par `applyRaciChange`
   * (liens relus, case cherchée dans les éléments du moment). Ce qui n'a pas été fait
   * est dit, et l'écran relit.
   */
  const flush = useCallback(
    (key: string) => {
      const timer = timers.current.get(key);
      if (timer !== undefined) clearTimeout(timer);
      timers.current.delete(key);
      const entry = targets.current.get(key);
      if (!entry) return;
      targets.current.delete(key);
      const { cell, target } = entry;
      waiting.current++;
      queue.current = queue.current.then(async () => {
        try {
          const result = await applyRaciChange({ projectId, def, config, items: latestItems.current, cell, target });
          if (result.failure) setFailure(result.failure);
        } finally {
          waiting.current--;
          if (waiting.current === 0) reload();
        }
      });
    },
    [projectId, def, config, reload],
  );

  /** Choix d'une lettre : montré tout de suite, écrit après un court répit (ou dès que la liste perd le focus). */
  const change = useCallback(
    (cell: RaciCell, target: RaciLetter | null) => {
      const key = cellKey(cell);
      setPending((p) => ({ ...p, [key]: target ?? '' }));
      setFailure(null);
      targets.current.set(key, { cell, target });
      const previous = timers.current.get(key);
      if (previous !== undefined) clearTimeout(previous);
      timers.current.set(key, setTimeout(() => flush(key), WRITE_DELAY_MS));
    },
    [flush],
  );
  // Écran quitté : les choix en attente sont écrits, jamais perdus en silence.
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => [...targets.current.keys()].forEach((key) => flushRef.current(key)), []);

  if (q.error) return <ErrorBanner error={q.error} title="Impossible de lire la matrice RACI." />;
  if (!q.data) return <Spinner />;
  const { links } = q.data;
  const activityLabels = (config.raci?.activityTypes ?? []).map((k) => def.objectTypes.find((t) => t.key === k)?.pluralLabel ?? k).join(', ');

  const matrix = computeRaciMatrix(def, config, ctx.items, links.filter((l) => isRaciKind(l.kind)), { scope });
  const readOnly = raciReadOnlyReason(ctx.project, def, config);
  const writable = readOnly === null;
  const typeOf = new Map(ctx.items.map((i) => [i.id, i.typeKey]));
  const mayWrite = (id: string): boolean => itemWritable(ctx.project, def, typeOf.get(id) ?? '');

  return (
    <section className="stk-block" aria-labelledby="stk-raci-title" data-stk="raci">
      <h2 id="stk-raci-title">Matrice RACI</h2>
      <div className="stk-toolbar">
        <FormField label="Activités" htmlFor="stk-raci-scope" hint={matrix.hiddenClosed > 0 ? `${plural(matrix.hiddenClosed, 'activité terminée ou annulée', 'activités terminées ou annulées')} non montrée${matrix.hiddenClosed > 1 ? 's' : ''}.` : undefined}>
          <select id="stk-raci-scope" value={scope} onChange={(e) => setScope(e.target.value as RaciScope)}>
            <option value="open">Activités ouvertes</option>
            <option value="all">Toutes (y compris terminées et annulées)</option>
          </select>
        </FormField>
      </div>
      <p className="small" data-stk="raci-legende">
        {RACI_LETTERS.map((l) => `${l} = ${RACI_LABELS[l]}`).join(' ; ')}. Une lettre par case. Lignes : {activityLabels}.
      </p>
      {!writable && (
        <p className="small muted" role="status" data-stk="raci-lecture">
          La matrice ne peut pas être modifiée. {readOnly}
        </p>
      )}
      {failure && (
        <p className="banner banner-error" role="alert" data-stk="raci-echec">
          {failure}
        </p>
      )}
      {matrix.conflicts > 0 && (
        <p className="banner banner-warning" role="status" data-stk="raci-conflits">
          <strong>À corriger : {plural(matrix.conflicts, 'case porte', 'cases portent')} plusieurs lettres.</strong> Cela arrive quand deux postes ont rempli la même
          case, ou quand un changement s’est arrêté en chemin. Choisissez la lettre à garder.
        </p>
      )}
      {matrix.duplicates > 0 && (
        <p className="banner banner-warning" role="status" data-stk="raci-doublons">
          <strong>À corriger : {plural(matrix.duplicates, 'case porte', 'cases portent')} deux fois la même lettre.</strong> Cela arrive quand deux postes ont posé la
          même lettre chacun de leur côté. {writable ? 'Dans la case « en double », choisissez « Retirer le doublon ».' : ''}
        </p>
      )}
      {matrix.columns.length === 0 ? (
        <p className="muted small">Aucune partie prenante : ajoutez-en dans « Registre et carte ».</p>
      ) : matrix.rows.length === 0 ? (
        <p className="muted small">Aucune activité à montrer ({activityLabels}).</p>
      ) : (
        <div className="table-wrap">
          <table className="table stk-raci">
            <caption className="sr-only">Matrice RACI : une ligne par activité, une colonne par partie prenante, une lettre R, A, C ou I par case.</caption>
            <thead>
              <tr>
                <th scope="col">Activité</th>
                {matrix.columns.map((c) => (
                  <th scope="col" key={c.id}>
                    <button type="button" className="link-button" aria-label={`${c.title} (${c.ref}) — ouvrir la fiche`} onClick={() => ctx.openItem(c.id)}>
                      {c.title}
                    </button>
                  </th>
                ))}
                <th scope="col">À vérifier</th>
              </tr>
            </thead>
            <tbody>
              {matrix.rows.map((r) => (
                <tr key={r.activity.id} data-item-ref={r.activity.ref}>
                  <th scope="row">
                    <span className="ref">{r.activity.ref}</span>{' '}
                    <button type="button" className="link-button" aria-label={`${r.activity.title} (${r.activity.ref}) — ouvrir la fiche`} onClick={() => ctx.openItem(r.activity.id)}>
                      {r.activity.title}
                    </button>
                  </th>
                  {r.cells.map((cell, i) => {
                    const column = matrix.columns[i]!;
                    return (
                      <td key={cell.stakeholderId} data-stakeholder={column.ref} data-letters={cell.letters.map((l) => l.letter).join('')} data-duplicates={cell.duplicates} className={cell.conflict || cell.duplicates > 0 ? 'stk-raci-conflict' : undefined}>
                        {writable && mayWrite(r.activity.id) && mayWrite(column.id) ? (
                          <CellControl cell={cell} label={`${r.activity.title} — ${column.title}`} pending={pending[cellKey(cell)]} onChange={(t) => change(cell, t)} onLeave={() => flush(cellKey(cell))} />
                        ) : cell.letters.length === 0 ? (
                          <span className="muted">
                            <span aria-hidden="true">—</span>
                            <span className="sr-only">aucune lettre</span>
                          </span>
                        ) : (
                          <span>
                            <strong>{lettersText(cell)}</strong>
                            {cell.conflict && <span className="stk-mention">à corriger</span>}
                          </span>
                        )}
                        {cell.duplicates > 0 && (
                          <span className="stk-mention" data-stk="raci-doublon">
                            en double
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td data-stk="raci-avis">{r.empty ? <span className="muted small">Aucune lettre</span> : (r.warning ?? <span className="muted small">—</span>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
