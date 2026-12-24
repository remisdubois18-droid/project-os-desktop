/** Genres de lien proposés dans le Studio, avec leurs mots : une condition ou une section ne se règle jamais avec un mot interne (G-studio-2 et 5). */
export const LINK_CHOICES: readonly { kind: string; label: string }[] = [
  { kind: 'produced_by', label: 'Issu de la réunion' },
  { kind: 'decided_in', label: 'Décision prise en réunion' },
  { kind: 'relates', label: 'Lien simple entre deux éléments' },
  { kind: 'depends_on', label: 'Dépendance' },
  { kind: 'delivered_by', label: 'Livrable porté par le document' },
  { kind: 'supersedes', label: 'Décision remplacée par une autre' },
  { kind: 'reserve_on', label: 'Réserve sur un livrable' },
];

/** Les choix, avec le genre déjà écrit dans la méthode s'il n'est pas dans la liste : il se lit et se garde. */
export function linkChoices(current?: string): { kind: string; label: string }[] {
  return !current || LINK_CHOICES.some((c) => c.kind === current) ? [...LINK_CHOICES] : [...LINK_CHOICES, { kind: current, label: `Autre genre : « ${current} »` }];
}
