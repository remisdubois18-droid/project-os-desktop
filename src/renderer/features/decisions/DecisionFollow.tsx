/**
 * Suite d'une décision dans le registre (D-572) : ce qui presse, le remplacement, les options, les conséquences et les actions ; gestes
 * « Remplacer » et « Créer une action » sur une décision prise d'un projet modifiable.
 */
import { decisionActionDraft, decisionActionTypes, decisionAlert, replacementDraft, SUPERSEDES_LINK_KIND, type DecisionEntry, type DecisionRef } from '../../../core/decisions';
import type { MethodDefinition } from '../../../core/contracts/method';
import { call } from '../../api/client';
import { formatDate } from '../../components/dates';
import { LinkedCreate, type LinkedCall } from '../../components/linked-create';
import { plural } from '../../components/text';
import { Badge } from '../../components/ui';

const writeCall: LinkedCall = (m, p) => call(m, p as never) as never;

/** Mots de ce qui presse : jamais la couleur seule. */
export function alertText(e: DecisionEntry, today: string): string | null {
  const a = decisionAlert(e, today);
  if (!a) return null;
  if (a.kind === 'late') return `En retard de ${plural(a.days, 'jour', 'jours')}`;
  if (a.kind === 'review') return 'À relire';
  return a.days === 0 ? 'À prendre aujourd’hui' : `À prendre dans ${plural(a.days, 'jour', 'jours')}`;
}

function Refs({ refs, onOpenItem }: { refs: readonly DecisionRef[]; onOpenItem(id: string): void }) {
  return (
    <>
      {refs.map((r, i) => (
        <span key={r.id}>
          {i > 0 && ', '}
          <button type="button" className="link-button" title={r.title} onClick={() => onOpenItem(r.id)}>
            {r.ref}
            <span className="sr-only"> {r.title}</span>
          </button>
        </span>
      ))}
    </>
  );
}

export function DecisionSigns({ entry, today, onOpenItem }: { entry: DecisionEntry; today: string; onOpenItem(id: string): void }) {
  const f = entry.followUp;
  if (!f) return null;
  const alert = alertText(entry, today);
  return (
    <div className="decision-signs">
      {alert && <Badge tone={decisionAlert(entry, today)!.kind === 'soon' ? 'neutral' : 'warning'}>{alert}</Badge>}
      {f.replacedBy.length > 0 && (
        <span className="small">
          Remplacée par <Refs refs={f.replacedBy} onOpenItem={onOpenItem} />
        </span>
      )}
      {f.replacing.length > 0 && (
        <span className="small muted">
          Remplacement à l’étude : <Refs refs={f.replacing} onOpenItem={onOpenItem} />
        </span>
      )}
      {f.replaces.length > 0 && (
        <span className="small muted">
          Remplace <Refs refs={f.replaces} onOpenItem={onOpenItem} />
        </span>
      )}
    </div>
  );
}

/** Détail replié sous « Pourquoi » ; rien si la décision n'a ni détail ni geste. */
export function DecisionDetails({ entry, onOpenItem, project }: { entry: DecisionEntry; onOpenItem(id: string): void; project: { id: string; method: MethodDefinition } | null }) {
  const f = entry.followUp;
  const itemId = entry.target?.kind === 'item' && entry.source === 'item' ? entry.target.itemId : null;
  const gestures = project && itemId && entry.outcome === 'taken' && !f?.replacedBy.length ? { projectId: project.id, sourceId: itemId, def: project.method } : null;
  const done = f?.actions.filter((a) => a.done).length ?? 0;
  const rows = [
    f?.due && entry.outcome === 'pending' ? ['À décider avant le', formatDate(f.due)] : null,
    f?.options ? ['Options étudiées', f.options] : null,
    f?.consequences ? ['Conséquences', f.consequences] : null,
    f?.review && entry.outcome === 'taken' ? ['À relire le', formatDate(f.review)] : null,
  ].filter((r): r is [string, string] => r !== null);
  if (rows.length === 0 && !f?.actions.length && !gestures) return null;
  const typeKey = gestures ? decisionTypeKey(entry, gestures.def) : null;
  return (
    <details className="decision-details">
      <summary>
        Détail<span className="sr-only"> de {entry.ref ?? entry.title}</span>
        {!!f?.actions.length && <span className="muted"> · {plural(f.actions.length, 'action', 'actions')}, {plural(done, 'terminée', 'terminées', 'aucune terminée')}</span>}
      </summary>
      {rows.length > 0 && (
        <dl>
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {!!f?.actions.length && (
        <p className="small">
          Actions : <Refs refs={f.actions} onOpenItem={onOpenItem} />
        </p>
      )}
      {gestures && (
        <div className="decision-gestures">
          {decisionActionTypes(gestures.def)
            .slice(0, 1)
            .map((t) => (
              <LinkedCreate
                key={t.key}
                label="Créer une action"
                ariaLabel={`Créer une action pour appliquer ${entry.ref}`}
                sourceRef={entry.ref!}
                call={writeCall}
                onOpen={onOpenItem}
                input={() => ({ projectId: gestures.projectId, sourceId: gestures.sourceId, draft: decisionActionDraft(gestures.def, entry, t.key) })}
              />
            ))}
          {typeKey && (
            <LinkedCreate
              label="Remplacer cette décision"
              ariaLabel={`Remplacer ${entry.ref} par une nouvelle décision`}
              sourceRef={entry.ref!}
              note="L’ancienne reste valable tant que la nouvelle n’est pas prise."
              offered={!f?.replacing.length}
              call={writeCall}
              onOpen={onOpenItem}
              input={() => ({ projectId: gestures.projectId, sourceId: gestures.sourceId, kind: SUPERSEDES_LINK_KIND, draft: replacementDraft(gestures.def, entry, typeKey) })}
            />
          )}
        </div>
      )}
    </details>
  );
}

/** Type de la nouvelle décision : celui de l'ancienne (son libellé est l'origine montrée), sinon le premier de la méthode. */
function decisionTypeKey(entry: DecisionEntry, def: MethodDefinition): string | null {
  const types = def.objectTypes.filter((t) => t.traits.includes('decision'));
  return (types.find((t) => t.label === entry.sourceLabel) ?? types[0])?.key ?? null;
}
