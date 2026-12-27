/**
 * Parcours des statuts (D-630) : le même contenu en dessin ou en tableau. Un clic sur un statut montre ce qu'on peut faire depuis lui et y
 * ajoute un passage ; un clic sur une flèche ouvre son réglage. Sans `edit`, le dessin se lit seulement.
 */
import { useEffect, useId, useState } from 'react';
import type { WorkflowDef } from '../../../core/contracts/method';
import { advisedDays } from '../../../core/domain/state-stay';
import { CATEGORY_LABELS } from '../../../core/studio/method-words';
import { ANY_STATE, passageMarks, passagesBetween, passagesFrom, passagesFromAny, passageText, workflowEdges, type GraphEdge } from '../../../core/studio/workflow-graph';
import type { StateArrow, StateBox, StateLayout } from '../../components/diagram/state-layout';
import { Sign } from '../../components/icons';
import { Button } from '../../components/ui';
import './studio-parcours.css';

export interface SchemaEdit {
  /** Ouvre le réglage d'un passage. */
  onOpen(index: number): void;
  onAdd(from: string, to: string): void;
}

const ANY_LABEL = 'Tout statut';
const LINE = 18;
/** Largeur d'un texte à l'écran, à peu près : le dessin se place avant d'être affiché. */
const widthOf = (text: string): number => text.length * 7.4;
const clamp = (n: number, min: number, max: number): number => Math.round(Math.min(max, Math.max(min, n)));

export function boxOf(label: string, note: string): Pick<StateBox, 'w' | 'h'> {
  const w = clamp(Math.max(widthOf(label), widthOf(note) * 0.86) + 28, 104, 190);
  return { w, h: 16 + LINE * (Math.min(2, Math.ceil(widthOf(label) / (w - 24))) + 1) };
}
export function arrowOf(e: GraphEdge): Pick<StateArrow, 'w' | 'h'> {
  const marks = e.marks.join(', ');
  const more = e.passages.length > 1 ? 24 : 0;
  // Un passage sans nom ni exigence garde un bouton rond, assez grand pour le doigt.
  return { w: clamp(Math.max(widthOf(e.label) + more, widthOf(marks) * 0.86) + 18, 28, 170), h: 10 + LINE * (e.label && marks ? 2 : 1) };
}

/** Cases et flèches à placer. Statuts libres : les cases se suivent dans l'ordre de la méthode. */
export function schemaOf(w: WorkflowDef): { boxes: StateBox[]; arrows: StateArrow[]; edges: GraphEdge[] } {
  const edges = workflowEdges(w);
  const start = w.states.find((s) => s.key === w.initial);
  const states = start ? [start, ...w.states.filter((s) => s !== start)] : w.states;
  const boxes = states.map((s) => ({ id: s.key, ...boxOf(s.label, noteOf(w, s.key)) }));
  if (edges.some((e) => e.from === ANY_STATE)) boxes.push({ id: ANY_STATE, ...boxOf(ANY_LABEL, '') });
  const arrows: StateArrow[] = w.transitions ? edges.map((e) => ({ from: e.from, to: e.to, ...arrowOf(e) })) : states.slice(1).map((s, i) => ({ from: states[i]!.key, to: s.key, w: 0, h: 0, hidden: true }));
  return { boxes, arrows, edges };
}

function noteOf(w: WorkflowDef, key: string): string {
  const s = w.states.find((x) => x.key === key)!;
  return [CATEGORY_LABELS[s.category], ...(s.key === w.initial ? ['au départ'] : []), ...(advisedDays(s) ? [`${advisedDays(s)} j`] : [])].join(' · ');
}

/** Lecture entière d'une flèche, dite au lecteur d'écran et montrée au survol. */
const edgeText = (w: WorkflowDef, e: GraphEdge, roles: Roles): string => e.passages.map((i) => passageText(w, { ...w.transitions![i]!, from: e.from === ANY_STATE ? '*' : [e.from] }, roles)).join(' ; ');

type Roles = readonly { key: string; label: string }[];

export function WorkflowDrawing({ workflow: w, roles, picked, edit, onPick }: { workflow: WorkflowDef; roles: Roles; picked?: string | null; edit?: SchemaEdit | undefined; onPick?: (key: string) => void }) {
  const [layout, setLayout] = useState<{ of: WorkflowDef; at: StateLayout } | null>(null);
  const arrowId = useId();
  useEffect(() => {
    let live = true;
    void import('../../components/diagram/state-layout').then(({ layoutStates }) => {
      const { boxes, arrows } = schemaOf(w);
      if (live) setLayout({ of: w, at: layoutStates(boxes, arrows, 860) });
    });
    return () => {
      live = false;
    };
  }, [w]);
  // Pendant un changement, l'ancien dessin ne cite que des statuts et des passages d'avant : il n'est montré que pour sa méthode.
  if (!layout) return null;
  const { of, at } = layout;
  const edges = new Map(workflowEdges(of).map((e) => [`${e.from}>${e.to}`, e]));
  return (
    <div className="parcours-frame" tabIndex={0} role="group" aria-label={`Dessin du parcours « ${of.label} »`} data-testid="workflow-drawing">
      <div className="parcours-canvas" style={{ width: at.width, height: at.height }}>
        <svg width={at.width} height={at.height} aria-hidden="true">
          <defs>
            <marker id={arrowId} viewBox="0 0 10 10" refX="9" refY="5" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto-start-reverse">
              <path d="M0 0L10 5L0 10z" className="parcours-tip" />
            </marker>
          </defs>
          {at.arrows.map((a) => (
            <path key={`${a.from}>${a.to}`} d={a.path} className={a.from === ANY_STATE ? 'parcours-line is-any' : 'parcours-line'} data-lit={picked === a.from || undefined} markerEnd={`url(#${arrowId})`} />
          ))}
        </svg>
        {at.boxes.map((b) => {
          const place = { left: b.x, top: b.y, width: b.w, height: b.h };
          const s = of.states.find((x) => x.key === b.id);
          if (!s) return <span key={b.id} className="parcours-state is-any" style={place}>{ANY_LABEL}</span>;
          const body = (
            <>
              <span className="parcours-name">
                {s.blocked && <Sign kind="blocked" />}
                {s.label}
              </span>
              <span className="parcours-note">{noteOf(of, s.key)}</span>
            </>
          );
          const look = { className: 'parcours-state', 'data-category': s.blocked ? 'blocked' : s.category, 'data-state': s.key, style: place, title: s.description };
          return onPick ? (
            <button key={b.id} type="button" {...look} aria-pressed={picked === s.key} onClick={() => onPick(s.key)}>
              {body}
            </button>
          ) : (
            <span key={b.id} {...look}>
              {body}
            </span>
          );
        })}
        {at.arrows.map((a) => {
          const e = edges.get(`${a.from}>${a.to}`)!;
          const { w: width, h: height } = arrowOf(e);
          const text = edgeText(of, e, roles);
          const look = { className: 'parcours-passage', 'data-passage': `${a.from}>${a.to}`, style: { left: a.x - width / 2, top: a.y - height / 2, width, height }, title: text };
          const body = (
            <>
              {(e.label || e.passages.length > 1) && (
                <span className="parcours-label">
                  <span>{e.label}</span>
                  {e.passages.length > 1 && <b>×{e.passages.length}</b>}
                </span>
              )}
              {e.marks.length > 0 && <span className="parcours-note">{e.marks.join(', ')}</span>}
              {!e.label && e.passages.length === 1 && e.marks.length === 0 && <span className="parcours-dot" aria-hidden="true" />}
            </>
          );
          return edit ? (
            <button key={look['data-passage']} type="button" {...look} aria-label={`Régler le passage ${text}`} onClick={() => edit.onOpen(e.passages[0]!)}>
              {body}
            </button>
          ) : (
            <span key={look['data-passage']} {...look}>
              {body}
            </span>
          );
        })}
      </div>
    </div>
  );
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
  const declared = w.transitions !== undefined;
  const from = declared && w.states.some((s) => s.key === picked) ? picked : null;
  return (
    <section className="parcours" aria-label="Parcours des statuts">
      <div className="parcours-head">
        <h3>Parcours</h3>
        {declared && (
          <div className="parcours-shapes" role="group" aria-label="Présentation du parcours">
            {SHAPES.map((s) => (
              <Button key={s.key} size="sm" variant={shape === s.key ? 'secondary' : 'ghost'} aria-pressed={shape === s.key} onClick={() => setShape(s.key)}>
                {s.label}
              </Button>
            ))}
          </div>
        )}
      </div>
      {!declared && <p className="muted small">Statuts libres : on passe de l’un à l’autre sans règle.</p>}
      {declared && shape === 'matrix' ? (
        <WorkflowMatrix workflow={w} roles={roles} edit={edit} />
      ) : (
        <WorkflowDrawing workflow={w} roles={roles} edit={declared ? edit : undefined} picked={from} {...(declared ? { onPick: (key: string) => setPicked((k) => (k === key ? null : key)) } : {})} />
      )}
      {declared && shape === 'drawing' && !from && <p className="muted small">Cliquez sur un statut pour voir ce qu’il permet, ou sur une flèche pour la régler.</p>}
      {shape === 'drawing' && from && <FromState key={from} workflow={w} roles={roles} from={from} edit={edit} />}
    </section>
  );
}
