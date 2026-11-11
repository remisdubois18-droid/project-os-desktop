/**
 * Règles de la méthode « Si… alors… » dans le Studio (SM-22, §18, §19) : la liste, « Ajouter une règle de la méthode », « Choisir un
 * modèle », « Dupliquer », retrait. Un point lu par une condition n'est jamais visé (ARB-I-07) ; entre deux règles contraires,
 * « obligatoire » l'emporte et l'écran le dit.
 */
import type { MethodDefinition } from '../../../core/contracts/method';

export interface RulesEditorProps {
  def: MethodDefinition;
  canEdit: boolean;
  onChange: (def: MethodDefinition) => void;
}

export function RulesEditor(props: RulesEditorProps) {
  void props;
  return null;
}
