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
  // Diagramme de 3 000 éléments : 1,1 à 2,1 s et 820 ms de blocage au plus le 30/12/2026, lignes bornées (D-1241). 8 s avant elle.
  { nom: /^Grand projet : Planning, /, seuil: { ms: 3_000, blocage: 1_200 } },
  // Ouverture de l'onglet : 440 à 580 ms de blocage d'un passage à l'autre, sur le même code. À 500 ms, le contrôle échouait une fois sur deux.
  { nom: /^Grand projet : Planning$/, seuil: { ms: 2_000, blocage: 700 } },
  // Diagramme de 500 éléments, lu comme un document : 1 à 1,9 s le 30/12/2026.
  { nom: / : Planning, /, seuil: { ms: 2_500, blocage: 800 } },
  // Fabrique le projet qu'elle efface ; l'effacement seul a son seuil (`EFFACEMENT_MS`).
  { nom: /^Effacer définitivement/, seuil: { ms: 60_000, blocage: 500 } },
  // Projet de 3 000 éléments, six fois le volume retenu par projet (D-398).
  { nom: /^Grand projet : /, seuil: { ms: 2_000, blocage: 500 } },
  // Relecture de tous les projets après une écriture, l'écran restant utilisable pendant ce temps.
  { nom: / : écriture, /, seuil: { ms: 2_000, blocage: 500 } },
  // Relit tous les projets à chaque visite (limite connue, D-621) : 1,9 s le 29/12/2026 sur 33 000 éléments.
  { nom: /^Mon travail/, seuil: { ms: 2_500, blocage: 500 } },
  { nom: /./, seuil: { ms: 1_000, blocage: 500 } },
];

/** L'effacement est d'un seul tenant : rien ne répond pendant ce temps. Une lecture du Journal par élément prenait 43 ms, soit 13 s ici. */
const EFFACEMENT_BASE_MS = 2_000;

/** Ordinateur plus lent que celui des relevés de `docs/STATUS.md` : `MESURE_TOLERANCE=2` double tous les seuils. */
const TOLERANCE = Number(process.env.MESURE_TOLERANCE ?? 1);
export const EFFACEMENT_MS = EFFACEMENT_BASE_MS * TOLERANCE;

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
