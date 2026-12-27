/** Une donnée de tâche affichée sous une forme (D-723) ; `late` : échéance dépassée, dit aussi en toutes lettres. */
export interface TaskFact {
  text: string;
  late?: boolean;
}
