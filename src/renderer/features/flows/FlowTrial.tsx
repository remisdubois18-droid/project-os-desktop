/**
 * Essai d'un automatisme (D-980) : les éléments qu'il toucherait et ce qu'il y changerait. Le service a tout fait puis tout annulé ; ici, on le lit.
 */
import { useEffect, useRef, useState } from 'react';
import type { FlowSpec, FlowTrial, FlowTrialChange } from '../../../core/contracts/api/flows';
import type { MethodDefinition } from '../../../core/contracts/method';
import { formatDateFr } from '../../../core/domain/dates';
import { actsOnce, FLOW_CAP } from '../../../core/domain/flows';
import { hourText } from '../../../core/domain/flow-times';
import { flowText } from '../../../core/domain/method-flows';
import { plural } from '../../../core/domain/text';
import { toApiError } from '../../api/client';
import { Sign } from '../../components/icons';
import { Button, Modal, Spinner } from '../../components/ui';

const q = (s: string): string => `« ${s} »`;

/** Sur quoi porte l'essai : un geste n'est pas encore arrivé, une échéance a déjà son jour. */
function basis(spec: FlowSpec): string {
  switch (spec.when.kind) {
    case 'created':
      return 'Il n’agira que sur les éléments créés après son activation. Voici ce qu’il ferait sur les éléments encore ouverts, comme s’ils venaient d’être créés avec leur statut et leurs valeurs d’aujourd’hui.';
    case 'state':
      return 'Il agira au prochain changement de statut. Voici ce qu’il ferait sur chaque élément encore ouvert, si ce changement lui arrivait maintenant.';
    case 'field':
      return 'Il agira au prochain changement de ce champ. Voici ce qu’il ferait sur chaque élément encore ouvert, avec ses valeurs d’aujourd’hui.';
    case 'children':
      return 'Voici ce qu’il ferait sur chaque élément encore ouvert qui a des sous-éléments, si le dernier venait d’être terminé.';
    case 'due':
      return 'Voici les échéances qu’il suivrait, avec le jour où il agirait. Les valeurs sont celles d’aujourd’hui.';
    case 'schedule':
      return actsOnce(spec) ? 'Voici ce qu’il ferait la prochaine fois.' : 'Voici ce qu’il ferait la prochaine fois, avec les valeurs d’aujourd’hui.';
  }
}

const NONE: Record<FlowSpec['when']['kind'], string> = {
  created: 'Aucun élément ouvert de ce type pour l’essayer. Créez-en un, puis recommencez.',
  state: 'Aucun élément ouvert de ce type pour l’essayer. Créez-en un, puis recommencez.',
  field: 'Aucun élément ouvert de ce type pour l’essayer. Créez-en un, puis recommencez.',
  children: 'Aucun élément ouvert de ce type n’a de sous-éléments.',
  due: 'Aucune échéance à venir pour lui : les éléments sont terminés, sans échéance, ou leur jour est déjà passé.',
  schedule: 'Aucun élément ouvert de ce type : il n’aurait rien à faire.',
};

function changeText(c: FlowTrialChange): string {
  switch (c.kind) {
    case 'field':
      return `${q(c.label)} : ${c.before || 'vide'} → ${c.after || 'vide'}`;
    case 'comment':
      return `Commentaire : ${q(c.text)}`;
    case 'remind':
      return `Rappel pour vous : ${q(c.text)}`;
    case 'message':
      return `Message préparé, à relire : ${q(c.text)}`;
    case 'create':
      return `Nouvel élément ${q(c.type)} : ${q(c.title)}${c.child ? ', rangé sous celui-ci' : ''}${c.person ? `, confié à ${c.person}` : ''}${c.due ? `, pour le ${formatDateFr(c.due)}` : ''}`;
  }
}

/** « 12 éléments sur 15 : 10 suivraient « Alors », 2 « Sinon ». 3 seraient laissés de côté. » */
function countText(t: FlowTrial, spec: FlowSpec): string {
  const acting = t.then + t.otherwise;
  const said = acting === 0 ? t.total === 1 ? 'Il n’agirait pas sur le seul élément examiné' : `Il n’agirait sur aucun des ${t.total} éléments examinés` : `Il agirait sur ${plural(acting, 'élément', 'éléments')} sur ${t.total}`;
  return `${said}${spec.otherwise && acting > 0 ? ` : ${t.then} par « Alors », ${t.otherwise} par « Sinon »` : ''}.`;
}

export function FlowTrialView({ trial: t, spec }: { trial: FlowTrial; spec: FlowSpec }) {
  const once = actsOnce(spec);
  const acting = t.then + t.otherwise;
  const more = acting - t.entries.length;
  const moreLeft = t.aside - t.left.length;
  return (
    <div className="flow-trial" data-testid="flow-trial">
      <p><strong>Essai : rien n’a été changé.</strong> {basis(spec)}</p>
      {t.next && <p>Prochaine fois : le {formatDateFr(t.next.slice(0, 10))} à {hourText(t.next.slice(11))}.</p>}
      {!once && <p data-flow-trial-count="">{t.total === 0 ? NONE[spec.when.kind] : countText(t, spec)}</p>}
      {t.asked.length > 0 && (
        <p className="muted" data-flow-trial-asked="">Ce changement de statut demande {t.asked.map(q).join(', ')}. L’essai ne connaît pas la réponse : le résultat peut en dépendre.</p>
      )}
      {t.overCap && (
        <p className="flow-trial-why">
          <Sign kind="warning" /> Un projet en exécute {FLOW_CAP} par heure au plus : le reste attendrait l’heure suivante.
        </p>
      )}
      {t.entries.length > 0 && (
        <ul aria-label="Ce qu’il ferait">
          {t.entries.map((e, i) => (
            <li key={e.item?.id ?? i} data-flow-trial={e.status}>
              <span>
                <strong>{e.item ? `${e.item.ref} ${e.item.title}` : 'Pour tout le projet'}</strong>
                {e.on && spec.when.kind === 'due' && <span className="muted"> · le {formatDateFr(e.on)}</span>}
                {spec.otherwise && <span className="muted"> · {e.part === 'then' ? '« Alors »' : '« Sinon »'}</span>}
              </span>
              {e.status === 'same' && <span className="muted">Déjà ainsi : rien ne changerait.</span>}
              {e.status === 'refused' && <span className="flow-trial-why"><Sign kind="warning" /> Il n’y arriverait pas, et ne changerait rien : {e.why}</span>}
              {e.changes.length > 0 && <ul className="flow-trial-changes">{e.changes.map((c, j) => <li key={j}>{changeText(c)}</li>)}</ul>}
            </li>
          ))}
        </ul>
      )}
      {more > 0 && <p className="muted">Et {plural(more, 'autre', 'autres')}, non {more > 1 ? 'essayés' : 'essayé'} un par un.</p>}
      {t.aside > 0 && (
        <p className="muted" data-flow-trial-left="">
          {t.aside > 1 ? 'Laissés' : 'Laissé'} de côté, car une condition n’est pas remplie ou l’élément vient de cet automatisme : {t.left.map((x) => `${x.ref} ${x.title}`).join(', ')}{moreLeft > 0 ? ` et ${plural(moreLeft, 'autre', 'autres')}` : ''}.
        </p>
      )}
    </div>
  );
}

/** Essai lancé depuis la liste, sans ouvrir le réglage. */
export function FlowTrialDialog({ name, spec, def, run, onClose }: { name: string; spec: FlowSpec; def: MethodDefinition; run(): Promise<FlowTrial>; onClose(): void }) {
  const [trial, setTrial] = useState<FlowTrial | null>(null);
  const [error, setError] = useState('');
  const start = useRef(run);
  useEffect(() => {
    let open = true;
    start.current().then((t) => open && setTrial(t), (e) => open && setError(toApiError(e).message));
    return () => {
      open = false;
    };
  }, []);
  return (
    <Modal title={name ? `Essayer « ${name} »` : 'Essayer l’automatisme'} wide onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Fermer</Button>}>
      <div className="flow-editor">
        <p className="flow-preview">{flowText(spec, def)}</p>
        {error ? <p className="field-error" role="alert">{error}</p> : trial ? <FlowTrialView trial={trial} spec={spec} /> : <Spinner />}
      </div>
    </Modal>
  );
}
