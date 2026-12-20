/**
 * Ce qu'il reste à faire pour passer l'étape en cours (audit du 18/12/2026, PIL-05), dit en tête de la page « Étapes et jalons » :
 * « Pour passer à l'étape « Réalisation », il reste : … », avec chaque élément à reprendre en lien. Quand des éléments bloquent, le
 * bouton bleu de la page ouvre le premier (« Ouvrir L-1 ») ; « Décider le jalon… » devient un bouton ordinaire (D-434 : un seul bleu).
 *
 * Lecture seule : les conditions viennent de la vue du noyau (`phases.overview`), aucune règle n'est recalculée ici (D-366).
 */
import type { CheckResult, PhaseOverview } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { Button } from '../../components/ui';
import './milestone-todo.css';

/** Premier élément à reprendre pour passer le jalon, si le jalon ne peut pas encore être validé ; sinon `undefined`. */
export function firstToOpen(o: Pick<PhaseOverview, 'canApprove' | 'checks'>): CheckResult['failing'][number] | undefined {
  if (o.canApprove) return undefined;
  return o.checks.flatMap((c) => (c.ok ? [] : c.failing))[0];
}

/** « Pour passer à l'étape « Réalisation », il reste : » ; dernière étape : « Pour terminer l'étape « Recette », il reste : ». */
export function todoLead(def: MethodDefinition, phaseKey: string): string {
  const i = def.phases.findIndex((p) => p.key === phaseKey);
  const next = i >= 0 ? def.phases[i + 1] : undefined;
  const here = def.phases[i]?.label ?? phaseKey;
  return next ? `Pour passer à l’étape « ${next.label} », il reste :` : `Pour terminer l’étape « ${here} », il reste :`;
}

/** Une ligne de ce qui reste : la condition, et son nombre quand aucun élément précis n'est en cause (« 0 élément pour 1 attendu »). */
const checkLine = (c: CheckResult): string => (c.failing.length > 0 ? c.message : `${c.message} (${c.detail.replace(/\.$/, '')})`);

export function MilestoneTodo({
  def,
  phaseKey,
  overview,
  openItem,
  canAct,
}: {
  def: MethodDefinition;
  phaseKey: string;
  overview: Pick<PhaseOverview, 'canApprove' | 'checks' | 'missingPoints'>;
  openItem: (id: string) => void;
  /** Projet actif : le bouton bleu « Ouvrir … » n'existe que là (projet clos ou archivé : la liste seule). */
  canAct: boolean;
}) {
  const todo = overview.checks.filter((c) => !c.ok);
  const points = overview.missingPoints ?? [];
  const first = firstToOpen(overview);
  if (todo.length === 0 && points.length === 0) {
    // Rien ne reste : la phrase n'invite à décider que si le noyau le permet (projet actif, approbation possible).
    return overview.canApprove ? (
      <p className="milestone-todo" data-phases="reste-a-faire" data-done="true">
        Tout est fait pour passer cette étape : vous pouvez décider le jalon.
      </p>
    ) : null;
  }
  return (
    <div className="milestone-todo" data-phases="reste-a-faire">
      <p>
        <strong>{todoLead(def, phaseKey)}</strong>
      </p>
      <ul>
        {points.map((p) => (
          <li key={`point:${p.key}`}>décider le point « {p.label} »</li>
        ))}
        {todo.map((c, i) => (
          <li key={i}>
            {checkLine(c)}
            {c.failing.length > 0 && ' : '}
            {c.failing.map((f, k) => (
              <span key={f.id}>
                {k > 0 && ', '}
                <button type="button" className="link-button" onClick={() => openItem(f.id)}>
                  {f.title} ({f.ref})
                </button>
              </span>
            ))}
          </li>
        ))}
      </ul>
      {first && canAct && (
        <p>
          <Button variant="primary" onClick={() => openItem(first.id)}>
            Ouvrir {first.ref}
          </Button>
        </p>
      )}
    </div>
  );
}
