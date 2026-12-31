/**
 * Communications prêtes à copier (COM-1a, UC-23 à UC-25, UC-32) : modèle, variables et formats de rendu.
 * Noyau pur : aucun accès à la base, à l'horloge ni au presse-papiers ; aucun envoi, aucune planification.
 *
 * Un modèle = un titre (pour le retrouver), un objet et un corps. Le corps est du texte simple avec trois
 * mises en forme : `## Titre` (intertitre), `- élément` (puce) et des variables `{{nom}}`. Une variable dont la
 * valeur est absente est rendue « à compléter », jamais inventée.
 */

export const TO_COMPLETE = 'à compléter';

/** Formats choisis à la copie (décision RC-10) : « Word » = collage riche HTML (décision D3 par défaut). */
export const COMMUNICATION_FORMATS = ['text', 'mail', 'teams', 'rich'] as const;
export type CommunicationFormat = (typeof COMMUNICATION_FORMATS)[number];

export const COMMUNICATION_FORMAT_LABELS: Record<CommunicationFormat, string> = {
  text: 'Texte brut',
  mail: 'Mail (objet + corps)',
  teams: 'Teams (Markdown simple)',
  rich: 'Word (mise en forme riche)',
};

export interface CommunicationTemplate {
  title: string;
  subject: string;
  body: string;
}

export interface ContextSection {
  title: string;
  body: string;
}

/** Valeur d'une variable : `null` = absente (rendue « à compléter »). */
export type VariableValue =
  | { kind: 'text'; value: string | null }
  /** `items` vide : la liste est connue et vide, `empty` est alors la phrase affichée (ce n'est pas une valeur absente). */
  | { kind: 'list'; items: string[] | null; empty: string }
  | { kind: 'sections'; sections: ContextSection[] | null };

export type CommunicationContext = Record<string, VariableValue>;

export interface CommunicationVariable {
  name: string;
  label: string;
  description: string;
}

/** Variables connues, dans l'ordre proposé à la personne qui rédige un modèle. */
export const COMMUNICATION_VARIABLES: readonly CommunicationVariable[] = [
  { name: 'projet', label: 'Projet', description: 'Nom du projet (avec son code s’il existe).' },
  { name: 'phase', label: 'Étape', description: 'Étape courante du projet.' },
  { name: 'date', label: 'Date', description: 'Date du jour.' },
  { name: 'auteur', label: 'Auteur', description: 'Nom de la personne qui rédige la communication.' },
  { name: 'avancement', label: 'Avancement', description: 'Part des éléments terminés (annulés exclus).' },
  { name: 'retards', label: 'Retards', description: 'Éléments ouverts dont l’échéance est dépassée (liste à puces).' },
  { name: 'blocages', label: 'Éléments bloqués', description: 'Éléments dans un état bloqué (liste à puces).' },
  { name: 'decisions_attendues', label: 'Décisions attendues', description: 'Décisions ouvertes (liste à puces).' },
  { name: 'prochaine_reunion', label: 'Prochaine réunion', description: 'Prochaine réunion ouverte à venir.' },
  { name: 'prochaine_action', label: 'Prochaine action', description: 'Prochaine action ouverte non bloquée.' },
  { name: 'responsable', label: 'Responsable', description: 'Personne choisie pour une relance.' },
  { name: 'retards_responsable', label: 'Retards du responsable', description: 'Éléments en retard du responsable choisi (liste à puces).' },
  { name: 'risques', label: 'Risques ouverts', description: 'Risques ouverts, du plus critique au moins critique, puis les opportunités à part (liste à puces).' },
  { name: 'reunion', label: 'Réunion', description: 'Titre de la réunion du compte rendu.' },
  { name: 'version_compte_rendu', label: 'Version du compte rendu', description: 'Numéro et date de publication de la version reprise.' },
  { name: 'compte_rendu', label: 'Compte rendu', description: 'Sections de la dernière version publiée du compte rendu (aucun second générateur).' },
  // BAO-7 (D-259) : valeurs du dernier point d'avancement, calculées par le serveur (`report.latest`) ; absentes sans point.
  { name: 'meteo', label: 'Météo', description: 'Météo du dernier point d’avancement, choisie par une personne (symbole, mot et date du point).' },
  { name: 'meteo_commentaire', label: 'Commentaire de la météo', description: 'Commentaire du dernier point d’avancement.' },
  { name: 'fait_depuis', label: 'Fait depuis le dernier point', description: 'Éléments terminés, nouveaux, commencés, rouverts ou annulés, échéances déplacées, nombre d’éléments retirés depuis le point précédent (liste à puces).' },
  { name: 'ecarts', label: 'Écarts', description: 'Écarts de dates à la dernière référence et totaux du budget au jour du point (liste à puces).' },
];

export const COMMUNICATION_VARIABLE_NAMES: ReadonlySet<string> = new Set(COMMUNICATION_VARIABLES.map((v) => v.name));

/** Communication standard fournie par l'application (en code, jamais une règle : brouillon à valider). */
export interface StandardCommunication extends CommunicationTemplate {
  key: string;
  /** À quoi sert la communication, en une phrase. */
  purpose: string;
}
