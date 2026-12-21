/**
 * Règles de la méthode « Si… alors… » dans le Studio (SM-22, §18, §19) : la liste, « Ajouter une règle de la méthode »,
 * « Choisir un modèle », « Dupliquer », retrait. Un point lu par une condition n'est jamais visé (ARB-I-07) ; entre deux règles
 * contraires, « obligatoire » l'emporte et l'écran le dit. Une règle de la méthode ne change jamais l'étape d'un projet ni une décision.
 */
import { useState, type ReactNode } from 'react';
import type { MethodDefinition } from '../../../core/contracts/method';
import { reconcileCriticality } from '../../../core/studio/criticality';
import { withProjectFields } from '../../../core/studio/form-layout';
import { addRule, duplicateRule, fieldRemovalRefusal, possibleContradictions, removeRule, ruleReadingField, rulesOf } from '../../../core/studio/rule-editing';
import { RULE_TEMPLATES, ruleFromTemplate } from '../../../core/studio/rule-templates';
import { Button } from '../../components/ui';
import type { FieldRefusal } from './FieldsEditor';
import { fid } from './paths';
import { RuleSentence } from './RuleSentence';

export interface RulesEditorProps {
  def: MethodDefinition;
  canEdit: boolean;
  onChange: (def: MethodDefinition) => void;
}

/** Un nom libre : « Nouvelle règle de la méthode », puis « … 2 », « … 3 ». */
function freeName(def: MethodDefinition, base: string, parens = false): string {
  const taken = new Set(rulesOf(def).map((r) => (r.label ?? '').trim().toLowerCase()));
  let name = base;
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = parens ? `${base} (${n})` : `${base} ${n}`;
  return name;
}

export function RulesEditor({ def, canEdit, onChange }: RulesEditorProps) {
  // Dernier refus de l'écran : il disparaît à l'action suivante.
  const [refusal, setRefusal] = useState<string | null>(null);
  const rules = rulesOf(def);
  const contradictions = possibleContradictions(def);
  const apply = (next: MethodDefinition) => {
    setRefusal(null);
    onChange(next);
  };
  const add = () => {
    const r = addRule(def, freeName(def, 'Nouvelle règle de la méthode'));
    if ('refused' in r) setRefusal(r.refused);
    else apply(r.def);
  };
  const fromTemplate = (key: string) => {
    const tpl = RULE_TEMPLATES.find((t) => t.key === key);
    const rule = tpl ? ruleFromTemplate(def, key, 'regle_modele') : null;
    if (!tpl || !rule) {
      if (tpl) setRefusal('Aucune question ou aucun point de la méthode ne correspond à ce modèle : ajoutez d’abord la question dans « Champs du projet ».');
      return;
    }
    const r = addRule(def, freeName(def, rule.label ?? tpl.label, true), { when: rule.when, then: rule.then });
    if ('refused' in r) setRefusal(r.refused);
    else apply(r.def);
  };

  return (
    <section className="studio-rules" data-rules aria-label="Règles de la méthode">
      <h3>Règles de la méthode</h3>
      <p className="muted small">
        Une règle de la méthode dit : si une réponse ou la décision d’un point est telle, alors un document, une réunion, une question ou un point devient obligatoire, devient facultatif, est ajouté ou est retiré.
        Elle ne change jamais l’étape d’un projet ni une décision déjà prise.
      </p>
      {refusal && (
        <p role="alert" className="banner banner-warning">
          {refusal}
        </p>
      )}
      {contradictions.map((c) => (
        <p key={c.targetId} role="note" className="banner banner-warning small" data-rule-contradiction>
          {c.text}
        </p>
      ))}
      {rules.length === 0 && <p className="muted small">{canEdit ? 'Aucune règle de la méthode : ajoutez-en une ci-dessous.' : 'Aucune règle de la méthode.'}</p>}
      {rules.map((r, i) => (
        <div key={r.id} id={fid('conditionalRules', i)} tabIndex={-1}>
        <RuleSentence
          def={def}
          rule={r}
          canEdit={canEdit}
          onChange={apply}
          onDuplicate={() => {
            const d = duplicateRule(def, r.id);
            if ('refused' in d) setRefusal(d.refused);
            else apply(d.def);
          }}
          onRemove={() => apply(removeRule(def, r.id))}
        />
        </div>
      ))}
      {canEdit && (
        <div className="studio-card-actions" role="group" aria-label="Ajouter une règle de la méthode">
          <Button onClick={add}>Ajouter une règle de la méthode</Button>{' '}
          <select
            aria-label="Choisir un modèle de règle de la méthode"
            value=""
            onChange={(e) => {
              if (e.target.value) fromTemplate(e.target.value);
            }}
          >
            <option value="">Choisir un modèle…</option>
            {RULE_TEMPLATES.map((t) => (
              <option key={t.key} value={t.key} title={t.help}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
      )}
    </section>
  );
}

/**
 * Le retrait d'une question sous « Champs du projet » (SM-22, §40) passe par ici ; l'éditeur des règles a son onglet (SM-29, Demande D2 de SM-22). Une question lue (ou visée)
 * par une règle de la méthode ne se retire pas : le refus nomme la règle de la méthode et reste écrit à l'écran, rien n'est retiré.
 * STU-03 : le refus est rendu à la liste des questions, qui l'affiche sous la question concernée (plus en bas de la liste, hors de
 * l'écran) avec un lien « Aller à la règle de la méthode ». `children` reçoit le retrait à brancher et le refus à montrer.
 */
export function ProjectFieldsRules({
  def,
  onChange,
  onGoToRule,
  children,
}: {
  def: MethodDefinition;
  onChange: (def: MethodDefinition) => void;
  /** Mène à la règle en cause (chemin `conditionalRules[i]`) ; sans lui, le refus n'a pas de lien. */
  onGoToRule?: ((path: string) => void) | undefined;
  children: (onRemoveField: (key: string) => void, refusal: FieldRefusal | null) => ReactNode;
}) {
  const [refusal, setRefusal] = useState<FieldRefusal | null>(null);
  const remove = (key: string) => {
    const refused = fieldRemovalRefusal(def, key);
    if (refused) {
      const rules = rulesOf(def);
      const reading = ruleReadingField(def, key);
      const at = reading ? rules.findIndex((r) => r.id === reading.id) : rules.findIndex((r) => r.then.some((e) => e.target.kind === 'projectField' && e.target.id === key));
      // Objet neuf à chaque refus : un second clic sur « Retirer » redonne le focus au message.
      return setRefusal({ key, text: refused.refused, ...(onGoToRule && at >= 0 ? { onGo: () => onGoToRule(`conditionalRules[${at}]`) } : {}) });
    }
    setRefusal(null);
    onChange(reconcileCriticality(withProjectFields(def, def.projectFields.filter((f) => f.key !== key))));
  };
  // Le refus ne vaut que tant que la question existe et reste refusée (une règle modifiée entre-temps le lève).
  const shown = refusal && def.projectFields.some((f) => f.key === refusal.key) && fieldRemovalRefusal(def, refusal.key) ? refusal : null;
  return <>{children(remove, shown)}</>;
}
