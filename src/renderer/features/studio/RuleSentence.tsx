/**
 * Une règle de la méthode en phrase (SM-22, §18) : SI [question] [est / au moins] [valeur] ALORS [élément] [devient obligatoire…].
 * Sans syntaxe : listes à choisir, « ET » ou « OU » après « Ajouter une condition ». Aucune clé technique à l'écran.
 */
import type { MethodDefinition } from '../../../core/contracts/method';
import type { ConditionalRule } from '../../../core/contracts/method-v2';

export interface RuleSentenceProps {
  def: MethodDefinition;
  rule: ConditionalRule;
  canEdit: boolean;
  onChange: (def: MethodDefinition) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}

export function RuleSentence(props: RuleSentenceProps) {
  void props;
  return null;
}
