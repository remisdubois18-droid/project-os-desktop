/** Contrat unique du lecteur ONE facultatif ; texte F1, pertes et refus atomiques. */
import { z } from 'zod';

export const ONE_PROTOCOL = 'project-os-one/1' as const;
export const ONE_ENGINE_REVISION = 'fa4d7a044324af3bfe68727704a9789a08b36a3c' as const;
export const ONE_ENGINE_VERSION = '2.0.0' as const;
export const ONE_LIMITS = Object.freeze({
  inputBytes: 16 * 1024 * 1024, outputBytes: 8 * 1024 * 1024,
  pages: 256, blocks: 10_000, textBytes: 1024 * 1024, depth: 64, nodes: 100_000,
  memoryBytes: 512 * 1024 * 1024, cpuSeconds: 5, timeoutMs: 8_000, stderrBytes: 64 * 1024,
});
export const MAX_ONE_INPUT_BYTES = ONE_LIMITS.inputBytes;
export const ONE_SUCCESS_LOSS_KINDS = [
  'RICH_FORMATTING_NOT_RENDERED', 'LIST_FORMATTING_NOT_RENDERED', 'TABLE_LAYOUT_FLATTENED',
  'LINK_TARGETS_NOT_ACTIVATED', 'IMAGE_NOT_RENDERED', 'ATTACHMENT_NOT_EXTRACTED',
  'TAGS_NOT_RENDERED', 'AUTHOR_METADATA_EXCLUDED',
] as const;
export const ONE_REFUSAL_LOSS_KINDS = [
  'UNKNOWN_CONTENT', 'PARSER_WARNING_DETAILS_WITHHELD', 'INK_NOT_RENDERED',
  'EMBEDDED_INK_NOT_RENDERED', 'INK_RECOGNITION_NOT_RENDERED', 'MATH_NOT_RENDERED',
] as const;
export const ONE_LOSS_KINDS = [...ONE_SUCCESS_LOSS_KINDS, ...ONE_REFUSAL_LOSS_KINDS] as const;
export type OneLossKind = (typeof ONE_LOSS_KINDS)[number];
export const ONE_LOSS_LABELS: Readonly<Record<OneLossKind, string>> = Object.freeze({
  RICH_FORMATTING_NOT_RENDERED: 'Mise en forme du texte non reproduite',
  LIST_FORMATTING_NOT_RENDERED: 'Mise en forme des listes non reproduite',
  TABLE_LAYOUT_FLATTENED: 'Tableau présenté comme texte, sans sa mise en page',
  LINK_TARGETS_NOT_ACTIVATED: 'Cibles des liens non activées',
  IMAGE_NOT_RENDERED: 'Image non montrée',
  ATTACHMENT_NOT_EXTRACTED: 'Pièce jointe non extraite',
  TAGS_NOT_RENDERED: 'Étiquettes non reproduites',
  AUTHOR_METADATA_EXCLUDED: 'Métadonnées d’auteur exclues du texte',
  UNKNOWN_CONTENT: 'Contenu non compris',
  PARSER_WARNING_DETAILS_WITHHELD: 'Avertissement de lecture empêchant un aperçu fiable',
  INK_NOT_RENDERED: 'Encre manuscrite non lue',
  EMBEDDED_INK_NOT_RENDERED: 'Encre incorporée non lue',
  INK_RECOGNITION_NOT_RENDERED: 'Reconnaissance manuscrite non lue',
  MATH_NOT_RENDERED: 'Contenu mathématique non lu',
});
export const ONE_ENGINE_ERROR_CODES = [
  'LIMITS_UNAVAILABLE', 'INPUT_IO', 'INPUT_LIMIT', 'UNREADABLE_OR_UNSUPPORTED_SECTION',
  'NO_READABLE_PAGES', 'PAGE_LIMIT', 'BLOCK_LIMIT', 'TEXT_LIMIT', 'DEPTH_LIMIT',
  'NODE_LIMIT', 'OUTPUT_LIMIT', 'UNSUPPORTED_CONTENT',
] as const;
export type OneEngineErrorCode = (typeof ONE_ENGINE_ERROR_CODES)[number];

const count = z.number().int().min(1).max(ONE_LIMITS.nodes);
const index = z.number().int().min(0).max(ONE_LIMITS.pages - 1);
const level = z.number().int().min(-2_147_483_648).max(2_147_483_647);
export const oneLossSchema = z.strictObject({ kind: z.enum(ONE_LOSS_KINDS), count, pageIndex: index.optional() });
export type OneLoss = z.infer<typeof oneLossSchema>;
const successLossSchema = oneLossSchema.extend({ kind: z.enum(ONE_SUCCESS_LOSS_KINDS) });
function wellFormedText(text: string): boolean {
  for (let at = 0; at < text.length; at++) {
    const code = text.charCodeAt(at);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(++at);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return false;
    } else if (code >= 0xdc00 && code <= 0xdfff) return false;
  }
  return true;
}
const paragraphSchema = z.strictObject({ kind: z.literal('paragraph'), text: z.string().max(ONE_LIMITS.textBytes).refine(wellFormedText) });
const pageSchema = z.strictObject({ index, level, blocks: z.array(paragraphSchema).max(ONE_LIMITS.blocks) });
export const oneReadSuccessSchema = z.strictObject({
  protocol: z.literal(ONE_PROTOCOL), ok: z.literal(true),
  pages: z.array(pageSchema).min(1).max(ONE_LIMITS.pages),
  losses: z.array(successLossSchema).max(ONE_SUCCESS_LOSS_KINDS.length * (ONE_LIMITS.pages + 1)),
  stats: z.strictObject({
    inputBytes: z.number().int().min(1).max(ONE_LIMITS.inputBytes),
    pages: z.number().int().min(1).max(ONE_LIMITS.pages),
    blocks: z.number().int().min(0).max(ONE_LIMITS.blocks),
    textBytes: z.number().int().min(0).max(ONE_LIMITS.textBytes),
  }),
}).superRefine((result, ctx) => {
  let blocks = 0;
  let textBytes = 0;
  const encoder = new TextEncoder();
  result.pages.forEach((page, ordinal) => {
    if (page.index !== ordinal) ctx.addIssue({ code: 'custom', message: 'Indices de pages non contigus.', path: ['pages', ordinal, 'index'] });
    blocks += page.blocks.length;
    for (const block of page.blocks) textBytes += encoder.encode(block.text).byteLength;
  });
  if (result.stats.pages !== result.pages.length || result.stats.blocks !== blocks || result.stats.textBytes !== textBytes ||
      blocks > ONE_LIMITS.blocks || textBytes > ONE_LIMITS.textBytes) {
    ctx.addIssue({ code: 'custom', message: 'Comptes de lecture incohérents ou excessifs.', path: ['stats'] });
  }
  const seen = new Set<string>();
  for (const [ordinal, loss] of result.losses.entries()) {
    if (loss.pageIndex !== undefined && loss.pageIndex >= result.pages.length) {
      ctx.addIssue({ code: 'custom', message: 'Perte associée à une page inexistante.', path: ['losses', ordinal, 'pageIndex'] });
    }
    const key = `${loss.kind}/${loss.pageIndex ?? 'section'}`;
    if (seen.has(key)) ctx.addIssue({ code: 'custom', message: 'Perte déclarée deux fois.', path: ['losses', ordinal] });
    seen.add(key);
  }
});
export const oneReadFailureSchema = z.strictObject({
  protocol: z.literal(ONE_PROTOCOL), ok: z.literal(false),
  error: z.strictObject({ code: z.enum(ONE_ENGINE_ERROR_CODES) }),
  losses: z.array(oneLossSchema).max(ONE_LOSS_KINDS.length * (ONE_LIMITS.pages + 1)),
});
export const oneReadResultSchema = z.union([oneReadSuccessSchema, oneReadFailureSchema]);
export type OneReadSuccess = z.infer<typeof oneReadSuccessSchema>;
export type OneReadResult = z.infer<typeof oneReadResultSchema>;

const wireLimitsSchema = z.strictObject({
  inputBytes: z.literal(ONE_LIMITS.inputBytes), outputBytes: z.literal(ONE_LIMITS.outputBytes),
  pages: z.literal(ONE_LIMITS.pages), blocks: z.literal(ONE_LIMITS.blocks),
  textBytes: z.literal(ONE_LIMITS.textBytes), depth: z.literal(ONE_LIMITS.depth), nodes: z.literal(ONE_LIMITS.nodes),
});
export const oneCapabilitiesSchema = z.strictObject({
  protocol: z.literal(ONE_PROTOCOL), ok: z.literal(true),
  engine: z.strictObject({ name: z.literal('onenote_parser'), version: z.literal(ONE_ENGINE_VERSION), revision: z.literal(ONE_ENGINE_REVISION) }),
  formats: z.tuple([z.literal('one')]), operations: z.tuple([z.literal('read-section')]),
  limits: wireLimitsSchema,
  // Quotas du système (processus natif) ou plafond de mémoire du module WebAssembly (sans quota de CPU : le délai est tenu
  // par l'hôte, D-57). Le moteur WebAssembly n'est pas une frontière du système d'exploitation.
  osLimits: z.union([
    z.strictObject({
      installed: z.literal(true), kind: z.enum(['posix-rlimit', 'windows-job-object']),
      memoryBytes: z.number().int().min(1).max(ONE_LIMITS.memoryBytes),
      cpuSeconds: z.number().int().min(1).max(ONE_LIMITS.cpuSeconds),
    }),
    z.strictObject({
      installed: z.literal(true), kind: z.literal('wasm-memory'),
      memoryBytes: z.number().int().min(1).max(ONE_LIMITS.memoryBytes),
    }),
  ]),
});
export type OneCapabilities = z.infer<typeof oneCapabilitiesSchema>;

export const oneComponentManifestSchema = z.strictObject({
  schema: z.literal('project-os-one-component/1'), protocol: z.literal(ONE_PROTOCOL),
  engine: z.strictObject({ name: z.literal('onenote_parser'), version: z.literal(ONE_ENGINE_VERSION), revision: z.literal(ONE_ENGINE_REVISION) }),
  target: z.strictObject({
    platform: z.enum(['linux', 'win32']), arch: z.literal('x64'),
    triple: z.string().min(1).max(100), qualified: z.boolean(),
  }),
  files: z.array(z.strictObject({
    path: z.string().min(1).max(300).refine((path) => path.split('/').every((part) =>
      /^(?!\.{1,2}$)[A-Za-z0-9._-]+$/.test(part) && !part.endsWith('.') &&
      !/^(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\..*)?$/i.test(part))),
    sha256: z.string().regex(/^[a-f0-9]{64}$/), bytes: z.number().int().min(1).max(128 * 1024 * 1024),
    role: z.enum(['binary', 'probe', 'probe-expected', 'license', 'source', 'patch']),
  })).min(5).max(1_000),
}).superRefine((manifest, ctx) => {
  const paths = manifest.files.map((file) => file.path);
  if (new Set(paths.map((path) => path.toLowerCase())).size !== paths.length) ctx.addIssue({ code: 'custom', message: 'Chemin de composant dupliqué ou alias de casse.', path: ['files'] });
  for (const role of ['binary', 'probe', 'probe-expected'] as const) {
    if (manifest.files.filter((file) => file.role === role).length !== 1) ctx.addIssue({ code: 'custom', message: 'Entrée de composant obligatoire absente ou dupliquée.', path: ['files'] });
  }
  for (const role of ['license', 'source'] as const) {
    if (!manifest.files.some((file) => file.role === role)) ctx.addIssue({ code: 'custom', message: 'Sources ou notices du composant absentes.', path: ['files'] });
  }
});
export type OneComponentManifest = z.infer<typeof oneComponentManifestSchema>;

export const onePreviewMetadataSchema = z.strictObject({
  fidelity: z.literal('F1'),
  pages: z.array(z.strictObject({
    index, level, paragraphStart: z.number().int().min(0).max(ONE_LIMITS.blocks),
    paragraphCount: z.number().int().min(0).max(ONE_LIMITS.blocks),
  })).min(1).max(ONE_LIMITS.pages),
  losses: z.array(successLossSchema).max(ONE_SUCCESS_LOSS_KINDS.length * (ONE_LIMITS.pages + 1)),
});
export type OnePreviewMetadata = z.infer<typeof onePreviewMetadataSchema>;

export interface OneComponentIdentity {
  protocol: typeof ONE_PROTOCOL;
  engineVersion: typeof ONE_ENGINE_VERSION;
  engineRevision: typeof ONE_ENGINE_REVISION;
  platform: 'linux' | 'win32';
  arch: 'x64';
  binarySha256: string;
  componentSha256: string;
}
export const ONE_UNAVAILABLE_REASONS = [
  'UNSUPPORTED_PLATFORM', 'COMPONENT_MISSING', 'COMPONENT_INVALID',
  'CAPABILITIES_INVALID', 'LIMITS_UNAVAILABLE', 'PROBE_FAILED',
  // Confinement Bubblewrap absent ou refusé par le système (décision 11A, 2026-10-15) : aucun repli sans confinement.
  'SANDBOX_UNAVAILABLE',
] as const;
export type OneReaderStatus =
  | { available: true; reason: 'AVAILABLE'; message: string; component: OneComponentIdentity }
  | { available: false; reason: (typeof ONE_UNAVAILABLE_REASONS)[number]; message: string; component: null };
