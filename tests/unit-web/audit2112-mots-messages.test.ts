/**
 * Audit du 21/12/2026, chantier « mots et messages » : NOV-04 (lexique unique, bulles d'aide, mots bannis), NOV-22 (phrases courtes),
 * STU-21 (25 mots par description), STU-12 (libellés dans les messages, liaison contrôlée dès son choix), STU-20, STU-22, FDP-13.
 * Les pages elles-mêmes sont mesurées dans l'application assemblée par `tests/e2e/s7-un-bouton-bleu.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import lexiqueGuide from '../../docs/guide/LEXIQUE.md?raw';
import type { Binding, TemplateSlot } from '../../src/core/contracts/api/documents';
import { validateBindings } from '../../src/core/documents/sources';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { BUSINESS_WORDS, bannedWordsIn, MAX_SENTENCE_WORDS, meaningInLabel, sentencesOf, shortText, wordCount } from '../../src/core/ui/lexique';
import { ShortText } from '../../src/renderer/components/short-text';
import { WordHelp } from '../../src/renderer/components/word-help';
import { liveIssues } from '../../src/renderer/features/documents/live-issues';
import { displayedTexts } from './textes-affiches';

const SOURCES = import.meta.glob('../../src/renderer/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const TEXTS = Object.entries(SOURCES).flatMap(([path, source]) => {
  const file = path.replace('../../src/renderer/', '');
  return displayedTexts(source, file).map((t) => ({ file, ...t }));
});

/** Textes où un mot banni a un autre sens, avec la raison. Une exception qui ne sert plus fait échouer l'essai. */
const EXCEPTIONS: { file: RegExp; text: RegExp; reason: string }[] = [
  { file: /^(components\/diagram|features\/diagrams)\//, text: /nœud/i, reason: 'le nœud d’un schéma, mot du dessin et non de l’informatique' },
  { file: /^features\/documents\/template-editor\/TemplateEditor\.tsx$/, text: /^\.template-canvas input/, reason: 'sélecteur de feuille de style, jamais affiché' },
  { file: /./, text: /files\/backup\/auto/, reason: 'nom réel d’un dossier du disque' },
  { file: /^features\/search\/gestures\.ts$/, text: /^[a-z0-9 ]+$/, reason: 'mots que la personne peut taper dans la recherche, jamais affichés' },
  { file: /^(components\/recovery\/RecoveryWordsInput|features\/projects\/views\/kanban-select-messages|features\/help\/shortcuts-help)\.tsx?$/, text: /(La touche Espace|: Espace choisit|Ctrl \+ Espace$)/, reason: 'la touche Espace du clavier' },
  { file: /^features\/imports\/ImportWizard\.tsx$/, text: /Espaces \(|Texte vide et espaces/, reason: 'les blancs d’un texte importé' },
  { file: /^features\/backup\/(BackupPage|common)\.tsx$/, text: /^Espace$/, reason: 'début du nom de fichier proposé : un nom de fichier ne change pas' },
];

/** Hors de l'interface, les messages du noyau, de la partie locale et du processus principal arrivent aussi à l'écran (mots-finaux). */
const MESSAGES = Object.entries(import.meta.glob('../../src/{core,backend,main}/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>).flatMap(([path, source]) => {
  const file = path.replace('../../src/', '');
  return displayedTexts(source, file).map((t) => ({ file, ...t }));
});
const FINAL_WORDS = ['espace', 'dossier exporté'];
const MESSAGE_EXCEPTIONS: { file: RegExp; text: RegExp; reason: string }[] = [
  { file: /^backend\/modules\/.*\/migrations\.ts$/, text: /./, reason: 'une mise à jour de la base est figée : son texte entre dans son empreinte' },
  { file: /^core\/methods\/builtin\/(phases-1\.1[12]|simple-1\.1[34])\.0\.ts$/, text: /./, reason: 'une version de méthode publiée ne change jamais' },
  { file: /^core\/contracts\/path-access\.ts$/, text: /./, reason: 'raisons écrites pour qui relit le code, jamais affichées' },
  { file: /^core\/ui\/(how-to|lexique)\.ts$/, text: /^(?:[a-z ]+|dossier exporté)$|espaces\?/, reason: 'mots que la personne peut taper dans la recherche, et la règle elle-même' },
  { file: /^backend\/modules\/backup\/schedule\.ts$/, text: /^Espace$/, reason: 'début du nom de fichier proposé : un nom de fichier ne change pas' },
  { file: /^(backend\/modules\/(connectors\/|documents\/odt)|core\/(connectors|documents|imports)\/|core\/(people\/index|portfolio\/workload))/, text: /espaces? (de bord|répétés?|OneDrive|insuffisant sur le serveur)|espaces ou fins|mot sans espace|ni espace|quota ou espace|\(retour à la ligne, espace|par une espace|vides?\/espaces|ponctuation ou espaces|^Espaces \(/, reason: 'un blanc dans un texte, ou la place chez un service extérieur' },
  { file: /^core\/formats\/documents\.ts$/, text: /\(espaces `text:s`/, reason: 'les blancs d’un document, nommés dans le format' },
  { file: /^backend\/modules\/backup\/export\.ts$/, text: /le blanc entre ses mots : espace, espace insécable/, reason: 'les blancs entre deux mots d’un nom' },
  { file: /^core\/connectors\/descriptors\/trello-cards\.ts$/, text: /votre espace de travail Trello/, reason: 'l’espace de travail de Trello, pas celui de Project OS' },
];

describe('lecture des textes affichés', () => {
  it('un paragraphe sur plusieurs lignes, avec du gras et une valeur, fait une seule phrase ; le code n’est pas lu', () => {
    const source = "// migration\nimport x from 'workflow brut';\nconst p = <div className=\"un deux trois\"><p>Le projet <strong>passe</strong>\n  à la version {v}.</p><Button title=\"Voir le détail\">Ouvrir</Button></div>;";
    expect(displayedTexts(source, 'a.tsx').map((t) => t.text)).toEqual(['Le projet passe à la version ….', 'Voir le détail', 'Ouvrir']);
  });
});

describe('NOV-04 — lexique unique', () => {
  it('le guide donne à chaque mot métier la même explication que l’application', () => {
    for (const { label, meaning } of Object.values(BUSINESS_WORDS)) expect(lexiqueGuide).toContain(`| **${label}** | ${meaning} |`);
  });

  it('les explications sont courtes et sans mot banni', () => {
    for (const { meaning } of Object.values(BUSINESS_WORDS)) {
      for (const s of sentencesOf(meaning)) expect(wordCount(s), s).toBeLessThan(20);
      expect(bannedWordsIn(meaning)).toEqual([]);
    }
  });

  it('un mot banni est reconnu entier, accents compris, au pluriel et en majuscule', () => {
    expect(bannedWordsIn('Migrations terminées')).toEqual(['migration']);
    expect(bannedWordsIn('Ce package est un émigré')).toEqual([]);
  });

  it('aucun texte de l’interface ne contient un mot banni, hors exceptions encore utiles', () => {
    const used = new Set<number>();
    const refused = TEXTS.filter((t) => {
      if (bannedWordsIn(t.text).length === 0) return false;
      const i = EXCEPTIONS.findIndex((e) => e.file.test(t.file) && e.text.test(t.text));
      if (i >= 0) used.add(i);
      return i < 0;
    });
    expect(refused.map((t) => `${t.file}:${t.line} ${bannedWordsIn(t.text)} : ${t.text}`)).toEqual([]);
    expect([...used].sort(), 'exceptions devenues inutiles').toEqual(EXCEPTIONS.map((_, i) => i));
  });

  it('mots finaux : « espace » seul et « dossier exporté » sont refusés, « Espace de travail » et l’espace disque sont admis', () => {
    expect(bannedWordsIn('Changer d’espace')).toEqual(['espace']);
    expect(bannedWordsIn('Mes espaces')).toEqual(['espace']);
    expect(bannedWordsIn('Ouvrir un dossier exporté')).toEqual(['dossier exporté']);
    expect(bannedWordsIn('Exporter le dossier du projet…')).toEqual(['dossier exporté']);
    expect(bannedWordsIn('Un dossier en clair ne peut pas porter ce nom')).toEqual(['dossier exporté']);
    // Le « Dossier du projet » de la Fiche projet et l'export d'un dossier d'opportunité gardent leur nom.
    expect(bannedWordsIn('Ouvrir le dossier du projet ; exporter le dossier d’opportunité')).toEqual([]);
    expect(bannedWordsIn('Mes Espaces de travail ; espace disque insuffisant')).toEqual([]);
  });

  it('mots finaux : « Espace de travail » garde sa majuscule dans toute l’interface', () => {
    expect(TEXTS.filter((t) => /(?<!\p{L})espaces? de travail/u.test(t.text)).map((t) => `${t.file}:${t.line} ${t.text}`)).toEqual([]);
  });

  it('mots finaux : aucun message du noyau, de la partie locale ni du processus principal ne dit « espace » seul', () => {
    const used = new Set<number>();
    const refused = MESSAGES.filter((t) => {
      if (!bannedWordsIn(t.text).some((w) => FINAL_WORDS.includes(w)) && !/(?<!\p{L})espaces? de travail/u.test(t.text)) return false;
      const i = MESSAGE_EXCEPTIONS.findIndex((e) => e.file.test(t.file) && e.text.test(t.text));
      if (i >= 0) used.add(i);
      return i < 0;
    });
    expect(refused.map((t) => `${t.file}:${t.line} ${t.text}`)).toEqual([]);
    expect([...used].sort((a, b) => a - b), 'exceptions devenues inutiles').toEqual(MESSAGE_EXCEPTIONS.map((_, i) => i));
  });

  it('bulle d’aide : bouton nommé, explication liée, fermée au départ', () => {
    const html = renderToStaticMarkup(createElement(WordHelp, { word: 'jalon' }));
    expect(html).toContain('aria-label="Que veut dire « Jalon » ?"');
    const id = /aria-describedby="([^"]+)"/.exec(html)![1]!;
    expect(html).toContain(`<span role="tooltip" id="${id}" class="word-help-bubble" hidden="">${BUSINESS_WORDS.jalon.meaning}</span>`);
  });

  it('menu du projet : les rubriques au nom métier portent leur explication, les autres rien', () => {
    expect(meaningInLabel('RAID')).toMatch(/^RAID : /);
    expect(meaningInLabel('Étapes et jalons')).toMatch(/^Jalon : /);
    expect(meaningInLabel('Registre des décisions')).toMatch(/^Registre : /);
    expect(meaningInLabel('Budget')).toBeUndefined();
  });
});

describe('NOV-22 — phrases courtes', () => {
  /**
   * Phrases de plus de 25 mots encore écrites dans l'interface, repliées ou montrées après un geste. Ce plafond ne monte jamais : on le
   * baisse quand on en réécrit. À l'ouverture des pages, il n'y en a plus aucune (parcours s7).
   */
  const REMAINING = 212;

  it('le nombre de phrases trop longues ne remonte pas', () => {
    const long = TEXTS.flatMap((t) => sentencesOf(t.text).filter((s) => wordCount(s) > MAX_SENTENCE_WORDS).map((s) => `${t.file}:${t.line} ${s}`));
    expect(long.length, `Phrases de plus de ${MAX_SENTENCE_WORDS} mots :\n${long.join('\n')}`).toBeLessThanOrEqual(REMAINING);
  });
});

describe('STU-21 — descriptions courtes', () => {
  it('chaque méthode fournie montre 25 mots au plus ; rien n’est perdu sous « En savoir plus »', () => {
    for (const def of [...BUILTIN_METHODS, ...METHOD_LIBRARY.map((e) => e.definition)]) {
      const { head, rest } = shortText(def.description);
      expect(wordCount(head), head).toBeLessThanOrEqual(25);
      expect(head.endsWith('…') ? rest : `${head} ${rest}`.trim()).toBe(def.description.trim());
    }
    for (const e of METHOD_LIBRARY) expect(wordCount(e.idea), e.idea).toBeLessThanOrEqual(25);
  });

  it('un texte court s’affiche sans bouton ; un texte long replie la suite', () => {
    expect(renderToStaticMarkup(createElement(ShortText, { text: 'Une phrase.' }))).toBe('<p>Une phrase.</p>');
    const html = renderToStaticMarkup(createElement(ShortText, { text: 'Première phrase. Seconde phrase.' }));
    expect(html).toMatch(/Première phrase\. <button[^>]*aria-expanded="false"[^>]*>En savoir plus<\/button>/);
    expect(html).toMatch(/hidden=""><p>Seconde phrase\.<\/p>/);
  });

  it('coupe à une ponctuation, sans deux-points ni parenthèse en l’air', () => {
    const words = (n: number) => Array.from({ length: n }, (_, i) => `mot${i}`).join(' ');
    expect(shortText(`${words(10)} : ${words(20)}`).head).toBe(`${words(10)}…`);
    expect(wordCount(shortText(words(40)).head)).toBe(25);
    expect(shortText('')).toEqual({ head: '', rest: '' });
    // Description saisie sur plusieurs lignes : la suite commence à la bonne lettre et garde ses retours à la ligne.
    expect(shortText('Marchés  publics\n\nMéthode de la DSI. Elle suit\ncinq étapes.')).toEqual({ head: 'Marchés publics Méthode de la DSI.', rest: 'Elle suit\ncinq étapes.' });
  });
});

describe('STU-12 — des libellés, pas des noms internes', () => {
  const def = BUILTIN_METHODS.find((m) => m.key === 'builtin.simple')!;
  const docTypeKey = def.objectTypes.find((t) => t.traits.includes('document'))!.key;
  const slot = (name: string): TemplateSlot => ({ slot: name, kind: 'scalar', columns: [], occurrences: 1 });
  const gone: Binding = { slot: 'budget', kind: 'scalar', source: 'project.fields.budget_inexistant', label: 'Projet — Budget voté' };

  it('le message nomme le champ et la méthode ; les noms internes sont dans le détail', () => {
    const [issue] = validateBindings([gone], [slot('budget')], { def, docTypeKey });
    expect(issue!.message).toBe(`« budget » : le champ du projet « Budget voté » a été supprimé ou renommé dans la méthode « ${def.name} » (version ${def.version}).`);
    expect(issue!.message).not.toMatch(/budget_inexistant|builtin\./);
    expect(issue!.detail).toBe('budget_inexistant');
  });

  it('une liaison est contrôlée dès son choix : le problème paraît ou disparaît sans enregistrer', () => {
    const slots = [slot('budget')];
    const target = { def, docTypeKey };
    const file = { slot: null, severity: 'error' as const, message: 'Fichier illisible.' };
    const saved = [file, ...validateBindings([], slots, target)];
    expect(saved).toHaveLength(2);
    expect(liveIssues(saved, [{ slot: 'budget', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' }], slots, target)).toEqual([file]);
    expect(liveIssues([file], [gone], slots, target).map((i) => i.slot)).toEqual([null, 'budget']);
    expect(liveIssues(saved, [], slots, null), 'méthode pas encore lue : problèmes du service').toBe(saved);
  });

  it('modèle de compte rendu : une donnée hors de la liste est dite par son libellé', () => {
    const [issue] = liveIssues([], [gone], [slot('budget')], { minutesFormat: 'docx' });
    expect(issue!.message).toContain('la donnée « Projet — Budget voté » est hors de la liste');
    expect(issue!.message).not.toContain('budget_inexistant');
  });
});

describe('textes précis', () => {
  const file = (name: string) => TEXTS.filter((t) => t.file === name).map((t) => t.text).join('\n');

  it('STU-20 : les fenêtres d’import de méthode ne parlent plus d’équipe', () => {
    expect(file('features/studio/PackDialogs.tsx')).not.toMatch(/équipe/);
  });

  it('STU-22 : l’import d’un modèle dit les sortes de fichier ; la liste des types est repliée', () => {
    const page = file('features/documents/TemplatesPage.tsx');
    expect(page).toContain('Fichier modèle (document Word, tableur ou présentation)');
    expect(page).toContain('Types de fichiers acceptés');
  });

  it('FDP-13 et FDP-14 : l’accueil et le dossier des documents disent que les fichiers joints ne sont pas chiffrés', () => {
    expect(file('shell/Welcome.tsx')).toContain('Le mot de passe chiffre leurs données ; les fichiers joints restent lisibles.');
    expect(file('features/documents/FolderSettings.tsx')).toMatch(/pas chiffrés/);
  });
});
