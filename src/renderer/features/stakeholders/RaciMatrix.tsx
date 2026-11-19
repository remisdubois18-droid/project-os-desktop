/**
 * Chantier BAO-12 — matrice RACI d'un projet. Lignes : les activités (types choisis par la méthode) ; colonnes : les parties
 * prenantes ; une lettre = un lien du noyau (`links.create` / `links.delete`, tels quels). Calcul par la règle pure
 * `computeRaciMatrix` sur `ctx.items` (éléments que le compte lit) : un lien vers un élément supprimé n'est pas montré.
 *
 * Lecture sans trace : les liens ne sont lus que si le droit est acquis (aucun appel « pour voir »). Avec un droit « selon
 * l'élément » (`partial`), rien n'est lu ni écrit sans un geste explicite, et l'écran le dit : la matrice n'est jamais vide et
 * muette. Cela vaut pour la lecture, pour la création **et pour le retrait** (`raciWriteRights`).
 * Écriture (`applyRaciChange`) : un changement à la fois, chacun relisant d'abord les liens ; la nouvelle lettre est créée
 * **puis** l'ancienne retirée ; après un échec, l'écran relit et montre l'état réel (deux lettres peuvent rester : « à
 * corriger »). Retirer ou changer demande le droit de supprimer un lien, distinct du droit d'en créer : sans lui, seules les
 * cellules vides se remplissent, et l'écran le dit. Tous les appels partent épinglés au compte pour lequel le droit a été lu
 * (`callFor`) : après un changement de compte, le noyau refuse sans rien faire.
 * Une même lettre portée par deux liens (le même lien créé sur deux postes) est dite « en double », avec le geste qui retire
 * le lien en trop.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeNotice, Link } from '../../../core/contracts/entities';
import { projectWritable } from '../../../core/domain/project-writable';
import { RACI_LABELS, RACI_LETTERS, computeRaciMatrix, isRaciKind, raciWriteRights, type RaciCell, type RaciLetter, type RaciScope, type StakeholdersConfig } from '../../../core/stakeholders';
import { callFor, type AccountPin } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { decisionFor, type Decision } from '../../components/permissions';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { applyRaciChange } from './raci-write';

interface Loaded {
  /** `null` : liens non lus (droit absent, ou « selon l'élément » sans geste explicite). */
  links: Link[] | null;
  /** Droits, chacun avec le compte pour lequel il a été décidé : les appels qui en découlent sont épinglés à ce compte. */
  read: Decision;
  create: Decision;
  remove: Decision;
}

function lettersText(cell: RaciCell): string {
  return cell.letters.map((l) => l.letter).join(', ');
}

/**
 * Liste d'une case. Elle n'est jamais désactivée pendant une écriture (elle perdrait le focus du clavier) : la valeur choisie
 * est montrée tout de suite (`pending`), puis l'écran relit l'état réel. Sans droit de retrait, une case remplie ne propose
 * que sa lettre (la liste reste, pour garder le focus).
 */
function CellControl({
  cell,
  label,
  canRemove,
  pending,
  onChange,
  onLeave,
}: {
  cell: RaciCell;
  label: string;
  canRemove: boolean;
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
          {(canRemove || current === '') && <option value="">—</option>}
          {RACI_LETTERS.filter((l) => canRemove || current === '' || l === current).map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
          {canRemove && current !== '' && cell.duplicates > 0 && <option value="dedupe">Retirer le doublon de {current}</option>}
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
  /** Geste explicite : lire les liens malgré un droit « selon l'élément ». */
  const [readAnyway, setReadAnyway] = useState(false);
  /** Geste explicite : essayer d'écrire malgré un droit « selon l'élément ». */
  const [writeAnyway, setWriteAnyway] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  /** Valeurs choisies en attente d'écriture, par case : montrées tout de suite, effacées quand l'écran a relu l'état réel. */
  const [pending, setPending] = useState<Record<string, RaciLetter | ''>>({});
  const queue = useRef<Promise<void>>(Promise.resolve());
  const waiting = useRef(0);
  /** Dernier choix de chaque case, pas encore écrit : au clavier, chaque flèche change la liste ; seule la dernière valeur compte. */
  const targets = useRef(new Map<string, { cell: RaciCell; target: RaciLetter | null }>());
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  /** Droit de retirer un lien et compte de la décision, tels que la dernière lecture les a établis (lus par la file d'écritures). */
  const mayRemove = useRef(false);
  const account = useRef<AccountPin>(undefined);
  /** Éléments du projet au moment d'écrire (pas ceux du moment du choix) : une activité supprimée entre-temps est vue. */
  const latestItems = useRef(items);
  latestItems.current = items;
  const concerns = (n: ChangeNotice[]) => n.some((x) => x.projectId === projectId);
  const q = useQuery<Loaded>(
    async () => {
      const [read, create, remove] = [await decisionFor('links.list', projectId), await decisionFor('links.create', projectId), await decisionFor('links.delete', projectId)];
      // `readAnyway` n'est vrai qu'après une lecture explicite RÉUSSIE (voir `readOnce`) : les relectures ne répètent pas un refus.
      const mayRead = read.permission === 'yes' || (read.permission === 'partial' && readAnyway);
      const links = mayRead ? await callFor(read.account, 'links.list', { projectId }) : null;
      return { links, read, create, remove };
    },
    [projectId, readAnyway],
    concerns,
  );
  const reload = q.reload;
  useEffect(() => {
    if (waiting.current === 0 && targets.current.size === 0) setPending({});
  }, [q.data]);

  /** Geste explicite « Lire la matrice » (droit « selon l'élément ») : UN appel, épinglé au compte de la décision ; un refus est dit et n'est pas répété. */
  const readOnce = async (pin: AccountPin) => {
    try {
      await callFor(pin, 'links.list', { projectId });
      setReadAnyway(true);
    } catch (e) {
      setFailure(`La matrice n’a pas pu être lue : ${(e as { message?: string }).message ?? 'erreur inconnue'}`);
    }
  };

  /**
   * Écrit le dernier choix d'une case. Les écritures passent **une par une** (file) ; chacune est faite par `applyRaciChange`
   * (liens relus, case cherchée dans les éléments du moment, appels épinglés au compte de la décision). Ce qui n'a pas été fait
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
          const result = await applyRaciChange({ projectId, def, config, items: latestItems.current, cell, target, mayRemove: mayRemove.current, account: account.current });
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
  const { links, read, create, remove } = q.data;
  const activityLabels = (config.raci?.activityTypes ?? []).map((k) => def.objectTypes.find((t) => t.key === k)?.pluralLabel ?? k).join(', ');

  if (links === null) {
    return (
      <section className="stk-block" aria-labelledby="stk-raci-title" data-stk="raci">
        <h2 id="stk-raci-title">Matrice RACI</h2>
        {read.permission === 'partial' ? (
          <div className="banner banner-warning" role="status" data-stk="raci-lecture-partielle">
            <p>Vos droits de lecture dépendent de l’élément : les lettres de la matrice ne sont pas lues sans votre accord, pour ne pas inscrire un refus au Journal.</p>
            <Button onClick={() => void readOnce(read.account)}>Lire la matrice</Button>
            {failure && (
              <p role="alert" data-stk="raci-echec">
                {failure}
              </p>
            )}
          </div>
        ) : (
          <p className="banner banner-warning" role="status" data-stk="raci-sans-lecture">
            Vous n’avez pas le droit de lire les liens de ce projet : la matrice RACI ne peut pas être affichée.
          </p>
        )}
      </section>
    );
  }

  const matrix = computeRaciMatrix(def, config, ctx.items, links.filter((l) => isRaciKind(l.kind)), { scope });
  const writable = projectWritable(ctx.project);
  // Un droit « selon l'élément » n'est jamais tenu pour acquis, ni pour créer ni pour retirer : geste explicite d'abord.
  const { canCreate, canRemove, notice } = raciWriteRights({ writable, create: create.permission, remove: remove.permission, tryAnyway: writeAnyway });
  mayRemove.current = canRemove;
  account.current = create.account;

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
      {notice === 'read-only' ? (
        <p className="small muted" role="status" data-stk="raci-lecture">
          Projet en lecture seule : la matrice ne peut pas être modifiée.
        </p>
      ) : notice === 'no-create' ? (
        <p className="small muted" role="status" data-stk="raci-lecture">
          Matrice en lecture : vous n’avez pas le droit de créer un lien dans ce projet.
        </p>
      ) : notice === 'ask-create' ? (
        <div className="banner banner-warning" role="status" data-stk="raci-ecriture-partielle">
          <p>
            Matrice en lecture : vos droits d’écriture dépendent de l’élément. Poser une lettre demande le droit de créer un lien pour tout le projet ; un essai
            refusé est inscrit au Journal.
          </p>
          <Button onClick={() => setWriteAnyway(true)}>Essayer de modifier quand même</Button>
        </div>
      ) : notice === 'ask-remove' ? (
        <div className="banner banner-warning" role="status" data-stk="raci-retrait-partiel">
          <p>
            Vous pouvez poser une lettre dans une case vide. Changer ou retirer une lettre demande de supprimer un lien, et ce droit dépend de l’élément : rien
            n’est tenté sans votre accord ; un essai refusé est inscrit au Journal.
          </p>
          <Button onClick={() => setWriteAnyway(true)}>Essayer de changer ou de retirer quand même</Button>
        </div>
      ) : notice === 'no-remove' ? (
        <p className="banner banner-warning" role="status" data-stk="raci-sans-retrait">
          Vous pouvez poser une lettre dans une case vide, mais ni la changer ni la retirer : il vous manque le droit de supprimer un lien.
        </p>
      ) : null}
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
          même lettre avant de se synchroniser. {canRemove ? 'Dans la case « en double », choisissez « Retirer le doublon ».' : 'Retirer le doublon demande le droit de supprimer un lien.'}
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
                    const editable = canCreate && (canRemove || !cell.conflict);
                    return (
                      <td key={cell.stakeholderId} data-stakeholder={column.ref} data-letters={cell.letters.map((l) => l.letter).join('')} data-duplicates={cell.duplicates} className={cell.conflict || cell.duplicates > 0 ? 'stk-raci-conflict' : undefined}>
                        {editable ? (
                          <CellControl cell={cell} label={`${r.activity.title} — ${column.title}`} canRemove={canRemove} pending={pending[cellKey(cell)]} onChange={(t) => change(cell, t)} onLeave={() => flush(cellKey(cell))} />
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
