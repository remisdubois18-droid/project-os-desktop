/**
 * Recherche par le sens, sans modèle (US-049, D-354) : d'une question écrite en français, tirer les **idées** à chercher
 * dans tous les projets, puis classer ce que la recherche plein texte a trouvé pour chacune. Fonctions **pures** : ni
 * base, ni réseau, ni heure.
 *
 * - Une **idée** est un mot utile de la question, ramené à sa racine (« prestataires » → « prestatair »), ou un groupe de
 *   mots voisins du vocabulaire de projet (« retard », « en retard », « glissement », « décalé »…) : la recherche plein
 *   texte trouve un mot **contenu** dans le texte, une racine trouve donc ses formes (pluriel, féminin, participe).
 * - Les mots vides (articles, mots de question, verbes d'usage) ne sont pas cherchés.
 * - Le classement donne plus de poids à une idée rare (trouvée dans peu d'éléments) qu'à une idée commune, additionne les
 *   idées qu'un même élément porte, et favorise les éléments d'un projet nommé dans la question.
 *
 * Aucun « embedding » ni modèle : le résultat est le même sur chaque poste, s'explique et se mesure (jeu d'évaluation
 * `tests/unit/d354-recherche-par-le-sens.test.ts`). Un modèle local de sens pourra s'ajouter ensuite, en option.
 */
import { foldText } from '../domain/text';

/** Nombre maximal d'idées cherchées pour une question. */
export const QUESTION_CONCEPTS_MAX = 8;
/** Nombre maximal de mots cherchés en tout (une recherche par mot). */
export const QUESTION_TERMS_MAX = 18;
/** Longueur minimale d'une racine cherchée (au-dessous, trop de bruit). */
const STEM_MIN = 4;

/** Mots qui ne portent pas l'idée de la question (pliés : sans accents ni casse). */
const STOPWORDS = new Set(
  (
    'a ai aie aies ait alors au aucun aucune aupres aussi autre autres aux avec avoir avons ayant bien car ce ceci cela celle celles celui ces cet cette ceux chaque chez comme comment ' +
    'dans de des depuis deja doit doivent donc dont du elle elles en encore entre est et etaient etait ete etre eu eux faire fais fait faites faut il ils je la le les leur leurs lui ' +
    'ma mais me meme mes moi mon ne ni nos notre nous on ont ou par parmi pas peu peut peuvent plus pour pourquoi quand que quel quelle quelles quels qui quoi sa sans se ses si son ' +
    'sont sous suis sur ta te tes toi ton tous tout toute toutes tres tu un une vos votre vous y ' +
    'combien quelles quelle lesquels lesquelles ou est-ce qu est-ce cest il-y-a ya ' +
    'donne donner dis dire montre montrer liste lister indique indiquer resume resumer explique expliquer cherche chercher trouve trouver ' +
    'projet projets element elements chose choses point points etat etats sujet sujets cas info infos information informations ' +
    'mon ma mes nos actuel actuelle actuellement maintenant aujourd hui aujourdhui moment niveau lieu prevu prevue'
  ).split(/\s+/),
);

/**
 * Vocabulaire de projet : chaque groupe réunit des mots voisins (déjà ramenés à leur racine pliée). Une question qui en
 * porte un cherche tout le groupe, compté comme **une seule** idée. Liste courte et lisible, à enrichir par l'usage.
 */
export const CONCEPT_GROUPS: readonly { key: string; terms: readonly string[] }[] = [
  { key: 'retard', terms: ['retard', 'glissement', 'decal', 'depasse', 'report'] },
  { key: 'echeance', terms: ['echeance', 'date limite', 'deadline', 'butoir', 'delai'] },
  { key: 'budget', terms: ['budget', 'cout', 'depense', 'montant', 'enveloppe', 'financ'] },
  { key: 'risque', terms: ['risque', 'menace', 'alerte', 'vigilance'] },
  { key: 'probleme', terms: ['problem', 'incident', 'anomal', 'blocage', 'bloque', 'difficult'] },
  { key: 'decision', terms: ['decision', 'arbitrage', 'decid', 'trancher'] },
  { key: 'reunion', terms: ['reunion', 'comite', 'copil', 'atelier', 'seance'] },
  { key: 'compte-rendu', terms: ['compte rendu', 'compte-rendu', 'proces-verbal', 'releve de decision'] },
  { key: 'livrable', terms: ['livrable', 'livraison', 'document', 'dossier'] },
  { key: 'prestataire', terms: ['prestatair', 'fournisseur', 'titulaire', 'sous-trait', 'editeur'] },
  { key: 'marche', terms: ['marche public', 'appel d\'offre', 'consultation', 'contrat', 'commande', 'bon de commande'] },
  { key: 'recette', terms: ['recette', 'test', 'validation', 'verification', 'reserve'] },
  { key: 'mise-en-production', terms: ['mise en production', 'deploiement', 'bascule', 'mise en service', 'go live'] },
  { key: 'planning', terms: ['planning', 'calendrier', 'jalon', 'phase', 'etape'] },
  { key: 'action', terms: ['action', 'tache', 'a faire'] },
  { key: 'formation', terms: ['formation', 'former', 'accompagnement', 'conduite du changement'] },
  { key: 'securite', terms: ['securite', 'rgpd', 'donnees personnelles', 'cyber', 'sauvegarde'] },
  { key: 'reseau', terms: ['reseau', 'fibre', 'wifi', 'infrastructure', 'serveur'] },
  { key: 'logiciel', terms: ['logiciel', 'application', 'outil', 'progiciel', 'licence'] },
  { key: 'materiel', terms: ['materiel', 'poste de travail', 'ordinateur', 'imprimante', 'equipement'] },
  { key: 'personne', terms: ['responsable', 'referent', 'pilote', 'chef de projet', 'interlocuteur'] },
  { key: 'utilisateur', terms: ['utilisateur', 'agent', 'usager', 'metier', 'service'] },
  { key: 'migration', terms: ['migration', 'reprise de donnees', 'transfert', 'import'] },
  { key: 'changement', terms: ['changement', 'modification', 'evolution', 'avenant'] },
  { key: 'qualite', terms: ['qualite', 'conformite', 'exigence', 'non-conformite'] },
  { key: 'partie-prenante', terms: ['partie prenante', 'elu', 'direction', 'sponsor', 'commanditaire'] },
];

/** Mot (déjà ramené à sa racine) → groupe qui le contient. */
const GROUP_OF = (() => {
  const m = new Map<string, (typeof CONCEPT_GROUPS)[number]>();
  for (const g of CONCEPT_GROUPS) for (const t of g.terms) if (!t.includes(' ')) m.set(t, g);
  return m;
})();

/** Pliage des mots de la question : sans accents ni casse, « œ » et « æ » écrits en deux lettres. */
const fold = (s: string) => foldText(s).replace(/œ/g, 'oe').replace(/æ/g, 'ae');

/**
 * Racine française légère (pluriel, féminin, quelques suffixes courants) : assez courte pour que la recherche « contenu
 * dans » trouve les autres formes, jamais sous `STEM_MIN` lettres. Mot déjà plié.
 */
export function stem(word: string): string {
  let w = word;
  const cut = (suffix: string, keep = '') => {
    if (w.endsWith(suffix) && w.length - suffix.length + keep.length >= STEM_MIN) {
      w = w.slice(0, w.length - suffix.length) + keep;
      return true;
    }
    return false;
  };
  // Pluriels et féminins.
  if (!cut('aux', 'a') && !cut('x')) cut('s');
  // Suffixes (le premier qui s'applique).
  for (const [suffix, keep] of [
    ['issements', 'iss'],
    ['issement', 'iss'],
    ['ements', ''],
    ['ement', ''],
    ['ations', 'at'],
    ['ation', 'at'],
    ['ateurs', 'at'],
    ['ateur', 'at'],
    ['atrice', 'at'],
    ['euses', 'eu'],
    ['euse', 'eu'],
    ['ees', ''],
    ['ee', ''],
    ['es', ''],
    ['e', ''],
    ['er', ''],
  ] as const) {
    if (cut(suffix, keep)) break;
  }
  return w;
}

/** Idée tirée de la question : les mots à chercher et ce qui l'a fait naître. */
export interface QuestionConcept {
  /** Clé stable : celle du groupe, ou la racine du mot. */
  key: string;
  /** Mots à chercher (pliés ; au moins trois lettres chacun). */
  terms: string[];
  /** Mot de la question d'où vient l'idée (tel que plié). */
  from: string;
}

/** Les mots de la question, pliés et découpés (apostrophes et tirets séparent : « l'échéance » → « l », « echeance »). */
export function questionWords(question: string): string[] {
  return fold(question)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);
}

/**
 * Idées d'une question, dans l'ordre où elles apparaissent ; au plus `QUESTION_CONCEPTS_MAX` idées et
 * `QUESTION_TERMS_MAX` mots cherchés en tout. Les expressions du vocabulaire (« mise en production ») sont reconnues
 * dans la question entière avant les mots seuls.
 */
export function questionConcepts(question: string): QuestionConcept[] {
  const folded = ` ${questionWords(question).join(' ')} `;
  const out: QuestionConcept[] = [];
  const seen = new Set<string>();
  let budget = QUESTION_TERMS_MAX;
  const push = (c: QuestionConcept) => {
    if (seen.has(c.key) || out.length >= QUESTION_CONCEPTS_MAX || budget <= 0) return;
    const terms = [...new Set(c.terms)].filter((t) => t.length >= 3).slice(0, budget);
    if (!terms.length) return;
    budget -= terms.length;
    seen.add(c.key);
    out.push({ ...c, terms });
  };
  // Expressions de plusieurs mots d'abord, à leur place dans la question.
  const phrases: { at: number; end: number; c: QuestionConcept }[] = [];
  for (const g of CONCEPT_GROUPS) {
    for (const t of g.terms) {
      if (!t.includes(' ')) continue;
      const phrase = ` ${t.replace(/[^a-z0-9]+/g, ' ')} `;
      const at = folded.indexOf(phrase);
      if (at >= 0) phrases.push({ at, end: at + phrase.length - 1, c: { key: g.key, terms: [...g.terms], from: t } });
    }
  }
  const words = folded.trim().split(' ').filter(Boolean);
  const items: { at: number; c: QuestionConcept }[] = [...phrases];
  let pos = 1;
  for (const w of words) {
    const at = pos;
    pos += w.length + 1;
    if (STOPWORDS.has(w) || (/^\d+$/.test(w) && w.length < 4)) continue;
    // Mot d'une expression déjà reconnue : l'expression le porte.
    if (phrases.some((ph) => at >= ph.at && at < ph.end)) continue;
    const root = stem(w);
    const group = GROUP_OF.get(root) ?? GROUP_OF.get(w) ?? [...GROUP_OF.entries()].find(([t]) => (t.length >= 5 && root.startsWith(t)) || (root.length >= 5 && t.startsWith(root)))?.[1];
    if (group) items.push({ at, c: { key: group.key, terms: [root.length >= 3 ? root : w, ...group.terms], from: w } });
    else if (root.length >= 3) items.push({ at, c: { key: root, terms: [root], from: w } });
  }
  items.sort((a, b) => a.at - b.at);
  for (const { c } of items) push(c);
  return out;
}

/** Poids d'une idée tirée de la question précédente, puis de celle d'avant (la question posée vaut 1). */
const PREVIOUS_WEIGHTS = [0.5, 0.25] as const;

/**
 * Idées d'une question dans une conversation : celles de la question posée d'abord, puis, dans les mêmes bornes, celles des deux
 * questions précédentes (`previous`, de la plus ancienne à la plus récente) avec un poids plus faible — « Et à quelle date se
 * tient-il ? » cherche encore le comité dont on parlait.
 */
export function conversationConcepts(question: string, previous: readonly string[]): (QuestionConcept & { weight: number })[] {
  const out = questionConcepts(question).map((c) => ({ ...c, weight: 1 }));
  let budget = QUESTION_TERMS_MAX - out.reduce((n, c) => n + c.terms.length, 0);
  PREVIOUS_WEIGHTS.forEach((weight, i) => {
    for (const c of questionConcepts(previous[previous.length - 1 - i] ?? '')) {
      if (out.length >= QUESTION_CONCEPTS_MAX || budget <= 0 || out.some((x) => x.key === c.key)) continue;
      const terms = c.terms.slice(0, budget);
      budget -= terms.length;
      out.push({ ...c, terms, weight });
    }
  });
  return out;
}

/** Élément trouvé par la recherche pour un mot cherché (forme réduite d'une ligne de `search.run`). */
export interface FoundHit {
  /** Clé unique de l'élément trouvé (`famille:identifiant`). */
  key: string;
  projectId: string;
  /** Rang de la ligne dans la réponse de la recherche pour ce mot (0 = la plus pertinente). */
  rank: number;
}

/** Élément classé : sa clé, son score et les idées qu'il porte. */
export interface RankedHit {
  key: string;
  projectId: string;
  score: number;
  concepts: string[];
}

/**
 * Classement des éléments trouvés. Pour chaque idée, un poids de rareté `ln(1 + N / n)` (N : éléments trouvés en tout,
 * n : éléments trouvés pour cette idée) ; un élément cumule les poids des idées qu'il porte, plus un petit bonus pour
 * son rang dans la recherche ; ses points sont multipliés par 1,5 s'il appartient à un projet nommé dans la question.
 * `weight` : poids d'une idée d'une question précédente (`conversationConcepts`), 1 par défaut.
 * Ordre stable : score, puis nombre d'idées, puis clé.
 */
export function rankFound(found: readonly { concept: string; hits: readonly FoundHit[]; weight?: number }[], namedProjects: ReadonlySet<string> = new Set()): RankedHit[] {
  const perConcept = new Map<string, Map<string, FoundHit>>();
  const all = new Map<string, string>();
  for (const f of found) {
    const m = perConcept.get(f.concept) ?? new Map<string, FoundHit>();
    for (const h of f.hits) {
      const prev = m.get(h.key);
      if (!prev || h.rank < prev.rank) m.set(h.key, h);
      all.set(h.key, h.projectId);
    }
    perConcept.set(f.concept, m);
  }
  const n = all.size;
  const scores = new Map<string, RankedHit>();
  for (const [concept, hits] of perConcept) {
    if (!hits.size) continue;
    const lowered = found.find((f) => f.concept === concept)?.weight ?? 1;
    const weight = lowered * Math.log(1 + n / hits.size);
    for (const h of hits.values()) {
      const r = scores.get(h.key) ?? { key: h.key, projectId: h.projectId, score: 0, concepts: [] };
      r.score += weight + (lowered * 0.2) / (1 + h.rank);
      r.concepts.push(concept);
      scores.set(h.key, r);
    }
  }
  const ranked = [...scores.values()].map((r) => ({ ...r, score: namedProjects.has(r.projectId) ? r.score * 1.5 : r.score }));
  return ranked.sort((a, b) => b.score - a.score || b.concepts.length - a.concepts.length || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}
