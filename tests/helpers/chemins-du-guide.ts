/**
 * D-1435 : lit les chemins que le guide et l'Aide donnent dans le menu (« Portefeuille, groupe Personnes et moyens, puis Équipe »), et
 * les suit dans le menu de départ, « Groupes à ouvrir ». Un nom juste ne suffit pas : il doit être à l'endroit dit, et un groupe fermé au
 * départ doit être nommé, sinon la personne ne voit pas la rubrique.
 */
export interface MenuDeDepart {
  /** Parties de l'application, avec leurs groupes dans l'ordre. `ferme` : le groupe est à ouvrir au départ. */
  parties: ReadonlyMap<string, readonly { nom: string | null; ferme: boolean; rubriques: readonly string[] }[]>;
  /** Affichages d'une rubrique réunie (« Réunions » : « Réunions », « Enregistrements »). */
  affichages: ReadonlyMap<string, readonly string[]>;
  /** Volets d'un projet et leurs rubriques, toutes méthodes livrées réunies. */
  volets: ReadonlyMap<string, ReadonlySet<string>>;
}

/** Phrases d'un texte du guide : un paragraphe, un point de liste, une case de tableau ou un titre, sans les blocs de code. */
export function phrasesDuGuide(texte: string): { ligne: number; texte: string }[] {
  const out: { ligne: number; texte: string }[] = [];
  let code = false;
  let suite = false;
  texte.replace(/\r\n/g, '\n').split('\n').forEach((brute, i) => {
    if (brute.startsWith('```')) code = !code;
    const l = brute.trim();
    if (code || l === '' || l.startsWith('```') || l.startsWith('![')) return void (suite = false);
    if (l.startsWith('|')) {
      for (const c of l.split('|')) if (c.trim()) out.push({ ligne: i + 1, texte: c.trim() });
      return void (suite = false);
    }
    const neuf = /^(#{1,6} |[-*] |\d+\. |> )/.test(l);
    if (suite && !neuf) out.at(-1)!.texte += ` ${l}`;
    else out.push({ ligne: i + 1, texte: l });
    suite = !l.startsWith('#');
  });
  return out;
}

/** Son menu est celui du projet ouvert, lu par ses volets. */
const PROJET = 'Projet';
/** Mots qui mènent d'un nom au suivant : « , puis le groupe », « et ouvrez », « , rubrique »… Tout autre texte, « et » seul compris, arrête le chemin. */
const SUITE = /^[ ,:]*(?:(?:et (?=ouvrez|cliquez|allez)|puis|ouvrez|allez|dans|sur|le|la|l’|du|son|ses|leur|cliquez)[ ,]*)*(groupe|rubrique|écran|affichage|volet|partie)?\s*$/;

interface Nom {
  nom: string;
  /** Texte entre le nom précédent et celui-ci. */
  avant: string;
}

function nomsDe(phrase: string): { noms: Nom[]; fin: string } {
  const noms: Nom[] = [];
  let bout = 0;
  for (const m of phrase.matchAll(/\*\*([^*]+)\*\*/g)) {
    noms.push({ nom: m[1]!.replace(/[.,]$/, ''), avant: phrase.slice(bout, m.index) });
    bout = m.index + m[0].length;
  }
  return { noms, fin: phrase.slice(bout) };
}

/** Écarts d'une phrase, chacun en une ligne ; vide quand tous ses chemins se suivent. `chemins` compte ceux qui ont été suivis. */
export function ecartsDeChemin(phrase: string, menu: MenuDeDepart): { ecarts: string[]; chemins: number } {
  const ecarts: string[] = [];
  let chemins = 0;
  const { noms } = nomsDe(phrase);
  const toutes = new Set([...[...menu.parties.values()].flatMap((g) => g.flatMap((x) => x.rubriques)), ...[...menu.affichages.values()].flat(), ...[...menu.volets.values()].flatMap((r) => [...r])]);

  const suivreRubrique = (partie: string, rubrique: string, groupe: string | null) => {
    chemins += 1;
    const g = menu.parties.get(partie)!.find((x) => x.rubriques.includes(rubrique));
    if (!g) ecarts.push(`« ${rubrique} » n'est pas dans le menu de « ${partie} »`);
    else if (groupe !== null && g.nom !== groupe) ecarts.push(`« ${rubrique} » est dans le groupe « ${g.nom} » de « ${partie} », pas dans « ${groupe} »`);
    else if (groupe === null && g.ferme) ecarts.push(`« ${rubrique} » est dans un groupe fermé au départ : nommer « ${g.nom} »`);
  };

  noms.forEach(({ nom, avant }, i) => {
    const suivant = (k: number) => {
      const n = noms[i + k];
      const mot = n ? SUITE.exec(n.avant) : null;
      return n && mot ? { nom: n.nom, mot: mot[1] ?? null, avant: n.avant } : null;
    };
    // « **Portefeuille**, groupe **Suivi commun**, puis **Registre des décisions** ».
    if (menu.parties.has(nom) && nom !== PROJET && !/(?:volet|rubrique|groupe) $/.test(avant)) {
      const groupes = menu.parties.get(nom)!;
      let pas = suivant(1);
      let k = 1;
      let groupe: string | null = null;
      if (pas && (pas.mot === 'groupe' || (pas.mot === null && groupes.some((g) => g.nom === pas!.nom && !g.rubriques.includes(pas!.nom))))) {
        chemins += 1;
        if (!groupes.some((g) => g.nom === pas!.nom)) ecarts.push(`« ${pas.nom} » n'est pas un groupe de « ${nom} »`);
        groupe = pas.nom;
        pas = suivant(++k);
      }
      // Une énumération de parties (« **Ma journée**, **Portefeuille** et **Projet** ») n'est pas un chemin ; « cliquez sur » mène à un bouton.
      if (!pas || menu.parties.has(pas.nom) || pas.mot === 'partie' || pas.mot === 'affichage' || pas.mot === 'volet' || /cliquez/.test(pas.avant)) return;
      if (groupe !== null && !groupes.some((g) => g.nom === groupe)) return;
      suivreRubrique(nom, pas.nom, groupe);
      const vue = suivant(++k);
      if (vue?.mot === 'affichage') {
        chemins += 1;
        if (!menu.affichages.get(pas.nom)?.includes(vue.nom)) ecarts.push(`« ${vue.nom} » n'est pas un affichage de « ${pas.nom} »`);
      }
      return;
    }
    // « volet **Planning**, rubrique **Dépendances** » et « la rubrique **Dépendances** du volet **Planning** ».
    if (/volets? $/.test(avant)) {
      chemins += 1;
      const rubriques = menu.volets.get(nom);
      if (!rubriques) return void ecarts.push(`« ${nom} » n'est pas un volet du projet`);
      const pas = suivant(1);
      if (pas?.mot === 'rubrique' && !rubriques.has(pas.nom)) ecarts.push(`« ${pas.nom} » n'est pas dans le volet « ${nom} »`);
      const devant = noms[i - 1];
      if (devant && /^,? \(?(?:dans |du |de )?(?:le )?volet $/.test(avant) && /rubrique $/.test(devant.avant) && !rubriques.has(devant.nom)) ecarts.push(`« ${devant.nom} » n'est pas dans le volet « ${nom} »`);
      return;
    }
    if (/(?:^|[ (])rubrique $/i.test(avant) && !toutes.has(nom)) {
      chemins += 1;
      ecarts.push(`« ${nom} » n'est une rubrique ni du menu de départ, ni d'un projet`);
    }
    // « **Services d’IA** (partie **Paramètres**) ».
    const devant = noms[i + 1];
    if (devant && menu.parties.has(devant.nom) && devant.nom !== PROJET && /^,? \(?(?:dans |de )?(?:la )?partie $/.test(devant.avant) && !/(?:groupe|affichage|carte|bouton|partie) $/.test(avant)) suivreRubrique(devant.nom, nom, /groupe/.test(phrase) ? (menu.parties.get(devant.nom)!.find((g) => g.nom !== null && phrase.includes(`**${g.nom}**`))?.nom ?? null) : null);
  });
  return { ecarts, chemins };
}

/** Endroits d'un projet qui ne se voient qu'après un clic de plus (D-1519). */
export interface EndroitsReplies {
  /** Rubriques sous « Voir … de plus », au menu de départ (D-1185). */
  rubriques: ReadonlySet<string>;
  /** Celles d'entre elles dont le nom est aussi, ailleurs, celui d'une rubrique visible : « Ouvrez **Connecteurs** » peut parler de l'autre. */
  homonymes: ReadonlySet<string>;
  /** Cadres et boutons de la Fiche projet sous « Autres réglages du projet » (D-1188). */
  cadres: ReadonlySet<string>;
}

const VOIR_PLUS = '**Voir … de plus**';
/** Le repli lui-même, ou le lien « Aller à » du haut de la fiche, qui l'ouvre. */
const VERS_LE_REPLI = /\*\*Autres réglages du projet\*\*|« Aller à »|\*\*Aller à\*\*/;

/**
 * Passages qui mènent à un endroit replié sans dire où cliquer. Le clic peut être dit une fois pour toute la partie, entre deux titres : la
 * personne y arrive souvent par la recherche ou par un lien, sans avoir lu le chapitre 4. Citer une rubrique (« la rubrique **Charge** compte… »)
 * n'est pas y mener.
 */
export function replisTus(texte: string, replis: EndroitsReplies): string[] {
  const out: string[] = [];
  let partie: { ligne: number; texte: string }[] = [];
  const relire = () => {
    const tout = partie.map((p) => p.texte).join('\n');
    for (const { ligne, texte: t } of partie) {
      const noms = nomsDe(t).noms;
      const ouvre = ({ nom, avant }: Nom) => /[Oo]uvrez (?:la rubrique )?$/.test(avant) && !replis.homonymes.has(nom);
      const dansUnVolet = /volets? \*\*/i.test(t);
      if (!tout.includes(VOIR_PLUS)) for (const n of noms) if (replis.rubriques.has(n.nom) && (dansUnVolet || ouvre(n))) out.push(`${ligne} « ${n.nom} » est sous « Voir … de plus »`);
      if (noms.some((n) => n.nom === 'Fiche projet') && !VERS_LE_REPLI.test(tout)) for (const n of noms) if (replis.cadres.has(n.nom)) out.push(`${ligne} « ${n.nom} » est sous « Autres réglages du projet »`);
    }
    partie = [];
  };
  for (const p of phrasesDuGuide(texte)) {
    if (/^#{1,6} /.test(p.texte)) relire();
    partie.push(p);
  }
  relire();
  return out;
}
