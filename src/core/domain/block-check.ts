/** Contrôles communs aux blocs de module qui désignent des types, des champs et des statuts d'une méthode (D-799 à D-802). Fonctions pures. */
import type { Issue } from '../contracts/errors';
import type { FieldType, MethodDefinition, ObjectTypeDef, StateCategory } from '../contracts/method';
import { isLinkField } from './link-fields';
import { findWorkflow } from './method-model';

const KIND_WORDS: Partial<Record<FieldType, string>> = { date: 'une date', number: 'un nombre', person: 'une personne', people: 'plusieurs personnes', file: 'un fichier', text: 'un texte court', longtext: 'un texte long', enum: 'une liste de choix' };

/** Un statut annulé ne convient à aucun rôle : l'élément ne compterait plus. */
export const stateFits = (category: StateCategory, kind: 'open' | 'done'): boolean => (kind === 'done' ? category === 'done' : category !== 'done' && category !== 'cancelled');

/** Relève les problèmes d'un bloc ; chaque chemin commence par `prefix`. */
export class BlockCheck {
  readonly issues: Issue[] = [];
  constructor(
    private readonly prefix: string,
    private readonly def: MethodDefinition,
  ) {}

  add(path: string, message: string): void {
    this.issues.push({ path: `${this.prefix}.${path}`, message });
  }

  type(path: string, typeKey: string): ObjectTypeDef | null {
    const type = this.def.objectTypes.find((t) => t.key === typeKey);
    if (!type) this.add(path, `Type d’élément inconnu : ${typeKey}.`);
    return type ?? null;
  }

  /** `written` : l'application écrit dans ce champ, un champ calculé est donc refusé. */
  field(path: string, type: ObjectTypeDef, key: string | undefined, role: string, kinds: readonly FieldType[], written = false): void {
    if (key === undefined) return;
    const f = type.fields.find((x) => x.key === key);
    if (!f) this.add(path, `${role} : le champ « ${key} » n’existe pas dans le type « ${type.label} ».`);
    else if (!kinds.includes(f.type)) this.add(path, `${role} : le champ « ${f.label} » doit être ${kinds.map((k) => KIND_WORDS[k] ?? k).join(' ou ')}.`);
    else if (written && f.formula) this.add(path, `${role} : le champ « ${f.label} » se calcule seul, il ne peut pas être rempli ici.`);
  }

  /** Champ dont la valeur se lit telle quelle, texte ou liste, ou qui désigne n'importe quel élément du projet (D-791). */
  named(path: string, type: ObjectTypeDef, key: string | undefined, role: string): void {
    if (type.fields.find((x) => x.key === key)?.type !== 'reference') this.field(path, type, key, role, ['text', 'enum']);
  }

  /** Champ qui désigne un élément du type `target` ; `many` : plusieurs éléments sont aussi admis. */
  link(path: string, type: ObjectTypeDef, key: string | undefined, role: string, target: string, many = false): void {
    if (key === undefined) return;
    const f = type.fields.find((x) => x.key === key);
    if (!f) return this.add(path, `${role} : le champ « ${key} » n’existe pas dans le type « ${type.label} ».`);
    if (many ? isLinkField(f) : f.type === 'reference') {
      if (f.refType === target) return;
    }
    this.add(path, `${role} : le champ « ${f.label} » doit désigner un élément du type « ${this.def.objectTypes.find((t) => t.key === target)?.label ?? target} ».`);
  }

  state(path: string, type: ObjectTypeDef, key: string | undefined, role: string, kind: 'open' | 'done'): void {
    if (key === undefined) return;
    const state = findWorkflow(this.def, type.key)?.states.find((s) => s.key === key);
    if (!state) return this.add(path, `${role} : le statut « ${key} » n’existe pas dans le type « ${type.label} ».`);
    if (!stateFits(state.category, kind)) this.add(path, `${role} : le statut « ${state.label} » doit être un statut ${kind === 'done' ? 'terminé' : 'ni terminé ni annulé'}.`);
  }
}
