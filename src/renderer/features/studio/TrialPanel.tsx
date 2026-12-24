/**
 * « Essayer ma méthode » (E1-METHODE-GUIDEE, essai à l'écran d'UC-12) : un projet d'essai jetable, à l'écran, en mémoire. Les
 * règles jouées sont celles du noyau (`core/studio/trial.ts`) ; ce fichier ne contient que l'affichage et les gestes. Il n'appelle
 * aucune méthode d'API et ne stocke rien : fermer la fenêtre fait tout disparaître.
 */
import { useState } from 'react';
import type { FieldValue, FieldValues } from '../../../core/contracts/entities';
import type { FieldDef, MethodDefinition, ObjectTypeDef } from '../../../core/contracts/method';
import { addTrialCard, addTrialColumns, moveTrialCard, newTrialProject, placeTrialCard, scenarioFirst, scenarioMaterial, type TrialMoveResult, type TrialProject } from '../../../core/studio/trial';
import { FieldInput } from '../../components/FieldInput';
import { Button, FormField, Modal, Tabs } from '../../components/ui';
import { ScenarioCompare, useScenarios } from './ScenarioCompare';
import { ABANDON_LABEL, abandonConfirm, TRY_LABEL } from './mots-methodes';
import {
  cardsOutsideBoards,
  LINKED_NOT_TRIED,
  NOT_SHOWN,
  summaryLines,
  trialBoardViews,
  TRIAL_BOARD_NOTE,
  TRIAL_INTRO,
  TRIAL_RULES_NOTE,
  TRIAL_SIMULATION_LINK,
  type TrialCardView,
} from './trial-view';
import './studio-guided.css';
import { jsonEqual } from '../../../core/domain/canonical';
import { toIsoDate } from '../../../core/domain/dates';
import { changeField } from '../../../core/domain/field-rules';
import { useShownFields } from '../../components/use-shown-fields';
import { askConfirm } from '../../components/confirm-dialog';

export type TrialRefusal = Extract<TrialMoveResult, { ok: false }> & { to?: string };

export interface TrialActions {
  /** Vrai si la carte est ajoutée ; refusée, la saisie reste à l'écran. */
  addCard(input: { typeKey: string; title: string; fields: Record<string, unknown> }): boolean;
  move(cardId: string, to: string, opts: { comment?: string | undefined; derogation?: { reason: string } | undefined; fields?: FieldValues | undefined }): void;
  place(boardKey: string, cardId: string, columnId: string): void;
  addColumns(boardKey: string, labels: string[]): boolean;
}

/** Type et valeurs d'une carte, pour les champs demandés au passage (D-596). */
function cardData(project: TrialProject, id: string): { type: ObjectTypeDef | undefined; values: FieldValues } {
  const card = project.cards.find((c) => c.id === id);
  return { type: project.def.objectTypes.find((t) => t.key === card?.typeKey), values: card?.fields ?? {} };
}

/* --------------------------------------------------------------------------------------------------- Une carte */

function CardBox({ card, type, values, refusal, actions, placeIn }: { card: TrialCardView; type: ObjectTypeDef | undefined; values: FieldValues; refusal: TrialRefusal | undefined; actions: TrialActions; placeIn?: { boardKey: string; columns: { id: string; label: string }[]; current: string } }) {
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState('');
  // D-596 : les champs demandés par les passages proposés, une seule fois chacun ; chaque passage n'emporte que les siens.
  const asked = [...new Set(card.options.flatMap((o) => (o.ask ?? []).map((a) => a.field)))].flatMap((k) => type?.fields.filter((f) => f.key === k) ?? []);
  const [answers, setAnswers] = useState<FieldValues>({});
  const given = { ...values, ...answers };
  const answersFor = (to: string): { fields?: FieldValues } => {
    const keys = (card.options.find((o) => o.to === to)?.ask ?? []).map((a) => a.field).filter((k) => answers[k] !== undefined);
    return keys.length ? { fields: Object.fromEntries(keys.map((k) => [k, answers[k]!])) } : {};
  };
  const needsComment = card.options.some((o) => o.commentRequired);
  return (
    <article className="trial-card" data-card={card.ref} aria-label={`Carte ${card.ref}`}>
      <strong>{card.ref}</strong> {card.title}
      <div className="muted small">
        {card.typeLabel}
        {card.stateLabel !== null && ` — ${card.stateLabel}`}
      </div>
      {card.fieldLines.length > 0 && <div className="small">{card.fieldLines.join(' · ')}</div>}
      {card.options.length > 0 && (
        <div className="trial-passages">
          {needsComment && (
            <label className="small">
              Commentaire (pour les passages qui en demandent un)
              <input value={comment} onChange={(e) => setComment(e.target.value)} />
            </label>
          )}
          {asked.map((f) => (
            <FormField key={f.key} label={`${f.label} (demandé par ${card.options.filter((o) => o.ask?.some((a) => a.field === f.key)).map((o) => `« ${o.label} »`).join(', ')})`} htmlFor={`trial-ask-${card.id}-${f.key}`}>
              <FieldInput def={{ ...f, required: false }} id={`trial-ask-${card.id}-${f.key}`} value={given[f.key]} siblings={given} onChange={(v) => setAnswers({ ...answers, [f.key]: v })} />
            </FormField>
          ))}
          {card.options.some((o) => o.linkedNotTried) && <p className="small" data-linked="true">{LINKED_NOT_TRIED}</p>}
          <div className="trial-options">
            {card.options.map((o) => (
              <Button key={o.to} size="sm" data-passage={o.to} aria-label={`${card.ref} : ${o.label}`} onClick={() => actions.move(card.id, o.to, { ...(comment.trim() !== '' ? { comment } : {}), ...answersFor(o.to) })}>
                {o.label}
              </Button>
            ))}
          </div>
        </div>
      )}
      {placeIn && placeIn.columns.length > 0 && (
        <label className="small">
          Placer dans la colonne
          <select value={placeIn.current} onChange={(e) => actions.place(placeIn.boardKey, card.id, e.target.value)}>
            {placeIn.columns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      )}
      {refusal && (
        <div className="banner banner-warning trial-refusal" role="status" data-refusal={card.ref}>
          <ul>
            {refusal.reasons.map((r, i) => (
              <li key={i} data-reason="true">{r}</li>
            ))}
          </ul>
          {refusal.derogable && refusal.to !== undefined && (
            <div>
              <label className="small">
                Motif de l’exception justifiée
                <input value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <Button size="sm" disabled={reason.trim() === ''} onClick={() => actions.move(card.id, refusal.to!, { ...(comment.trim() !== '' ? { comment } : {}), derogation: { reason }, ...answersFor(refusal.to!) })}>
                Passer avec une exception justifiée
              </Button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}

/* ------------------------------------------------------------------------------------------------ Ajouter une carte */

/** Valeurs qui restent quand on change de type d'élément : celles d'un même champ, du même genre et avec les mêmes choix. */
export function sharedFields(from: readonly FieldDef[], to: readonly FieldDef[], values: Record<string, FieldValue>): Record<string, FieldValue> {
  const same = (key: string) => {
    const [a, b] = [from.find((f) => f.key === key), to.find((f) => f.key === key)];
    return !!a && !!b && a.type === b.type && a.refType === b.refType && jsonEqual(a.options ?? [], b.options ?? []);
  };
  return Object.fromEntries(Object.entries(values).filter(([key]) => same(key)));
}

function AddCardForm({ def, onAdd, issues }: { def: MethodDefinition; onAdd: TrialActions['addCard']; issues: string[] }) {
  const [typeKey, setTypeKey] = useState(def.objectTypes[0]?.key ?? '');
  const [title, setTitle] = useState('');
  const [fields, setFields] = useState<Record<string, FieldValue>>({});
  const type = def.objectTypes.find((t) => t.key === typeKey);
  const shown = useShownFields(type?.fields ?? [], fields, { title, state: def.workflows.find((w) => w.key === type?.workflow)?.initial ?? null }, typeKey);
  if (!type) return <p className="muted">Cette méthode n’a encore aucune sorte d’élément : ajoutez-en dans les réglages avancés, partie « Types d’éléments ».</p>;
  return (
    <section className="trial-add" aria-label="Ajouter une carte">
      <h4>Ajouter une carte</h4>
      <div className="trial-add-grid">
        <FormField label="Sorte d’élément" htmlFor="trial-type">
          <select
            id="trial-type"
            value={typeKey}
            onChange={(e) => {
              const next = def.objectTypes.find((t) => t.key === e.target.value);
              setTypeKey(e.target.value);
              setFields(sharedFields(type.fields, next?.fields ?? [], fields));
            }}
          >
            {def.objectTypes.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={type.titleLabel ?? 'Titre'} htmlFor="trial-title">
          <input id="trial-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </FormField>
        {shown.map((f) => (
          <FormField key={f.key} label={f.label} htmlFor={`trial-f-${f.key}`}>
            <FieldInput def={f} id={`trial-f-${f.key}`} value={fields[f.key]} siblings={fields} onChange={(v) => setFields(changeField(type.fields, fields, f.key, v))} />
          </FormField>
        ))}
      </div>
      <Button
        variant="primary"
        size="sm"
        onClick={() => {
          if (!onAdd({ typeKey, title, fields })) return;
          setTitle('');
          setFields({});
        }}
      >
        Ajouter la carte
      </Button>
      {issues.length > 0 && (
        <div className="banner banner-warning" role="status">
          <ul>
            {issues.map((m, i) => (
              <li key={i} data-reason="add">{m}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function AddColumns({ boardKey, onAdd }: { boardKey: string; onAdd: TrialActions['addColumns'] }) {
  const [names, setNames] = useState('');
  return (
    <div className="trial-add-columns">
      <h5>Ajouter des colonnes</h5>
      <label className="small">
        Noms des colonnes à ajouter (un par ligne)
        <textarea rows={3} value={names} onChange={(e) => setNames(e.target.value)} />
      </label>
      <Button
        size="sm"
        disabled={names.trim() === ''}
        onClick={() => {
          if (onAdd(boardKey, names.split('\n'))) setNames('');
        }}
      >
        Ajouter les colonnes
      </Button>
    </div>
  );
}

/* ----------------------------------------------------------------------------------------------------- Le contenu */

/** Contenu de la fenêtre (rendu pur : essayé en rendu statique). */
export function TrialBody({
  project,
  today,
  refusals,
  actions,
  addIssues = [],
  notice = null,
}: {
  project: TrialProject;
  today: string;
  refusals: Record<string, TrialRefusal>;
  actions: TrialActions;
  addIssues?: string[];
  notice?: string | null;
}) {
  const boards = trialBoardViews(project);
  const outside = cardsOutsideBoards(project);
  const lines = summaryLines(project, today);
  return (
    <div className="trial">
      <p>{TRIAL_INTRO}</p>
      <p className="muted">{TRIAL_RULES_NOTE}</p>
      <p className="muted">{TRIAL_BOARD_NOTE}</p>
      <p className="muted">{TRIAL_SIMULATION_LINK}</p>
      {notice !== null && (
        <div className="banner banner-warning" role="status" data-notice="true">
          {notice}
        </div>
      )}
      <AddCardForm key={project.def.key} def={project.def} onAdd={actions.addCard} issues={addIssues} />
      {boards.map((b) => (
        <section key={b.board.key} className="trial-board" aria-label={`Tableau ${b.board.label}`} data-board={b.board.key}>
          <h4>{b.board.label}</h4>
          <div className="trial-columns">
            {b.columns.map((c) => (
              <div key={c.id || 'provisoire'} className="trial-column" data-column={c.id || 'provisoire'}>
                <h5>{c.label}</h5>
                {c.cards.length === 0 && <p className="muted small">Aucune carte.</p>}
                {c.cards.map((card) => (
                  <CardBox
                    key={card.id}
                    card={card}
                    {...cardData(project, card.id)}
                    refusal={refusals[card.id]}
                    actions={actions}
                    {...(b.board.mode === 'free' ? { placeIn: { boardKey: b.board.key, columns: b.columns.filter((x) => !x.provisional).map((x) => ({ id: x.id, label: x.label })), current: c.id } } : {})}
                  />
                ))}
              </div>
            ))}
          </div>
          {b.canAddColumns && (
            <>
              {b.columns.every((c) => c.provisional) && <p className="muted small">Ce tableau n’a pas encore de colonne : ajoutez-en pour y ranger vos cartes.</p>}
              <AddColumns boardKey={b.board.key} onAdd={actions.addColumns} />
            </>
          )}
        </section>
      ))}
      {outside.length > 0 && (
        <section className="trial-board" aria-label="Autres cartes">
          <h4>Autres cartes</h4>
          {outside.map((card) => (
            <CardBox key={card.id} card={card} {...cardData(project, card.id)} refusal={refusals[card.id]} actions={actions} />
          ))}
        </section>
      )}
      <section aria-label="Compteurs">
        <h4>Compteurs</h4>
        {lines.length === 0 ? (
          <p className="muted">Ajoutez une carte pour voir les compteurs.</p>
        ) : (
          <ul>
            {lines.map((l, i) => (
              <li key={i}>{l}</li>
            ))}
          </ul>
        )}
      </section>
      <section aria-label="Ce que cet essai ne montre pas">
        <h4>Ce que cet essai ne montre pas</h4>
        <ul>
          {NOT_SHOWN.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/* ----------------------------------------------------------------------------------------------------- Fenêtre */

/**
 * Fenêtre « Essayer ma méthode », sur la définition affichée (enregistrée ou non). L'état de l'essai (cartes, colonnes) n'existe
 * que dans cette fenêtre. « Abandonner ce brouillon » : l'appelant archive.
 */
export function TrialPanel({
  def,
  onClose,
  onPublish,
  onAbandon,
}: {
  def: MethodDefinition;
  onClose: () => void;
  onPublish: () => void;
  onAbandon: () => void;
}) {
  const [project, setProject] = useState<TrialProject>(() => newTrialProject(def));
  const [refusals, setRefusals] = useState<Record<string, TrialRefusal>>({});
  const [addIssues, setAddIssues] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const today = toIsoDate(new Date());
  // SM-23 : les scénarios (E10) à côté des cartes. Une méthode sans étape ni document ni réunion attendus garde l'essai d'avant, sans onglets.
  const withScenarios = scenarioMaterial(def);
  const [tab, setTab] = useState<'scenarios' | 'cards'>(() => (scenarioFirst(def) ? 'scenarios' : 'cards'));
  const scenarios = useScenarios(def);

  const actions: TrialActions = {
    addCard: (input) => {
      const r = addTrialCard(project, input);
      if (!r.ok) {
        setAddIssues(r.issues?.map((i) => i.message) ?? [r.message]);
        return false;
      }
      setAddIssues([]);
      setNotice(null);
      setProject(r.project);
      return true;
    },
    move: (cardId, to, opts) => {
      const r = moveTrialCard(project, cardId, to, { ...opts, today });
      setNotice(null);
      if (!r.ok) {
        setRefusals({ ...refusals, [cardId]: { ...r, to } });
        return;
      }
      const { [cardId]: _done, ...rest } = refusals;
      setRefusals(rest);
      setProject(r.project);
    },
    place: (boardKey, cardId, columnId) => {
      const r = placeTrialCard(project, boardKey, cardId, columnId);
      if (!r.ok) setNotice(r.message);
      else {
        setNotice(null);
        setProject(r.project);
      }
    },
    addColumns: (boardKey, labels) => {
      const r = addTrialColumns(project, boardKey, labels);
      if (!r.ok) setNotice(r.message);
      else {
        setNotice(null);
        setProject(r.project);
      }
      return r.ok;
    },
  };

  return (
    <Modal
      title={TRY_LABEL}
      onClose={onClose}
      // Projet d'essai jetable : rien de ce qui y est tapé n'est à garder.
      ownQuestion
      wide
      footer={
        <>
          <Button onClick={onClose}>Fermer</Button>
          <Button onClick={onClose}>Continuer à modifier</Button>
          <Button variant="primary" onClick={onPublish}>
            Publier…
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              void askConfirm({ title: 'Archiver ce brouillon ?', message: abandonConfirm(def.name, def.version), confirmLabel: 'Archiver le brouillon', cancelLabel: 'Garder le brouillon' }).then((yes) => {
                if (yes) onAbandon();
              });
            }}
          >
            {ABANDON_LABEL}
          </Button>
        </>
      }
    >
      {withScenarios ? (
        <Tabs
          label="Façons d’essayer la méthode"
          tabs={[
            { key: 'scenarios' as const, label: 'Scénarios' },
            { key: 'cards' as const, label: 'Cartes' },
          ]}
          active={tab}
          onChange={setTab}
        >
          {tab === 'scenarios' ? (
            <ScenarioCompare def={def} scenarios={scenarios.scenarios} actions={scenarios.actions} />
          ) : (
            <TrialBody project={project} today={today} refusals={refusals} actions={actions} addIssues={addIssues} notice={notice} />
          )}
        </Tabs>
      ) : (
        <TrialBody project={project} today={today} refusals={refusals} actions={actions} addIssues={addIssues} notice={notice} />
      )}
    </Modal>
  );
}
