/** Parties de l'éditeur d'un schéma : palette (D-961), gestes sur plusieurs formes (D-960), flèche choisie (D-961), contrôle d'une procédure (D-962). */
import { DEFAULT_NODE_SIZE, DIAGRAM_COLORS, DIAGRAM_LIMITS, displayLabel, PROCEDURE_PROBLEM_LABELS, PROCEDURE_SHAPES, shapeDrawing, shapeOutline, type DiagramColor, type DiagramModel, type DiagramShape, type ProcedureIssue } from '../../../core/diagrams';
import { plural } from '../../../core/domain/text';
import { DIAGRAM_SHAPE_TYPE } from '../../components/diagram/shape-type';
import { MenuButton } from '../../components/Menu';
import { Button, FormField } from '../../components/ui';
import { ALIGN_LABELS, type AlignSide } from './arrange';
import { DIAGRAM_COLOR_LABELS } from './kinds';
import { SHAPE_LABELS, type OpResult } from './model-ops';
import { alignMany, colorMany, distributeMany, duplicateMany, laneMany, shapeMany } from './several-ops';

/** Dessin d'une forme, en petit : le contour du schéma lui-même. */
function ShapeSketch({ shape }: { shape: DiagramShape }) {
  const { w, h } = DEFAULT_NODE_SIZE[shape];
  return (
    <svg viewBox={`-4 -4 ${w + 8} ${h + 8}`} width={36} height={22} aria-hidden="true">
      <path d={shapeOutline(shape, w, h)} strokeWidth={shape === 'end' ? 12 : 6} />
      <path d={shapeDrawing(shape, w, h)?.lines ?? ''} strokeWidth={6} />
    </svg>
  );
}

/** Formes d'une procédure : à glisser sur le dessin, ou à cliquer. */
export function ShapePalette({ onAdd }: { onAdd: (shape: DiagramShape) => void }) {
  return (
    <div className="diagrams-palette" role="group" aria-label="Palette à glisser sur le dessin" data-testid="diagram-palette">
      {PROCEDURE_SHAPES.map((shape) => (
        <button
          key={shape}
          type="button"
          className="diagrams-palette__shape"
          draggable
          title={`${SHAPE_LABELS[shape]} : glissez-la sur le dessin, ou cliquez pour l’ajouter après la forme choisie`}
          data-shape={shape}
          onDragStart={(e) => {
            e.dataTransfer.setData(DIAGRAM_SHAPE_TYPE, shape);
            e.dataTransfer.effectAllowed = 'copy';
          }}
          onClick={() => onAdd(shape)}
        >
          <ShapeSketch shape={shape} />
          <span>{SHAPE_LABELS[shape]}</span>
        </button>
      ))}
    </div>
  );
}

const KEPT = '';
/** Plusieurs formes choisies : aligner, dupliquer, couleur, forme, couloir, supprimer. */
export function SeveralPanel({ model, ids, apply, onRemove }: { model: DiagramModel; ids: readonly string[]; apply: (op: OpResult) => void; onRemove: () => void }) {
  const lanes = model.lanes ?? [];
  const chosen = model.nodes.filter((n) => ids.includes(n.id));
  /** Valeur commune aux formes choisies ; sinon, « Plusieurs ». */
  const common = (of: (n: DiagramModel['nodes'][number]) => string) => (chosen.every((n) => of(n) === of(chosen[0]!)) ? of(chosen[0]!) : KEPT);
  const several = (
    <option value={KEPT} disabled>
      Plusieurs
    </option>
  );
  return (
    <section className="diagrams-panel" aria-labelledby="diagrams-several-title" data-testid="diagram-several">
      <h3 id="diagrams-several-title">{ids.length} formes choisies</h3>
      <div className="diagrams-row-inline">
        <MenuButton
          size="sm"
          floating
          label="Aligner"
          entries={[
            ...(Object.keys(ALIGN_LABELS) as AlignSide[]).map((side) => ({ key: side, label: ALIGN_LABELS[side], separatorBefore: side === 'top', onSelect: () => apply(alignMany(model, ids, side)) })),
            { key: 'x', label: 'Répartir en largeur', separatorBefore: true, onSelect: () => apply(distributeMany(model, ids, 'x')) },
            { key: 'y', label: 'Répartir en hauteur', onSelect: () => apply(distributeMany(model, ids, 'y')) },
          ]}
        />
        <Button size="sm" aria-keyshortcuts="Control+D" onClick={() => apply(duplicateMany(model, ids))}>
          Dupliquer
        </Button>
        <Button size="sm" variant="danger" aria-keyshortcuts="Delete" onClick={onRemove}>
          Supprimer ces formes
        </Button>
      </div>
      <FormField label="Couleur" htmlFor="diagrams-several-color">
        <select id="diagrams-several-color" value={common((n) => n.color ?? 'neutral')} onChange={(e) => apply(colorMany(model, ids, e.target.value === 'neutral' ? null : (e.target.value as DiagramColor)))}>
          {several}
          {DIAGRAM_COLORS.map((c) => (
            <option key={c} value={c}>
              {DIAGRAM_COLOR_LABELS[c]}
            </option>
          ))}
        </select>
      </FormField>
      {model.kind === 'procedure' && (
        <FormField label="Forme" htmlFor="diagrams-several-shape">
          <select id="diagrams-several-shape" value={common((n) => n.shape ?? 'step')} onChange={(e) => apply(shapeMany(model, ids, e.target.value as DiagramShape))}>
            {several}
            {PROCEDURE_SHAPES.map((s) => (
              <option key={s} value={s}>
                {SHAPE_LABELS[s]}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {lanes.length > 0 && (
        <FormField label="Couloir (acteur)" htmlFor="diagrams-several-lane">
          <select id="diagrams-several-lane" value={common((n) => n.lane ?? 'hors couloir')} onChange={(e) => apply(laneMany(model, ids, e.target.value === 'hors couloir' ? null : e.target.value))}>
            {several}
            <option value="hors couloir">Hors couloir</option>
            {lanes.map((l) => (
              <option key={l.id} value={l.id}>
                {displayLabel(l.label)}
              </option>
            ))}
          </select>
        </FormField>
      )}
    </section>
  );
}

/** Tracé d'une flèche (D-1175). */
export function RouteSelect({ elbow, readOnly, onRoute, ...named }: { elbow: boolean; readOnly: boolean; onRoute: (elbow: boolean) => void; id?: string; 'aria-label'?: string }) {
  return (
    <select {...named} value={elbow ? 'elbow' : 'straight'} disabled={readOnly} onChange={(e) => onRoute(e.target.value === 'elbow')}>
      <option value="straight">Droit</option>
      <option value="elbow">À angle droit</option>
    </select>
  );
}

/** Flèche choisie : son texte s'écrit ici, comme celui d'une forme. */
export function LinkPanel(p: { from: string; to: string; text: string; elbow: boolean; onRoute: (elbow: boolean) => void; readOnly: boolean; input: { current: HTMLInputElement | null }; onText: (text: string) => void; onCommit: () => void; onAbandon: () => void; onRemove: () => void }) {
  return (
    <section className="diagrams-panel" aria-labelledby="diagrams-link-title" data-testid="diagram-link-panel">
      <h3 id="diagrams-link-title">Flèche choisie</h3>
      <p className="small">
        De « {p.from} » vers « {p.to} »
      </p>
      <FormField label="Texte de la flèche" htmlFor="diagrams-link-label">
        <input
          id="diagrams-link-label"
          ref={p.input}
          value={p.text}
          maxLength={DIAGRAM_LIMITS.labelChars}
          readOnly={p.readOnly}
          placeholder="Oui, Non, si urgent…"
          onChange={(e) => p.onText(e.target.value)}
          onBlur={p.onCommit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              p.onCommit();
            } else if (e.key === 'Escape') {
              e.stopPropagation();
              p.onAbandon();
            }
          }}
        />
      </FormField>
      <FormField label="Tracé" htmlFor="diagrams-link-route">
        <RouteSelect id="diagrams-link-route" elbow={p.elbow} readOnly={p.readOnly} onRoute={p.onRoute} />
      </FormField>
      {!p.readOnly && (
        <div className="diagrams-row-inline">
          <Button size="sm" variant="danger" aria-keyshortcuts="Delete" onClick={p.onRemove}>
            Retirer la flèche
          </Button>
        </div>
      )}
    </section>
  );
}

/** Contrôle à la demande : des remarques, jamais un refus. Ouvert, il suit chaque geste. */
export function CheckPanel({ model, issues, open, onToggle, onChoose }: { model: DiagramModel; issues: readonly ProcedureIssue[]; open: boolean; onToggle: () => void; onChoose: (id: string) => void }) {
  return (
    <section className="diagrams-panel" aria-labelledby="diagrams-check-title" data-testid="diagram-check">
      <h3 id="diagrams-check-title">Contrôle de la procédure</h3>
      <Button size="sm" aria-expanded={open} onClick={onToggle} data-testid="diagram-check-toggle">
        {open ? 'Fermer le contrôle' : 'Chercher les étapes oubliées'}
      </Button>
      {open &&
        (issues.length === 0 ? (
          <p className="small">Rien à signaler : chaque étape est reliée et a une suite.</p>
        ) : (
          <>
            <p className="small">{plural(issues.length, 'étape à vérifier', 'étapes à vérifier')}, marquée{issues.length > 1 ? 's' : ''} « ! » sur le dessin.</p>
            <ul className="diagrams-links small">
              {issues.map((i) => (
                <li key={i.nodeId} data-issue-of={i.nodeId}>
                  <span>
                    <button type="button" className="link-button" onClick={() => onChoose(i.nodeId)}>
                      {displayLabel(model.nodes.find((n) => n.id === i.nodeId)?.label ?? '')}
                    </button>
                    {' : '}
                    {PROCEDURE_PROBLEM_LABELS[i.problem]}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ))}
    </section>
  );
}
