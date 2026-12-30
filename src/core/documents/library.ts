/**
 * Bibliothèque générique de modèles documentaires — logique pure.
 *
 * Un modèle de la bibliothèque est ANONYME et SANS APPARTENANCE : il n'est rattaché à aucune méthode, organisation ou
 * projet ; il ne contient ni nom, ni logo, ni coordonnées, ni auteur, ni donnée réelle, ni métadonnée identifiante
 * (aucune partie `docProps` n'est produite) ; il n'utilise que des emplacements aux noms neutres. L'utilisateur le
 * prévisualise, l'ajoute à son espace (copie qui lui appartient), l'adapte, puis l'associe s'il le souhaite à une
 * méthode et à un type de document. Une évolution ou un retrait d'un modèle de ce catalogue ne touche jamais les
 * copies déjà ajoutées aux espaces.
 *
 * Aussi : repérage et retrait explicite des métadonnées identifiantes d'un fichier importé (anonymisation à la demande).
 */
import { documentXmlOf, type LibraryBlock } from './wordml-build';
import { depthError, sizeError } from './active-content';
import { isAiMark } from './ai-mark';
import { attr, depthExceeds, elements, rawElementsExceed, parseXml, rootElement, serializeXml, walk, type XmlElement } from './xml';
import { inspectPart, Renderer, paragraphTexts, summarizeInspection, type PartInspection } from './wordml';
import { sampleRenderModel } from './sources';
import { DELIVERABLE_TEMPLATES } from './library-deliverables';
import { MINUTES_LIBRARY } from './library-minutes';

export interface LibraryTemplate {
  /** Clé stable du catalogue (ex. `generique.note`). */
  key: string;
  /** Version du modèle dans le catalogue (information ; la copie de l'espace ne change jamais). */
  version: number;
  name: string;
  description: string;
  blocks: LibraryBlock[];
}

/** Catalogue fourni. Noms d'emplacements neutres ; aucun contenu propre à une organisation. */
export const LIBRARY: readonly LibraryTemplate[] = [
  {
    key: 'generique.note',
    version: 1,
    name: 'Note (modèle générique)',
    description: 'Note courte : titre, objet, rédaction, contenu. Emplacements neutres à relier aux données de votre choix.',
    blocks: [
      { kind: 'title', text: '{{titre}}' },
      { kind: 'field', label: 'Projet', text: '{{projet}}' },
      { kind: 'field', label: 'Référence', text: '{{reference}}' },
      { kind: 'field', label: 'Rédaction', text: '{{redacteur}}' },
      { kind: 'field', label: 'Date', text: '{{date}}' },
      { kind: 'heading', text: 'Objet' },
      { kind: 'text', text: '{{objet}}' },
      { kind: 'heading', text: 'Contenu' },
      { kind: 'text', text: '{{contenu}}' },
    ],
  },
  {
    key: 'generique.compte_rendu',
    version: 1,
    name: 'Compte rendu (modèle générique)',
    description: 'Compte rendu avec un tableau d’éléments suivis (une ligne par élément).',
    blocks: [
      { kind: 'title', text: '{{titre}}' },
      { kind: 'field', label: 'Date', text: '{{date}}' },
      { kind: 'field', label: 'Participants', text: '{{participants}}' },
      { kind: 'heading', text: 'Synthèse' },
      { kind: 'text', text: '{{synthese}}' },
      { kind: 'heading', text: 'Éléments suivis' },
      { kind: 'table', list: 'elements', columns: [{ header: 'Réf.', column: 'ref' }, { header: 'Intitulé', column: 'titre' }, { header: 'Statut', column: 'statut' }] },
    ],
  },
  {
    key: 'generique.suivi',
    version: 1,
    name: 'Tableau de suivi (modèle générique)',
    description: 'État d’avancement : un tableau d’éléments avec responsable, échéance et statut.',
    blocks: [
      { kind: 'title', text: 'Suivi — {{projet}}' },
      { kind: 'field', label: 'Date', text: '{{date}}' },
      {
        kind: 'table',
        list: 'elements',
        columns: [
          { header: 'Réf.', column: 'ref' },
          { header: 'Intitulé', column: 'titre' },
          { header: 'Responsable', column: 'responsable' },
          { header: 'Échéance', column: 'echeance' },
          { header: 'Statut', column: 'statut' },
        ],
      },
    ],
  },
  ...DELIVERABLE_TEMPLATES,
];

export function libraryTemplate(key: string): LibraryTemplate | undefined {
  return LIBRARY.find((t) => t.key === key) ?? MINUTES_LIBRARY.find((t) => t.key === key); // CR-MODELE : modèle neutre de compte rendu, ajouté par sa clé.
}

/** XML du corps d'un modèle de la bibliothèque. */
export function libraryDocumentXml(t: LibraryTemplate): string {
  return documentXmlOf(t.blocks);
}

/** Emplacements et aperçu (valeurs d'exemple = noms des emplacements) d'un modèle de la bibliothèque. */
export function previewLibrary(t: LibraryTemplate) {
  const doc = parseXml(libraryDocumentXml(t));
  const acc: PartInspection = { slots: new Map(), malformed: [] };
  inspectPart(doc, acc);
  const { slots, problems } = summarizeInspection(acc);
  const r = new Renderer(sampleRenderModel([], slots));
  r.renderPart(doc);
  return { slots, problems: problems.map((p) => p.message), paragraphs: paragraphTexts(doc) };
}

/* ------------------------------------------------------------------ Métadonnées identifiantes */

/** Éléments de propriétés dont le texte identifie une personne ou une organisation. */
const IDENTIFYING_ELEMENTS: Record<string, string> = {
  'dc:creator': 'Auteur',
  'cp:lastModifiedBy': 'Dernière modification par',
  'Company': 'Société',
  'Manager': 'Responsable',
  'Template': 'Modèle d’origine',
  'HyperlinkBase': 'Base des liens',
  // Paquets ODF (`meta.xml` ; `dc:creator` sert aussi aux révisions et aux commentaires) : lot FMT-1.
  'meta:initial-creator': 'Auteur initial',
  'meta:printed-by': 'Imprimé par',
};
/** Propriété personnalisée ODF (`meta:user-defined`) ; modèle d'origine ODF (`meta:template`, désigné par ses attributs). */
const ODF_USER_DEFINED = 'meta:user-defined';
const ODF_TEMPLATE = 'meta:template';
/** Attributs d'auteur (révisions, commentaires, personnes). */
const IDENTIFYING_ATTRS = ['w:author', 'w:initials', 'w15:author', 'w15:userId', 'w15:providerId'];
export const ANONYMOUS = 'Anonyme';

export interface MetadataFinding {
  part: string;
  label: string;
  value: string;
}

/**
 * Auteurs et noms d'utilisateurs des classeurs et des présentations (mission 2 ; relance 1, M2-L-6), reconnus par
 * l'élément racine de la partie et non par son nom (un producteur peut ranger les commentaires ailleurs que dans
 * `xl/commentsN.xml`) : élément `author` des commentaires d'un classeur (SpreadsheetML) ; attributs des personnes
 * (`personList`), des auteurs de commentaires d'une présentation (`cmAuthorLst`, `authorLst`), des révisions partagées
 * (`headers`, `users`) et de la réservation du classeur (`fileSharing`).
 */
const SML_NS = /spreadsheetml/;
const ATTR_RULES: { root: RegExp; element: RegExp; attrs: string[]; label: string }[] = [
  { root: /^personList$/, element: /(^|:)person$/, attrs: ['displayName', 'userId', 'providerId'], label: 'Auteur (commentaire ou personne)' },
  { root: /^(cmAuthorLst|authorLst)$/, element: /(^|:)(cmAuthor|author)$/, attrs: ['name', 'initials', 'userId', 'providerId'], label: 'Auteur (commentaire ou personne)' },
  { root: /^headers$/, element: /(^|:)header$/, attrs: ['userName'], label: 'Nom d’utilisateur (révision partagée)' },
  { root: /^users$/, element: /(^|:)userInfo$/, attrs: ['name'], label: 'Nom d’utilisateur (révision partagée)' },
  { root: /^workbook$/, element: /(^|:)fileSharing$/, attrs: ['userName'], label: 'Nom d’utilisateur (réservation du classeur)' },
];
/** Chemin d'enregistrement du classeur (`x15ac:absPath`, écrit par Excel : dossier et nom d'utilisateur Windows). */
const ABS_PATH = /(^|:)absPath$/;
const localOf = (name: string) => name.replace(/^.*:/, '');
/** Espace de noms de l'élément racine (préfixe résolu sur ses propres déclarations). */
const rootNamespace = (root: XmlElement) => {
  const i = root.name.indexOf(':');
  return attr(root, i < 0 ? 'xmlns' : `xmlns:${root.name.slice(0, i)}`) ?? '';
};
const isSmlComments = (root: XmlElement) => localOf(root.name) === 'comments' && SML_NS.test(rootNamespace(root));

function textOf(e: XmlElement): string {
  return e.children.map((c) => (c.type === 'text' ? c.raw : '')).join('');
}

/**
 * Filtre rapide (texte brut) : une partie qui ne contient aucun des noms d'éléments ou d'attributs reconnus ci-dessus
 * n'est pas analysée (une feuille de calcul volumineuse, par exemple). Liste tenue avec les règles de ce fichier.
 */
const MAY_IDENTIFY = /creator|lastModifiedBy|Company|Manager|Template|HyperlinkBase|printed-by|user-defined|property|author|initials|userId|providerId|displayName|userName|userInfo|absPath/i;

/** Métadonnées identifiantes présentes dans une partie (lecture seule). */
export function findIdentifyingMetadata(part: string, xml: string): MetadataFinding[] {
  const out: MetadataFinding[] = [];
  if (!MAY_IDENTIFY.test(xml)) return out;
  if (rawElementsExceed(xml)) throw sizeError(part);
  let root: XmlElement;
  try {
    root = rootElement(parseXml(xml, { externalDoctype: true }));
  } catch {
    return out;
  }
  // Imbrication anormale : refus expliqué avant les parcours récursifs (M2R1-L-5).
  if (depthExceeds(root)) throw depthError(part);
  const smlComments = isSmlComments(root);
  const rules = ATTR_RULES.filter((r) => r.root.test(localOf(root.name)));
  const visit = (e: XmlElement) => {
    const label = IDENTIFYING_ELEMENTS[e.name];
    if (label && textOf(e).trim()) out.push({ part, label, value: textOf(e).trim() });
    if (part === 'docProps/custom.xml' && e.name === 'property' && !isAiMark(attr(e, 'name'), elements(e).map(textOf).join('')) && elements(e).some((v) => textOf(v).trim())) {
      out.push({ part, label: 'Propriété personnalisée', value: attr(e, 'name') ?? '' });
    }
    if (e.name === ODF_USER_DEFINED && textOf(e).trim() && !isAiMark(attr(e, 'meta:name'), textOf(e).trim())) out.push({ part, label: 'Propriété personnalisée', value: attr(e, 'meta:name') ?? '' });
    if (e.name === ODF_TEMPLATE) {
      const v = (attr(e, 'xlink:title') || attr(e, 'xlink:href') || '').trim();
      if (v) out.push({ part, label: 'Modèle d’origine', value: v });
    }
    if (smlComments && localOf(e.name) === 'author' && textOf(e).trim() && textOf(e).trim() !== ANONYMOUS) {
      out.push({ part, label: 'Auteur (commentaire)', value: textOf(e).trim() });
    }
    for (const rule of rules) {
      if (!rule.element.test(e.name)) continue;
      for (const a of rule.attrs) {
        const v = attr(e, a)?.trim();
        if (v && v !== ANONYMOUS && !(a === 'initials' && v === 'A')) out.push({ part, label: a === 'initials' ? 'Initiales (commentaire)' : rule.label, value: v });
      }
    }
    if (ABS_PATH.test(e.name) && attr(e, 'url')?.trim()) out.push({ part, label: 'Chemin d’enregistrement', value: attr(e, 'url')!.trim() });
    for (const a of IDENTIFYING_ATTRS) {
      const v = attr(e, a);
      // Valeurs neutres posées par l'anonymisation : pas une donnée identifiante.
      if (v && v.trim() && v !== ANONYMOUS && !(a.endsWith('initials') && v === 'A')) out.push({ part, label: a.endsWith('initials') ? 'Initiales (révision ou commentaire)' : 'Auteur (révision, commentaire ou personne)', value: v.trim() });
    }
  };
  visit(root);
  walk(root, (e) => {
    visit(e);
  });
  return out;
}

/**
 * Retire les métadonnées identifiantes d'une partie (texte des propriétés vidé, auteurs de révisions et commentaires
 * remplacés par « Anonyme », propriétés personnalisées vidées). Retourne la partie modifiée, ou `null` si inchangée.
 */
export function anonymizePart(part: string, xml: string): string | null {
  if (findIdentifyingMetadata(part, xml).length === 0) return null;
  const doc = parseXml(xml, { externalDoctype: true });
  const smlComments = isSmlComments(rootElement(doc));
  const rules = ATTR_RULES.filter((r) => r.root.test(localOf(rootElement(doc).name)));
  const clean = (e: XmlElement) => {
    if (IDENTIFYING_ELEMENTS[e.name]) e.children = [];
    if (part === 'docProps/custom.xml' && e.name === 'property' && !isAiMark(attr(e, 'name'), elements(e).map(textOf).join(''))) {
      for (const v of elements(e)) v.children = [];
    }
    if (e.name === ODF_USER_DEFINED && !isAiMark(attr(e, 'meta:name'), textOf(e).trim())) e.children = [];
    // Modèle d'origine ODF : l'élément entier est retiré (un lien vide ne serait pas valide).
    e.children = e.children.filter((c) => !(c.type === 'element' && c.name === ODF_TEMPLATE));
    for (const a of e.attrs) {
      if (IDENTIFYING_ATTRS.includes(a.name) && a.raw.trim()) a.raw = a.name.endsWith('initials') ? 'A' : a.name.endsWith('author') ? ANONYMOUS : '';
    }
    if (smlComments && localOf(e.name) === 'author' && textOf(e).trim()) e.children = [{ type: 'text', raw: ANONYMOUS }];
    for (const rule of rules) {
      if (!rule.element.test(e.name)) continue;
      for (const a of e.attrs) if (rule.attrs.includes(a.name) && a.raw.trim()) a.raw = a.name === 'initials' ? 'A' : ['name', 'displayName', 'userName'].includes(a.name) ? ANONYMOUS : '';
    }
    // Chemin d'enregistrement : l'élément est retiré (un chemin vide ne serait pas valide).
    e.children = e.children.filter((c) => !(c.type === 'element' && ABS_PATH.test(c.name)));
  };
  const root = rootElement(doc);
  clean(root);
  walk(root, (e) => {
    clean(e);
  });
  return serializeXml(doc);
}
