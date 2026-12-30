/**
 * Parcours des statuts (D-630) : le même contenu en dessin ou en tableau. Un clic sur un statut montre ce qu'on peut faire depuis lui et y
 * ajoute un passage ; un clic sur une flèche ouvre son réglage. Les cases se déplacent et les flèches se tirent à la souris (D-686).
 */
import { useId, useState } from 'react';
import type { DrawingPlace, WorkflowDef } from '../../../core/contracts/method';
import { ANY_STATE, isPlaced, passageMarks, passagesBetween, passagesFrom, passagesFromAny, passageText } from '../../../core/studio/workflow-graph';
import { Sign } from '../../components/icons';
import { Button } from '../../components/ui';
import { ANY_LABEL, WorkflowDrawing, type Roles } from './WorkflowDrawing';
import './studio-parcours.css';

export interface SchemaEdit {
  /** Ouvre le réglage d'un passage. */
  onOpen(index: number): void;
  onAdd(from: string, to: string): void;
  /** Garde la place des cases (D-686). */
  onPlace(places: ReadonlyMap<string, DrawingPlace>): void;
  /** Nom changé sur la case (D-913). */
  onRename?(key: string, label: string): void;
  /** Rend le rangement automatique. */
  onArrange(): void;
  /** Statuts libres : déclare des passages, pour les dessiner. */
  onDraw(): void;
}

/** Ce qu'on peut faire depuis le statut choisi, et l'ajout d'un passage. */
function FromState({ workflow: w, roles, from, edit }: { workflow: WorkflowDef; roles: Roles; from: string; edit: SchemaEdit }) {
  const id = useId();
  const [to, setTo] = useState('');
  const label = w.states.find((s) => s.key === from)?.label ?? ANY_LABEL;
  const targets = w.states.filter((s) => s.key !== from && passagesBetween(w, from, s.key).length === 0 && passagesFromAny(w, s.key).length === 0);
  const chosen = targets.some((s) => s.key === to) ? to : (targets[0]?.key ?? '');
  const own = passagesFrom(w, from);
  return (
    <section className="parcours-from" aria-labelledby={`${id}-title`} data-testid="workflow-from">
      <h4 id={`${id}-title`}>Depuis « {label} »</h4>
      {own.length === 0 ? (
        <p className="muted small">Aucun passage n’en part : l’élément y reste.</p>
      ) : (
        <ul>
          {own.map((i) => (
            <li key={i}>
              <button type="button" className="link-button" onClick={() => edit.onOpen(i)}>
                {passageText(w, w.transitions![i]!, roles)}
              </button>
            </li>
          ))}
        </ul>
      )}
      {targets.length > 0 && (
        <div className="parcours-add">
          <label htmlFor={`${id}-to`}>Ajouter un passage vers</label>
          <select id={`${id}-to`} value={chosen} onChange={(e) => setTo(e.target.value)}>
            {targets.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
          <Button size="sm" onClick={() => edit.onAdd(from, chosen)}>
            Ajouter
          </Button>
        </div>
      )}
    </section>
  );
}

/** Tableau des passages : départs en lignes, arrivées en colonnes. */
export function WorkflowMatrix({ workflow: w, roles, edit }: { workflow: WorkflowDef; roles: Roles; edit: SchemaEdit }) {
  const rows = [...w.states.map((s) => ({ key: s.key, label: s.label })), { key: ANY_STATE, label: ANY_LABEL }];
  return (
    <div className="parcours-frame" tabIndex={0} role="group" aria-label={`Tableau des passages « ${w.label} »`}>
      <table className="table parcours-table" data-testid="workflow-matrix">
        <caption className="sr-only">Passages permis : le statut de départ en ligne, le statut d’arrivée en colonne.</caption>
        <thead>
          <tr>
            <th scope="col">De, vers</th>
            {w.states.map((s) => (
              <th key={s.key} scope="col">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <th scope="row">{r.label}</th>
              {w.states.map((s) => {
                if (s.key === r.key) return <td key={s.key} className="parcours-same" aria-label="Même statut" />;
                const direct = passagesBetween(w, r.key, s.key);
                // Déjà permis depuis tout statut : le dire, plutôt que d'en ajouter un qui lèverait ses conditions.
                const own = direct.length ? direct : passagesFromAny(w, s.key);
                const t = own.length ? w.transitions![own[0]!]! : null;
                const marks = t ? [...(direct.length ? [] : ['depuis tout statut']), ...passageMarks(t)] : [];
                return (
                  <td key={s.key}>
                    {t ? (
                      <button type="button" className="parcours-cell is-on" data-cell={`${r.key}>${s.key}`} aria-label={`Régler le passage de « ${r.label} » vers « ${s.label} » : ${own.map((i) => passageText(w, w.transitions![i]!, roles)).join(' ; ')}`} onClick={() => edit.onOpen(own[0]!)}>
                        <Sign kind="yes" /> {t.label ?? 'Permis'}
                        {own.length > 1 && ` ×${own.length}`}
                        {marks.length > 0 && <span className="parcours-note">{marks.join(', ')}</span>}
                      </button>
                    ) : (
                      <button type="button" className="parcours-cell" data-cell={`${r.key}>${s.key}`} aria-label={`Permettre le passage de « ${r.label} » vers « ${s.label} »`} onClick={() => edit.onAdd(r.key, s.key)}>
                        Permettre
                      </button>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const SHAPES = [
  { key: 'drawing', label: 'Dessin' },
  { key: 'matrix', label: 'Tableau' },
] as const;

export function WorkflowSchema({ workflow: w, roles, edit }: { workflow: WorkflowDef; roles: Roles; edit: SchemaEdit }) {
  const [shape, setShape] = useState<(typeof SHAPES)[number]['key']>('drawing');
  const [picked, setPicked] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const declared = w.transitions !== undefined;
  const from = declared && (picked === ANY_STATE || w.states.some((s) => s.key === picked)) ? picked : null;
  const label = (key: string): string => w.states.find((s) => s.key === key)?.label ?? ANY_LABEL;
  const place = (places: ReadonlyMap<string, DrawingPlace>, moved: string): void => {
    const at = places.get(moved)!;
    setSaid(`« ${label(moved)} » déplacé : ${at.x} depuis la gauche, ${at.y} depuis le haut.`);
    edit.onPlace(places);
  };
  /** Flèche tirée d'une case à une autre. Un passage déjà là s'ouvre ; un passage depuis tout statut dit quelles conditions il lève. */
  const link = (a: string, b: string): void => {
    const own = passagesBetween(w, a, b);
    if (own.length > 0) {
      setSaid(`Le passage de « ${label(a)} » vers « ${label(b)} » existe déjà.`);
      edit.onOpen(own[0]!);
    } else if (passagesFromAny(w, b).length > 0) setSaid(`« ${label(b)} » est déjà permis depuis tout statut.`);
    else {
      const lifts = a === ANY_STATE && w.transitions!.some((t) => t.to === b && passageMarks(t).length > 0);
      setSaid(`Passage ajouté : ${label(a)} → ${label(b)}. ${lifts ? `Attention : les conditions des autres passages vers « ${label(b)} » ne jouent plus.` : 'Cliquez sur sa flèche pour le nommer.'}`);
      edit.onAdd(a, b);
    }
  };
  return (
    <section className="parcours" aria-label="Parcours des statuts">
      <div className="parcours-head">
        <h3>Parcours</h3>
        {declared && (
          <div className="parcours-shapes">
            {shape === 'drawing' && isPlaced(w) && (
              <Button size="sm" variant="ghost" onClick={edit.onArrange}>
                Ranger automatiquement
              </Button>
            )}
            <div className="parcours-shapes" role="group" aria-label="Présentation du parcours">
              {SHAPES.map((s) => (
                <Button key={s.key} size="sm" variant={shape === s.key ? 'secondary' : 'ghost'} aria-pressed={shape === s.key} onClick={() => setShape(s.key)}>
                  {s.label}
                </Button>
              ))}
            </div>
          </div>
        )}
      </div>
      {!declared && (
        <div className="parcours-free">
          <p className="muted small">Statuts libres : on passe de l’un à l’autre sans règle. Dessiner le parcours ne permet plus que les passages montrés, chaque statut menant d’abord au suivant.</p>
          <Button size="sm" onClick={edit.onDraw}>
            Dessiner le parcours
          </Button>
        </div>
      )}
      {declared && shape === 'matrix' ? (
        <WorkflowMatrix workflow={w} roles={roles} edit={edit} />
      ) : (
        <WorkflowDrawing
          workflow={w}
          roles={roles}
          picked={from}
          {...(declared ? { edit: { onOpen: edit.onOpen, onPick: (key: string) => setPicked((k) => (k === key ? null : key)), onPlace: place, onLink: link, ...(edit.onRename && { onRename: edit.onRename }) } } : {})}
        />
      )}
      {declared && shape === 'drawing' && (
        <>
          <p className="small parcours-said" role="status">
            {said}
          </p>
          <p className="muted small">Glissez une case pour la déplacer (au clavier : Alt et une flèche). Tirez son rond vers un autre statut pour ajouter un passage. Cliquez pour régler.</p>
        </>
      )}
      {shape === 'drawing' && from && <FromState key={from} workflow={w} roles={roles} from={from} edit={edit} />}
    </section>
  );
}
