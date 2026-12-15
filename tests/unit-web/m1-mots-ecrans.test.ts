/**
 * M1-MOTS-MOTEUR — les mots simples du moteur partagé, des messages de méthode et de pack, et des écrans de projet.
 * Preuve : **unitaire, lecture du source** (comme `e-methode-mots.test.ts` et `b2-mots-modeles.test.ts`). Elle ne voit ni un titre
 * saisi par une personne, ni une phrase composée à l'exécution à partir d'une donnée : les essais d'exécution (`m1-mots-moteur`,
 * `m1-mots-services`, `m1-mots-refus`) couvrent ces cas.
 *
 * Mots contrôlés, par cercle (fiche « Périmètre ») : cercles 1 à 3 : workflow, objet (hors « sans objet »), trait, Studio, et
 * dérogation à l'étape 5 ; fichiers de packs seulement : en plus clé technique, empreinte, portée, opérande ; cercle 4 : workflow seul.
 * `NON_FAIT` liste, fichier par fichier, les mots des étapes pas encore livrées : chaque couple doit encore se trouver dans le
 * fichier (une exception devenue inutile fait échouer l'essai). Elle est vide à l'étape 6, sauf ce que la fiche écrit en « Limites ».
 */
import { describe, expect, it } from 'vitest';
import fiche from '../../docs/chantiers/M1-MOTS-MOTEUR.md?raw';
import glossaireA1 from '../../docs/ergonomie/GLOSSAIRE.md?raw';
import glossaireE1 from '../../docs/ergonomie/GLOSSAIRE_METHODES.md?raw';

const SOURCES = import.meta.glob(
  [
    '../../src/core/{domain,finance,risks,meetings,documents,packs,extensions,imports,connectors,reminders}/*.ts',
    '../../src/main/desktop-reminders.ts',
    '../../src/backend/modules/{core,packs,providers,backup,documents,imports,sync}/*.ts',
    '../../src/renderer/features/{projects,projects/views,finance,meetings,recordings,providers,history,backup,documents,imports,extensions,help}/*.{ts,tsx}',
    '../../src/renderer/features/studio/ElementPack*.tsx',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>;
const lire = (chemin: string): string => {
  const source = SOURCES[`../../${chemin}`];
  if (source === undefined) throw new Error(`Source absente : ${chemin}`);
  return source;
};

/* ------------------------------------------------------------------------------------------------------------- Mots */

type Mot = 'workflow' | 'objet' | 'trait' | 'Studio' | 'dérogation' | 'clé technique' | 'empreinte' | 'portée' | 'opérande';
/** Frontières de mot Unicode : `\b` de JavaScript prend « é » pour une coupure (« traitée » contiendrait « trait »). */
const mot = (forme: string): RegExp => new RegExp(`(?<![\\p{L}\\p{N}_])(?:${forme})(?![\\p{L}\\p{N}_])`, 'iu');
const EXPRESSIONS: Record<Mot, RegExp> = {
  workflow: mot('workflows?'),
  objet: mot('objets?'),
  trait: mot('traits?'),
  Studio: new RegExp('(?<![\\p{L}\\p{N}_])Studio(?![\\p{L}\\p{N}_])', 'u'),
  dérogation: mot('dérogations?|déroger'),
  'clé technique': mot('clés? techniques?'),
  empreinte: mot('empreintes?'),
  portée: mot('portées?'),
  opérande: mot('opérandes?'),
};
const MOTS_BASE: Mot[] = ['workflow', 'objet', 'trait', 'Studio'];
const MOTS_PACKS: Mot[] = [...MOTS_BASE, 'clé technique', 'empreinte', 'portée', 'opérande'];

/** Mots du glossaire d'A1 « validé » (mot, remplacement) : lus dans le fichier, comme `e-methode-mots.test.ts`. */
const VALIDES_A1: [string, string][] = [
  ['Studio', 'Méthodes'],
  ['workflow, workflows', 'statuts'],
  ['dérogation', 'exception justifiée'],
  ['clé technique', 'nom court de la méthode'],
  ['trait', 'usage'],
  ['opérande', 'valeur comparée'],
  ['nœud', 'poste'],
  ['empreinte', 'code de contrôle'],
  ['portée', 'périmètre'],
  ['capacité', 'droit'],
  ['disposition (du menu)', 'réglages d’affichage'],
  ['Connecté localement', 'Vous êtes'],
];
/** Lignes de `GLOSSAIRE_METHODES.md`. */
const MOTS_E: [string, string][] = [
  ['objet, type d’objet', 'élément, type d’élément'],
  ['opérande', 'valeur 1, valeur 2'],
  ['clé technique d’un type, d’un champ ou d’une option', 'nom court'],
];
/** Mots du glossaire d'A1 que M1 ne contrôle PAS (`e-methode-mots.test.ts:65-68`) : leur raison. */
const NON_CONTROLES: Record<string, string> = {
  nœud: 'vocabulaire de synchronisation, hors des écrans de projet',
  capacité: 'terme légitime du module charge (`finance/workload.ts`, `WorkloadTab.tsx`) ; le droit relève de M2',
  'disposition (du menu)': 'réglages d’affichage, hors du périmètre',
  'Connecté localement': 'écran d’accueil, hors du périmètre',
};

const normaliser = (t: string): string => t.replace(/’/g, "'");

/** Lignes d'un tableau « Mots remplacés à l'écran » : cellules rognées. */
function lignes(texte: string, titre: string): string[][] {
  const debut = texte.indexOf(titre);
  expect(debut, titre).toBeGreaterThan(0);
  return texte
    .slice(debut)
    .split('\n')
    .filter((l) => l.startsWith('|') && !l.startsWith('|---') && !l.startsWith('| Mot ou tournure') && !l.startsWith('| Mot interne'))
    .map((l) => l.split('|').slice(1, -1).map((c) => c.trim()));
}

/* ----------------------------------------------------------------------------------------------- Texte visible */

/**
 * Texte visible d'un source TypeScript ou TSX : chaînes (guillemets, apostrophes et gabarits, **y compris les chaînes imbriquées
 * dans `${…}`**), puis texte JSX sur une ligne, **y compris collé à une expression `{…}`**, et lignes de texte JSX seules. Ni
 * commentaires, ni imports, ni identifiants, ni clés (un mot isolé en minuscules), ni noms de classes (« studio-… »), ni attributs `data-*`.
 */
export function visible(source: string): string {
  const chaines: string[] = [];
  const code: string[] = []; // le code, chaînes remplacées par des guillemets vides, pour chercher le texte JSX
  let i = 0;
  const n = source.length;
  let derniere = ''; // dernier caractère significatif du code (pour distinguer « / » division et expression régulière)

  const finDeChaine = (debut: number, guillemet: string): number => {
    // Une chaîne à guillemet simple ou double ne court pas sur plusieurs lignes : sans fin sur la ligne, c'est du texte JSX.
    for (let j = debut + 1; j < n; j++) {
      const c = source[j]!;
      if (c === '\\') j++;
      else if (c === guillemet) return j;
      else if (c === '\n') return -1;
    }
    return -1;
  };
  const ajouter = (brut: string) => {
    // `\u0001` marque une expression `${…}` retirée d'un gabarit : un chemin (`workflows.${i}`) n'est pas du texte.
    if (/[\w\]]\.\u0001|\u0001\.\w|\w\[\u0001/.test(brut)) return;
    const t = brut.replace(/\u0001/g, ' ');
    if (/(^|[\s\]])\.\w|\w\.\w|\w\[|\]\./.test(t)) return; // chemin ou accès à une propriété, pas du texte
    if (/\s/.test(t) || /^[A-ZÀ-Ý]/.test(t) || /[À-ÿ]/.test(t)) if (!/\bstudio-[a-z]/.test(t) && !/^data-/.test(t)) chaines.push(t);
  };
  /** Lit un gabarit commençant en `debut` (sur la apostrophe inverse) : renvoie l'indice de la fin. */
  const gabarit = (debut: number): number => {
    let texte = '';
    let j = debut + 1;
    while (j < n) {
      const c = source[j]!;
      if (c === '\\') {
        texte += source[j + 1] ?? '';
        j += 2;
      } else if (c === '`') {
        ajouter(texte);
        return j;
      } else if (c === '$' && source[j + 1] === '{') {
        // Expression imbriquée : on la lit comme du code jusqu'à l'accolade fermante appariée.
        let profondeur = 1;
        let k = j + 2;
        const debutExpr = k;
        while (k < n && profondeur > 0) {
          const d = source[k]!;
          if (d === '{') profondeur++;
          else if (d === '}') profondeur--;
          else if (d === '`') k = gabarit(k);
          else if (d === "'" || d === '"') {
            const f = finDeChaine(k, d);
            if (f > 0) {
              ajouter(source.slice(k + 1, f).replace(/\\(.)/g, '$1'));
              k = f;
            }
          }
          k++;
        }
        void debutExpr;
        texte += '\u0001';
        j = k;
      } else {
        texte += c;
        j++;
      }
    }
    return n;
  };

  while (i < n) {
    const c = source[i]!;
    const suivant = source[i + 1];
    if (c === '/' && suivant === '/' && source[i - 1] !== ':') {
      while (i < n && source[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && suivant === '*') {
      const fin = source.indexOf('*/', i + 2);
      i = fin < 0 ? n : fin + 2;
      continue;
    }
    if (c === '/' && /[(,=:[!&|?{};]|^$/.test(derniere)) {
      // expression régulière : saut jusqu'au « / » fermant hors classe
      let j = i + 1;
      let classe = false;
      while (j < n && source[j] !== '\n') {
        const d = source[j]!;
        if (d === '\\') j++;
        else if (d === '[') classe = true;
        else if (d === ']') classe = false;
        else if (d === '/' && !classe) break;
        j++;
      }
      code.push('/re/');
      derniere = '/';
      i = j + 1;
      continue;
    }
    if (c === "'" || c === '"') {
      const f = finDeChaine(i, c);
      if (f > 0) {
        ajouter(source.slice(i + 1, f).replace(/\\(.)/g, '$1'));
        code.push(`${c}${c}`);
        derniere = c;
        i = f + 1;
        continue;
      }
    }
    if (c === '`') {
      const f = gabarit(i);
      code.push('``');
      derniere = '`';
      i = f + 1;
      continue;
    }
    code.push(c);
    if (!/\s/.test(c)) derniere = c;
    i++;
  }

  const sansChaines = code
    .join('')
    .replace(/^[ \t]*import[^\n]*$/gm, '')
    .replace(/^[ \t]*export[^\n]*\sfrom\s[^\n]*$/gm, '');
  // Texte JSX entre une balise ou une accolade fermante et la balise ou l'accolade suivante : `>texte<`, `>texte{`, `}texte<`, `}texte{`.
  const jsx = [...sansChaines.matchAll(/[>}]([^<>{}=&|]*[A-Za-zÀ-ÿ][^<>{}=&|]*)(?=[<{])/g)].map((m) => m[1]!).filter((t) => !/\b(export|function|const|let|return|interface|type)\b|[[\]]|[A-Za-z_]\.[A-Za-z_]|^\s*\./.test(t));
  const MOTS_CLES = /^(return|const|let|var|if|else|for|while|import|export|type|interface|function|case|default|throw|await|async|new|switch|try|catch)\b/;
  const seules = sansChaines
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^[A-Za-zÀ-ÿ’«(][^<>=[\]`$\\]*\s[^<>=[\]`$\\]*$/.test(l) && !/;\s*$/.test(l) && !MOTS_CLES.test(l) && !/\w\.\w|\w\(|\?\.|=>|^\w+:\s/.test(l));
  // `plural(n, 'objet', 'objets')` : les deux mots sont affichés, même seuls en minuscules (la règle des mots isolés les écarterait).
  const pluriels = [...source.matchAll(/\bplural\([^,()]+,\s*(['"])([^'"\n]+)\1,\s*(['"])([^'"\n]+)\3/g)].flatMap((m) => [m[2]!, m[4]!]);
  return [...chaines, ...pluriels, ...jsx, ...seules].join('\n');
}

/** « sans objet » (non applicable) : la seule exception de langue du mot « objet ». */
const SANS_OBJET = /\bsans objet\b/gi;
const sansLaLocution = (texte: string): string => texte.replace(SANS_OBJET, '');

/* ------------------------------------------------------------------------------------------------------ Périmètre */

interface Entree {
  cercle: 1 | 2 | 3 | 4 | 5 | 'lecture';
  mots: Mot[];
}
const cercle = (c: Entree['cercle'], mots: Mot[], fichiers: string[]): [string, Entree][] => fichiers.map((f) => [f, { cercle: c, mots }]);

/** Fichiers de « Fichiers attribués » (identique à la fiche : un autre essai plus bas le lit) et fichiers lus sans être modifiés. */
/** Fichiers de service découpés par sous-domaine (US-053, D-343) : le fichier de la fiche → les fichiers qui portent son texte. */
const DECOUPES = new Map<string, string[]>([
  ['src/backend/modules/documents/service.ts', ['service', 'service-base', 'service-templates', 'service-rendering', 'service-versions', 'service-sync', 'service-native', 'service-reuse', 'service-support', 'copy-io'].map((f) => `src/backend/modules/documents/${f}.ts`)],
  ['src/backend/modules/imports/service.ts', ['service', 'service-base', 'service-sources', 'service-support'].map((f) => `src/backend/modules/imports/${f}.ts`)],
  ['src/backend/modules/providers/service.ts', ['service', 'service-support'].map((f) => `src/backend/modules/providers/${f}.ts`)],
]);
const decoupe = (f: string): string[] => DECOUPES.get(f) ?? [f];

const PERIMETRE = new Map<string, Entree>([
  ...cercle(1, MOTS_BASE, [
    'src/core/domain/workflow.ts',
    'src/core/domain/conditions.ts',
    'src/core/domain/fields.ts',
    'src/backend/modules/core/items.ts',
    'src/backend/modules/core/proposals.ts',
  ]),
  // « dérogation » : étape 5 (exception justifiée).
  ...cercle(1, [...MOTS_BASE, 'dérogation'], ['src/renderer/features/projects/ProposalsTab.tsx', 'src/backend/modules/core/phases.ts']),
  ...cercle(2, MOTS_BASE, [
    'src/core/finance/config.ts',
    'src/core/finance/budget.ts',
    'src/core/finance/workload.ts',
    'src/core/risks/config.ts',
    'src/core/risks/register.ts',
    'src/core/meetings/config.ts',
    'src/core/risks/recommended.ts',
    'src/core/finance/recommended.ts',
    'src/core/documents/recommended.ts',
  ]),
  ...cercle(2, MOTS_PACKS, [
    'src/core/packs/elements.ts',
    'src/core/packs/insert.ts',
    'src/core/packs/format.ts',
    'src/backend/modules/packs/service.ts',
    'src/renderer/features/studio/ElementPackInserts.tsx',
    'src/renderer/features/studio/ElementPacksPage.tsx',
  ]),
  // Attribution limitée à la phrase qui compte les « workflow(s) » d'un pack : seul ce mot est contrôlé (l'« empreinte » de l'extension
  // elle-même, hors de la phrase du pack, reste : « Limites »).
  ...cercle(2, ['workflow'], ['src/core/extensions/plan.ts', 'src/renderer/features/extensions/InstallDialog.tsx']),
  ...cercle(3, MOTS_BASE, [
    'src/renderer/features/projects/ProjectPage.tsx',
    'src/renderer/features/projects/NewProjectWizard.tsx',
    'src/renderer/features/finance/WorkloadTab.tsx',
    'src/renderer/features/meetings/MeetingsTab.tsx',
    'src/renderer/features/meetings/QuickObjectDialog.tsx',
    'src/renderer/features/meetings/SessionPanel.tsx',
    'src/renderer/features/meetings/ReviewPanel.tsx',
    'src/renderer/features/meetings/GuestCopyPanel.tsx',
    'src/renderer/features/recordings/RecordingsPage.tsx',
    'src/renderer/features/providers/AssistantsTab.tsx',
    ...decoupe('src/backend/modules/providers/service.ts'),
    'src/renderer/features/history/JournalPage.tsx',
    'src/backend/modules/backup/audit.ts',
    'src/renderer/features/backup/BackupPage.tsx',
    'src/renderer/features/backup/common.tsx',
    'src/core/documents/sources.ts',
    ...decoupe('src/backend/modules/documents/service.ts'),
    'src/renderer/features/documents/TemplateView.tsx',
    'src/renderer/features/documents/DocumentView.tsx',
    'src/core/meetings/minutes-docx.ts',
  ]),
  ...cercle(4, ['workflow'], [
    ...decoupe('src/backend/modules/imports/service.ts'),
    'src/core/imports/plan.ts',
    'src/core/connectors/spreadsheet.ts',
    'src/renderer/features/imports/ImportWizard.tsx',
  ]),
  ...cercle(5, ['dérogation'], [
    'src/renderer/features/projects/views/kanban-messages.ts',
    'src/renderer/features/projects/ItemEditor.tsx',
    'src/renderer/features/projects/history-text.ts',
    'src/renderer/features/projects/ProjectHistory.tsx',
    'src/renderer/features/projects/PhasesTab.tsx',
  ]),
  // Lus sans être modifiés : le constat 3 (trait / usage) et le constat 2 (rappels, aide) restent vrais.
  ...cercle('lecture', [...MOTS_BASE, 'dérogation'], [
    'src/core/domain/method-model.ts',
    'src/core/domain/dashboard.ts',
    'src/core/domain/item-decisions.ts',
    'src/core/domain/method-validation.ts',
    'src/renderer/features/projects/MigrationPanel.tsx',
    'src/core/reminders/compute.ts',
    'src/main/desktop-reminders.ts',
    'src/renderer/features/help/HelpPage.tsx',
    'src/renderer/features/help/functions-help.tsx',
    'src/renderer/features/help/markdown.tsx',
  ]),
]);

/** Fichiers dont l'étape n'est pas livrée : étape → fichiers (pour le message). */
const ETAPE_DE: Record<string, number> = {};

/**
 * Mots des étapes pas encore livrées, fichier par fichier : chaque couple DOIT encore se trouver dans le fichier.
 * Tranche 1 (R1, étapes 1 et 2) : cercles 1 et 2 faits ; restent les étapes 3 (écrans de la personne seule), 4 (« workflow » des
 * autres domaines) et 5 (exception justifiée, sous-étape 5b du Kanban après K-LIBRE).
 */
const NON_FAIT: Record<string, Mot[]> = {};
void ETAPE_DE;

/**
 * Textes conservés exprès (fichier → texte exact → raison). Le mot y a un autre sens ou le texte est figé : l'essai les retire
 * avant de chercher les mots, et échoue si l'un d'eux n'est plus dans le fichier.
 */
const CONSERVES: Record<string, Record<string, string>> = {
  'src/backend/modules/backup/audit.ts': {
    'Type d’objet': 'en-tête de colonne du CSV exporté du Journal : format d’export (EC-59), non renommé (décision d’ORCH du 2026-10-29, « Demandes » 8)',
  },
  'src/core/finance/recommended.ts': {
    'Objet de la dépense': 'titre d’une dépense au sens de son but, libellé par défaut des méthodes prêtes à l’emploi (figé par empreinte)',
  },
};

/** « sans objet » : fichiers du périmètre où la locution se trouve (elle n'est jamais remplacée). */
const AVEC_SANS_OBJET = ['src/renderer/features/finance/WorkloadTab.tsx'];

/** Ancienne exception bornée (« Demandes » 12, fichier de U, CH-56), levée par SM-29 : la table des événements de l'historique (venue de
 * `remote-history.tsx`, retiré avec D-313) dit « exception justifiée ». */
const HISTORY_TABLE = { fichier: 'src/renderer/features/projects/history-events-table.tsx', mot: 'dérogation' as Mot };

/** Fichiers attribués par la fiche et retirés du code depuis (V1 individuelle, D-313) : hors de la comparaison. */
const RETIRES = new Set(['src/backend/modules/sync/index.ts']);
/** Fichiers attribués par la fiche et déplacés depuis (audit US-020 : le module « packs » fusionné dans « studio ») : ancien → nouveau chemin. */
const DEPLACES = new Map([
  ['src/renderer/features/packs/LibraryPage.tsx', 'src/renderer/features/studio/ElementPacksPage.tsx'],
  ['src/renderer/features/packs/StudioInsert.tsx', 'src/renderer/features/studio/ElementPackInserts.tsx'],
]);

/* --------------------------------------------------------------------------------------------------------- Essais */

describe('liste de mots : identique aux glossaires', () => {
  it('les mots de l’essai sont les lignes « validé » du tableau de GLOSSAIRE.md', () => {
    const validees = lignes(glossaireA1, "## Mots remplacés à l'écran")
      .filter((c) => c[3]!.startsWith('validé'))
      .map((c) => [normaliser(c[0]!), normaliser(c[1]!)]);
    expect(validees).toEqual(VALIDES_A1.map(([m, r]) => [normaliser(m), normaliser(r)]));
  });

  it('les lignes de GLOSSAIRE_METHODES.md sont celles de l’essai', () => {
    const l = lignes(glossaireE1, '## Mots remplacés à l’écran').map((c) => [normaliser(c[0]!), normaliser(c[1]!)]);
    expect(l).toEqual(MOTS_E.map(([m, r]) => [normaliser(m), normaliser(r)]));
  });

  it('les mots non contrôlés sont écartés avec leur raison, et tous les autres sont contrôlés', () => {
    const contr = new Set<string>(Object.keys(EXPRESSIONS));
    for (const [mot] of VALIDES_A1) {
      const ecarte = mot in NON_CONTROLES;
      const base = mot.replace(/, workflows$/, '');
      expect(ecarte || contr.has(base) || contr.has(mot), mot).toBe(true);
      if (ecarte) expect(NON_CONTROLES[mot]!.length, mot).toBeGreaterThan(10);
    }
    for (const mot of Object.keys(NON_CONTROLES)) expect(VALIDES_A1.map(([m]) => m), mot).toContain(mot);
  });
});

describe('extracteur de texte visible (auto-essai)', () => {
  const exemple = [
    "import { workflow } from './workflow';",
    "const a = 'studio.exportPack'; const b = 'Workflow inconnu';",
    '// dérogation dans un commentaire',
    '/* objet dans un bloc */',
    'const c = workflow?.states ?? [];',
    'const d = `Le passage n’est pas prévu ${forOthers ? \'pour ce type d’objet\' : \'par le workflow\'}.`;',
    '<p className="studio-card studio-module" data-migration="trait">Aucun trait lié</p>',
    '<p>{n} objet(s) {x ? "a" : "b"} (par le workflow)</p>',
    "const p = plural(n, 'objet', 'objets');",
    '<label>',
    '  Nom du workflow',
    '</label>',
  ].join('\n');
  const v = visible(exemple);
  it('trouve les chaînes, les gabarits imbriqués, le texte JSX et le texte collé à une expression', () => {
    expect(v).toContain('Workflow inconnu');
    expect(v).toContain('pour ce type d’objet');
    expect(v).toContain('par le workflow');
    expect(v).toContain('Aucun trait lié');
    expect(v).toContain(' objet(s) ');
    expect(v).toContain('(par le workflow)'.replace(/[()]/g, '')); // texte JSX collé après « } »
    expect(v).toContain('Nom du workflow');
    expect(v).toContain('objets'); // mot seul d'un plural(…)
  });
  it('lit le texte JSX qui contient un point-virgule', () => {
    expect(visible('<p>Ces objets appartiennent au projet ; la copie ne les ouvre pas.</p>')).toContain('Ces objets appartiennent au projet ; la copie');
  });
  it('ignore les identifiants, les classes, les attributs data-*, les imports et les commentaires', () => {
    expect(v).not.toContain('studio.exportPack');
    expect(v).not.toContain('studio-card');
    expect(v).not.toContain('data-migration');
    expect(v).not.toContain('dérogation');
    expect(v).not.toContain('objet dans un bloc');
    expect(v).not.toMatch(/states|from '/);
  });
  it('la locution « sans objet » est la seule exception de langue', () => {
    expect(EXPRESSIONS.objet.test(sansLaLocution('Charge sans objet'))).toBe(false);
    expect(EXPRESSIONS.objet.test(sansLaLocution('Aucun objet'))).toBe(true);
  });
  it('chaque expression de mot trouve ses formes et pas les autres', () => {
    expect('Déroger…').toMatch(EXPRESSIONS.dérogation);
    expect('Motif de la DÉROGATION').toMatch(EXPRESSIONS.dérogation);
    expect('Clé technique').toMatch(EXPRESSIONS['clé technique']);
    expect('Les workflows').toMatch(EXPRESSIONS.workflow);
    expect('objectif').not.toMatch(EXPRESSIONS.objet);
    expect('Propositions traitées').not.toMatch(EXPRESSIONS.trait);
    expect('Un trait lié').toMatch(EXPRESSIONS.trait);
    expect('portefeuille').not.toMatch(EXPRESSIONS.portée);
  });
});

describe('périmètre : identique à « Fichiers attribués » de la fiche', () => {
  const section = fiche.slice(fiche.indexOf('## Fichiers attribués'), fiche.indexOf('**Lus sans être modifiés'));
  const attribues = new Set([...section.matchAll(/`(src\/[^`]+\.(?:ts|tsx))`/g)].map((m) => m[1]!).filter((f) => !RETIRES.has(f)).map((f) => DEPLACES.get(f) ?? f).flatMap(decoupe));

  it('chaque fichier de code attribué est dans la table, et la table n’en contient pas d’autre (hors fichiers lus)', () => {
    const table = [...PERIMETRE.entries()].filter(([, e]) => e.cercle !== 'lecture').map(([f]) => f);
    expect([...attribues].sort()).toEqual(table.sort());
  });

  it('chaque fichier existe', () => {
    for (const f of PERIMETRE.keys()) expect(() => lire(f), f).not.toThrow();
  });

  it('history-events-table.tsx n’est pas attribué à M1 ; l’exception est levée (SM-29) : il dit « exception justifiée », plus « dérogation »', () => {
    expect(attribues.has(HISTORY_TABLE.fichier)).toBe(false);
    const texte = visible(lire(HISTORY_TABLE.fichier));
    expect(EXPRESSIONS[HISTORY_TABLE.mot].test(texte), 'le mot est revenu').toBe(false);
    expect(texte).toContain('exception justifiée');
  });

  it('« sans objet » : chaque fichier listé contient encore la locution', () => {
    for (const f of AVEC_SANS_OBJET) {
      expect(PERIMETRE.has(f), f).toBe(true);
      expect(SANS_OBJET.test(visible(lire(f))) || /\bsans objet\b/i.test(visible(lire(f))), f).toBe(true);
    }
  });
});

describe('aucun mot remplacé dans les textes visibles', () => {
  const sansConserves = (f: string, texte: string): string => Object.keys(CONSERVES[f] ?? {}).reduce((t, c) => t.split(c).join(''), texte);
  const restants = (f: string, mots: Mot[]): Mot[] => {
    const texte = sansConserves(f, sansLaLocution(visible(lire(f))));
    return mots.filter((m) => EXPRESSIONS[m].test(texte));
  };

  it.each([...PERIMETRE.entries()])('%s', (fichier, entree) => {
    const attendu = NON_FAIT[fichier] ?? [];
    const trouves = restants(fichier, entree.mots).filter((m) => !attendu.includes(m));
    expect(trouves).toEqual([]);
  });

  it('chaque texte conservé est encore dans son fichier', () => {
    for (const [fichier, textes] of Object.entries(CONSERVES)) {
      expect(PERIMETRE.has(fichier), fichier).toBe(true);
      for (const t of Object.keys(textes)) expect(visible(lire(fichier)), `${fichier} : « ${t} » n'est plus dans le fichier`).toContain(t);
    }
  });

  it('chaque mot de NON_FAIT est encore dans son fichier (une exception devenue inutile fait échouer l’essai)', () => {
    for (const [fichier, mots] of Object.entries(NON_FAIT)) {
      expect(PERIMETRE.has(fichier), fichier).toBe(true);
      const presents = restants(fichier, mots);
      for (const m of mots) expect(presents, `${fichier} : « ${m} » n'est plus à faire`).toContain(m);
    }
  });
});
