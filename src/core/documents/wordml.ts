/**
 * Traitement des parties WordprocessingML (document, en-têtes, pieds de page) — logique pure.
 *
 * Syntaxe des modèles (hypothèse réversible, DOCX d'abord) :
 * - `{{nom}}` : emplacement simple, remplacé par une valeur ;
 * - `{{liste.colonne}}` dans une ligne de tableau : la ligne est répétée pour chaque objet de la liste.
 * - `{{si nom}}` … `{{sinon}}` … `{{fin si}}`, seuls sur leur ligne : partie montrée sous condition (`sections.ts`, D-599).
 * Word découpe souvent un texte en plusieurs « runs » (correcteur, révisions) : les emplacements sont
 * reconstitués sur l'ensemble du paragraphe.
 *
 * À la génération, chaque emplacement devient un contrôle de contenu (`w:sdt`) balisé `pos:…`, ce qui le
 * garde repérable après modification du document dans un éditeur (relecture des divergences, UC-28).
 * Une valeur absente est écrite comme un marqueur visible (surligné), jamais inventée (UC-25).
 *
 * Point d'entrée : le code est réparti par rôle dans les fichiers `wordml-*.ts` ; ce qui n'est pas nommé ici leur est propre.
 */
export {
  PLACEHOLDER_RE,
  SLOT_NAME_PATTERN,
  SLOT_NAME_RE,
  SLOT_NAME_PHRASE,
  TAG_PREFIX,
  type PlaceholderName,
  parsePlaceholder,
  EMPTY_LIST_TEXT,
  emptyListText,
  MAX_EXAMINED_PARAGRAPH_CHARS,
  checkParagraphChars,
  elementTextSize,
} from './wordml-slots';
export { emptyText, missingMarker } from './missing-marker';
export {
  type SlotUsage,
  type TemplateProblem,
  type PartInspection,
  inspectPart,
  summarizeInspection,
} from './wordml-inspect';
export {
  cellSpans,
  type RenderCell,
  type RenderModel,
  MAX_RENDERED_CHARS,
  MAX_RENDERED_NODES,
  RenderBudget,
  type RenderPlanEngine,
  planRender,
  elementNodeCount,
  scalarTag,
  cellTag,
  emptyListTag,
  type ParsedTag,
  parseTag,
  type RenderReport,
  reportSections,
  Renderer,
  type ReadControl,
  readControls,
  extractText,
  paragraphTexts,
  textBoxParagraphTexts,
  commentParagraphTexts,
} from './wordml-render';
export {
  type LinkedData,
  type NativeParsed,
  type NativeBodyBlock,
  type NativeBody,
  readNativeBody,
  nativeLinkKey,
  nativeApiBlocks,
  alignSegments,
  applyNativeEdits,
  nativeDocumentXml,
} from './wordml-native';
export { NativeParts } from './wordml-parts';
export {
  boundedElementText,
  type DocxReview,
  readDocxReview,
  runningReferences,
  partHasRevision,
  RUNNING_LIMITS,
  runningTextWeight,
  readRunningText,
} from './wordml-review';
