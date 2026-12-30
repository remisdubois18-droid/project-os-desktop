/**
 * Seuil de vitesse de chaque écran (D-1123), pour `gros-espace.spec.ts`, joué à la demande seulement. Un seuil n'est pas la mesure du jour :
 * c'est l'attente qu'une personne accepte. Le relever demande une raison écrite ici ; sinon, l'écran se corrige.
 */
export interface Seuil {
  ms: number;
  /** Blocage le plus long : au-delà, une frappe ou un clic paraît perdu. */
  blocage: number;
}

/** Premier motif qui répond au nom de la mesure. */
const SEUILS: readonly { nom: RegExp; seuil: Seuil }[] = [
  // Chargements du départ : la personne lit déjà son premier écran.
  { nom: /^Première minute/, seuil: { ms: 3_000, blocage: 500 } },
  // Projet de 3 000 éléments, six fois le volume retenu par projet (D-398).
  { nom: /^Grand projet : /, seuil: { ms: 2_000, blocage: 500 } },
  // Relecture de tous les projets après une écriture, l'écran restant utilisable pendant ce temps.
  { nom: / : écriture, /, seuil: { ms: 2_000, blocage: 500 } },
  // Relit tous les projets à chaque visite (limite connue, D-621) : 1,9 s le 29/12/2026 sur 33 000 éléments.
  { nom: /^Mon travail/, seuil: { ms: 2_500, blocage: 500 } },
  { nom: /./, seuil: { ms: 1_000, blocage: 500 } },
];

/** Ordinateur plus lent que celui des relevés de `docs/STATUS.md` : `MESURE_TOLERANCE=2` double tous les seuils. */
const TOLERANCE = Number(process.env.MESURE_TOLERANCE ?? 1);

export function seuilDe(nom: string): Seuil {
  const { ms, blocage } = SEUILS.find((s) => s.nom.test(nom))!.seuil;
  return { ms: ms * TOLERANCE, blocage: blocage * TOLERANCE };
}

export interface Mesure {
  ms: number;
  blocage: number;
}
/** Phrase du dépassement, ou `null`. */
export function depassement(nom: string, m: Mesure): string | null {
  const s = seuilDe(nom);
  const trop = [m.ms > s.ms && `${Math.round(m.ms)} ms (seuil ${s.ms} ms)`, m.blocage > s.blocage && `blocage de ${Math.round(m.blocage)} ms (seuil ${s.blocage} ms)`].filter(Boolean);
  return trop.length > 0 ? `${nom} : ${trop.join(', ')}` : null;
}
