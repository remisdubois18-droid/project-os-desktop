/**
 * Réponses écrites dans la fenêtre de génération d'un procès-verbal (D-1312) — logique pure.
 *
 * Le modèle laisse des emplacements « à rédiger dans le document » : la version recettée, la période, la décision, sa date et les
 * signataires. La fenêtre les demande ; une réponse vide laisse le marqueur « À rédiger » dans le document. Le texte n'est écrit que dans le
 * fichier produit : ni dans la fiche du document, ni dans le compte rendu de génération. Rien n'est proposé à la place de la personne.
 */
import type { Binding } from '../contracts/api/documents';
import { isRedactionSource } from './sources';

/** Longueur au plus d'une réponse. */
export const WRITTEN_MAX = 500;

export interface AskedSlot {
  slot: string;
  label: string;
  hint?: string;
  /** Demandée comme une date ; écrite « 30/12/2026 » dans le document. */
  date?: true;
}

const RECETTE = 'generique.pv_recette';
const MISE_EN_PRODUCTION = 'generique.pv_mep';

const DECISION_DATE: AskedSlot = { slot: 'date_decision', label: 'Date de la décision', date: true };
const SIGNERS: AskedSlot = { slot: 'signataires', label: 'Signataires', hint: 'Les noms, séparés par une virgule.' };

const ASKED: Readonly<Record<string, readonly AskedSlot[]>> = {
  [RECETTE]: [
    { slot: 'version_recettee', label: 'Version recettée', hint: 'La version qui a été testée.' },
    { slot: 'periode', label: 'Période', hint: 'Exemple : du 5 au 16 janvier.' },
    { slot: 'decision', label: 'Décision', hint: 'Exemples : prononcée, prononcée avec réserves, refusée.' },
    DECISION_DATE,
    SIGNERS,
  ],
  [MISE_EN_PRODUCTION]: [{ slot: 'decision', label: 'Décision', hint: 'Exemples : go, no-go, report.' }, DECISION_DATE, SIGNERS],
};

/** Aides propres au procès-verbal de recette : celles de la méthode parlent de la mise en production. */
const RECETTE_HINTS: Readonly<Record<string, string>> = {
  objet: 'Ce qui a été testé. Exemple : « nouveau portail des demandes ».',
  participants: 'Personnes qui ont fait les tests ou suivi la recette.',
};

const libraryKeyOf = (originRef: string | null | undefined): string => (originRef ?? '').split(' ')[0]!;

/** Emplacement simple que la personne rédige elle-même dans le document. */
export const isWritable = (bindings: readonly Binding[], slot: string): boolean => bindings.some((b) => b.kind === 'scalar' && b.slot === slot && isRedactionSource(b.source));

/** Réponses à demander pour un modèle : celles de son procès-verbal, encore « à rédiger » dans ses correspondances. */
export function askedSlots(originRef: string | null | undefined, bindings: readonly Binding[]): readonly AskedSlot[] {
  return (ASKED[libraryKeyOf(originRef)] ?? []).filter((a) => isWritable(bindings, a.slot));
}

/** Aide à montrer sous un champ du document, par clé de champ, quand celle de la méthode parle d'un autre sujet. */
export function documentFieldHints(originRef: string | null | undefined, bindings: readonly Binding[]): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  if (libraryKeyOf(originRef) !== RECETTE) return out;
  for (const b of bindings) {
    const hint = b.kind === 'scalar' ? RECETTE_HINTS[b.slot] : undefined;
    if (hint && b.kind === 'scalar' && b.source.startsWith('doc.fields.')) out.set(b.source.slice('doc.fields.'.length), hint);
  }
  return out;
}
