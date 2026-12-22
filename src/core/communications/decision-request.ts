/**
 * Demande de décision d'un jalon, prête à copier (mandat D-288, EXT-A-5 ; D-290 Q19 : pas de suivi dans la V1, un message à copier).
 * Fonction pure : part du texte standard « Demande de décision » (`standardCommunication('decision')`, inchangé), complète l'objet par
 * le nom du jalon, salue le décideur par son nom et remplace le bloc `{{decisions_attendues}}` par les lignes du jalon : destinataire,
 * jalon, documents contrôlés et version à transmettre, preuve exigée, ce qui manque. Le rendu passe par `renderCommunication` avec les
 * seules variables `projet`, `date` et `auteur` ; aucun standard nouveau, aucune variable nouvelle.
 *
 * Rien n'est écrit, rien n'est envoyé, aucune trace : la personne copie le message et le colle dans sa messagerie.
 * Garde-fous : sans personne nommée au rôle décideur, aucun message (`null`) ; « Ce qui manque » reprend le texte du noyau ; tout texte
 * saisi est neutralisé (`{{` devient `{ {`).
 */
import { standardCommunication } from './library';
import { type CommunicationContext, type CommunicationFormat } from './model';
import { renderCommunication, type RenderedCommunication } from './render';

/** Clé du standard repris (l'un des 17, jamais modifié). */
export const DECISION_REQUEST_STANDARD_KEY = 'decision';

/** Personne d'un rôle de projet : libellé du rôle et personne nommée (`null` : rôle non attribué). */
export interface DecisionRequestRole {
  label: string;
  person: string | null;
}

/** Jalon visé : sortie de l'étape courante, point de validation de l'étape, ou clôture du projet. */
export type DecisionRequestMilestone =
  | { kind: 'exit'; phaseLabel: string; label: string | null }
  | { kind: 'point'; phaseLabel: string; label: string }
  | { kind: 'closure' };

/** Document contrôlé à ce jalon, tel que l'écran l'a lu. */
export interface DecisionRequestDocument {
  /** Libellé du document attendu (méthode). */
  label: string;
  /** Preuve exigée, en toutes lettres (`evidenceWords`). */
  evidence: string;
  /**
   * Élément qui porte le document et ce que `documents.get` en dit : version courante (à transmettre) et version validée.
   * `null` : aucun élément ne le porte. `managed: false` : pas un document géré ; `readFailed` : lecture en échec, référence citée.
   */
  carrier: { ref: string; currentVersion: number | null; validatedVersion: number | null; managed?: boolean; readFailed?: boolean } | null;
  /** Plusieurs éléments le portent et l'écran n'a pas les faits des pièces pour choisir : aucun porteur n'est cité. */
  several?: boolean;
}

export interface DecisionRequestInput {
  /** Nom du projet (avec son code s'il existe), date du jour (JJ/MM/AAAA) et auteur ; vides : « à compléter ». */
  project: string | null;
  date: string | null;
  author: string | null;
  milestone: DecisionRequestMilestone;
  /** Rôle décideur et personne nommée ; personne non nommée : aucun message. */
  decider: DecisionRequestRole;
  /** Délégataires prévus par la méthode (jalon à approbation réservée seulement) ; vide sinon. */
  delegates: readonly DecisionRequestRole[];
  documents: readonly DecisionRequestDocument[];
  /** Ce qui manque : texte des prérequis non remplis, tel que le noyau le rend (`message : détail`). */
  missing: readonly string[];
}

/** Neutralise un texte saisi : une seule ligne, et aucun `{{` qui serait lu comme une variable. */
export function neutralizeBraces(value: string): string {
  let s = value.replace(/\s+/g, ' ').trim();
  while (s.includes('{{')) s = s.replace(/\{\{/g, '{ {');
  return s;
}

const person = (r: DecisionRequestRole) => (r.person && r.person.trim() ? `${neutralizeBraces(r.person)} (rôle « ${neutralizeBraces(r.label)} »)` : `rôle « ${neutralizeBraces(r.label)} » (non attribué)`);

/** Le jalon en toutes lettres (ligne « Jalon ») et son nom (fin de l'objet). */
function milestoneWords(m: DecisionRequestMilestone): { line: string; name: string } {
  switch (m.kind) {
    case 'exit': {
      const step = `sortie de l’étape « ${neutralizeBraces(m.phaseLabel)} »`;
      return { line: m.label ? `${step} (jalon « ${neutralizeBraces(m.label)} »)` : step, name: m.label ? neutralizeBraces(m.label) : step };
    }
    case 'point':
      return { line: `point « ${neutralizeBraces(m.label)} » de l’étape « ${neutralizeBraces(m.phaseLabel)} »`, name: neutralizeBraces(m.label) };
    case 'closure':
      return { line: 'clôture du projet', name: 'clôture du projet' };
  }
}

function documentLine(d: DecisionRequestDocument): string {
  const head = `« ${neutralizeBraces(d.label)} »`;
  const proof = `preuve exigée : ${neutralizeBraces(d.evidence)}`;
  const c = d.carrier;
  if (!c && d.several) return `${head} : plusieurs documents le portent, voyez « Documents à fournir » pour celui qui fait preuve ; ${proof}`;
  if (!c) return `${head} : aucun document ne le porte pour l’instant ; ${proof}`;
  const ref = neutralizeBraces(c.ref);
  if (c.readFailed) return `${ref} ${head} : version non lue (la lecture a échoué, réessayez) ; ${proof}`;
  if (c.managed === false) return `${ref} ${head} : pas de fichier géré dans Project OS ; ${proof}`;
  if (c.currentVersion === null) return `${ref} ${head} : aucune version déposée ; ${proof}`;
  const validated = c.validatedVersion !== null && c.validatedVersion !== c.currentVersion ? ` (version validée : ${c.validatedVersion})` : '';
  return `${ref} ${head} : version ${c.currentVersion} à transmettre${validated} ; ${proof}`;
}

/** Lignes qui remplacent le bloc `{{decisions_attendues}}` du texte standard. */
function requestLines(input: DecisionRequestInput): string[] {
  const m = milestoneWords(input.milestone);
  const lines = [`- Jalon : ${m.line}`, `- Décideur : ${person(input.decider)}`];
  if (input.delegates.length > 0) lines.push(`- Délégataires prévus par la méthode : ${input.delegates.map(person).join(', ')}`);
  lines.push('', '## Documents à examiner');
  if (input.documents.length === 0) lines.push('Aucun document n’est contrôlé à ce jalon.');
  for (const d of input.documents) lines.push(`- ${documentLine(d)}`);
  lines.push('', '## Ce qui manque');
  const missing = input.missing.map(neutralizeBraces).filter((t) => t.length > 0);
  if (missing.length === 0) lines.push('Aucun prérequis non rempli à ce jour.');
  for (const t of missing) lines.push(`- ${t}`);
  return lines;
}

/**
 * Message « Demande de décision » d'un jalon, au format choisi. `null` quand personne n'est nommé au rôle décideur (Go MEP strict,
 * D-289 Q3 : « Nommez le décideur ») : aucun message n'est préparé pour un rôle.
 */
export function milestoneDecisionRequest(input: DecisionRequestInput, format: CommunicationFormat): RenderedCommunication | null {
  if (!input.decider.person || !input.decider.person.trim()) return null;
  const standard = standardCommunication(DECISION_REQUEST_STANDARD_KEY);
  if (!standard) return null;
  const { name } = milestoneWords(input.milestone);
  const body = standard.body
    .replace(/^Bonjour,$/m, () => `Bonjour ${neutralizeBraces(input.decider.person!)},`)
    .replace(/^\{\{decisions_attendues\}\}$/m, () => requestLines(input).join('\n'));
  const template = { title: standard.title, subject: `${standard.subject} : ${name}`, body };
  const text = (v: string | null) => ({ kind: 'text' as const, value: v && v.trim() ? v : null });
  const context: CommunicationContext = { projet: text(input.project), date: text(input.date), auteur: text(input.author) };
  return renderCommunication(template, context, format);
}
