/**
 * TABLEAU-BLANC TB-3 — le tableau blanc branché dans le modèle des schémas : une sorte reconnue au chargement, par un
 * aiguillage sur `kind === 'whiteboard'` (jamais une branche par défaut), sans rien changer à la carte ni à la procédure.
 *
 * - Carte et procédure : octets écrits, dessins et plans **à l'octet** (empreintes relevées sur la tête de départ
 *   `024d0be01`, avant tout changement de TB-3).
 * - Tableau blanc : relu, écrit, dessiné et mis en plan par les portes communes (`checkDiagram`, `parseDiagramBytes`,
 *   `encodeDiagram`, `diagramModelSchema`, `diagramSvg`, `outlineEntries`, `diagramOutline`).
 * - Format (TB-D4) : « plus récent » se juge par sorte — carte, procédure ou sorte inconnue au-delà de 1, tableau blanc
 *   au-delà de 2. Un poste d'avant (lecteur v1 figé) lit un tableau blanc comme « plus récent ».
 * - Contrat : les messages et les chemins rendus par `diagramModelSchema` sont ceux de la sorte, non dégradés.
 * - PNG (TB-D11) : une réduction existe toujours pour le plus grand dessin possible.
 */
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import * as diagrams from '../../src/core/diagrams';
import { checkDiagram, diagramModelSchema, diagramOutline, diagramSvg, DIAGRAM_KINDS, DIAGRAM_LIMITS, DIAGRAM_PNG_LIMITS, DIAGRAM_SCHEMA_VERSION, emptyDiagram, encodeDiagram, newerDiagramFormat, outlineEntries, parseDiagramBytes, PNG_MAX_PIXELS, pngMatchesDrawing, pngScaleFor, pngSize } from '../../src/core/diagrams';
import { PosError } from '../../src/core/contracts/errors';
import { checkWhiteboard, encodeWhiteboard, WHITEBOARD_SCHEMA_VERSION, whiteboardModelSchema } from '../../src/core/diagrams/whiteboard-model';
import { whiteboardOutline, whiteboardOutlineEntries } from '../../src/core/diagrams/whiteboard-outline';
import { whiteboardSvg } from '../../src/core/diagrams/whiteboard-svg';
import { deepMindmap, hostileMindmap, sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';
import * as v1 from '../fixtures/tableau-blanc/lecteur-v1';
import { hostileWhiteboard, sampleWhiteboard } from '../fixtures/tableau-blanc/models';

const sha = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');
const refusalOf = (run: () => unknown): PosError => {
  try {
    run();
  } catch (e) {
    if (PosError.is(e)) return e;
    throw e;
  }
  throw new Error('Un refus était attendu.');
};
const issuesOf = (schema: { safeParse(v: unknown): { success: boolean; error?: { issues: { path: PropertyKey[]; message: string; code: string }[] } } }, value: unknown) => {
  const parsed = schema.safeParse(value);
  return parsed.success ? null : parsed.error!.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message, code: i.code }));
};

describe('TB-3 — carte d’idées et procédure : rien ne change, à l’octet', () => {
  it('octets écrits par `encodeDiagram` : mêmes qu’avant TB-3', () => {
    const all = Buffer.concat([sampleMindmap(), sampleProcedure(), hostileMindmap(), deepMindmap(50)].map((m) => Buffer.from(encodeDiagram(m).bytes)));
    expect(all).toHaveLength(4901);
    expect(sha(all)).toBe('1b7f471990d73722443aca75180be599deb6a610909154eb808409374f4bf976');
  });

  it('dessins SVG : empreinte de TB-2 (relevée avant tout passage sur `svg-writer.ts`)', () => {
    // Seule la description a changé de mots depuis (D-1424) : « 5 formes, 4 liens » au lieu de « 5 nœud(s), 4 lien(s) ».
    const all = [diagramSvg(sampleMindmap(), { title: 'Carte du projet' }), diagramSvg(sampleProcedure()), diagramSvg(hostileMindmap())].map((d) => d.svg).join('\n').replace(/ : (\d+) formes?, (\d+) liens?\./g, ' : $1 nœud(s), $2 lien(s).');
    expect(all).toHaveLength(9685);
    expect(sha(all)).toBe('72668c2b93a0826d4406a4bbb9fd3f0ad02330ab41b23c46f98ae2cba96b6028');
  });

  it('plans textuels : mêmes qu’avant TB-3', () => {
    const all = [sampleMindmap(), sampleProcedure(), hostileMindmap()].map((m) => diagramOutline(m)).join('\n--\n');
    expect(all).toHaveLength(790);
    expect(sha(all)).toBe('71e460c3787f772b0827cb862947bb95a1139ba66b8dc8e80d84bf9523c62752');
  });

  it('sortes, version et schéma vide des schémas : inchangés', () => {
    expect([...DIAGRAM_KINDS]).toEqual(['mindmap', 'procedure', 'orgchart']);
    expect(DIAGRAM_SCHEMA_VERSION).toBe(1);
    expect(WHITEBOARD_SCHEMA_VERSION).toBe(2);
    expect(emptyDiagram('mindmap', 'Idée')).toEqual({ schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'n1', label: 'Idée', x: 0, y: 0 }], edges: [] });
    expect(emptyDiagram('procedure', 'Début')).toEqual({ schemaVersion: 1, kind: 'procedure', nodes: [{ id: 'n1', label: 'Début', shape: 'start', x: 0, y: 0 }], edges: [] });
    // `newerDiagramFormat` (marque d'un refus) : inchangé.
    expect(newerDiagramFormat({ newerFormat: 2 })).toBe(2);
    expect(newerDiagramFormat({ newerFormat: 1 })).toBeNull();
  });

  it('une carte écrite par ce code est relue par un poste d’avant (lecteur v1 figé)', () => {
    for (const model of [sampleMindmap(), sampleProcedure(), hostileMindmap()]) expect(v1.parseDiagramBytes(encodeDiagram(model).bytes)).toEqual(model);
  });
});

describe('TB-3 — tableau blanc par les portes communes', () => {
  it('reconnu par `checkDiagram` et par `diagramModelSchema` : même modèle que `checkWhiteboard`', () => {
    for (const board of [sampleWhiteboard(), hostileWhiteboard()]) {
      expect(checkDiagram(board)).toEqual(checkWhiteboard(board));
      expect(diagramModelSchema.parse(board)).toEqual(checkWhiteboard(board));
    }
    expect(checkDiagram(sampleWhiteboard()).kind).toBe('whiteboard');
  });

  it('écrit et relu : mêmes octets que `encodeWhiteboard`, clés dans l’ordre du format, même modèle au retour', () => {
    const shuffled = { strokes: sampleWhiteboard().strokes, nodes: sampleWhiteboard().nodes, kind: 'whiteboard', edges: sampleWhiteboard().edges, schemaVersion: 2 };
    const { model, bytes } = encodeDiagram(shuffled);
    expect(Buffer.from(bytes).equals(Buffer.from(encodeWhiteboard(sampleWhiteboard()).bytes))).toBe(true);
    expect(model).toEqual(sampleWhiteboard());
    expect(parseDiagramBytes(bytes)).toEqual(sampleWhiteboard());
    expect(Object.keys(JSON.parse(new TextDecoder().decode(bytes)) as object)).toEqual(['schemaVersion', 'kind', 'nodes', 'edges', 'strokes']);
  });

  it('dessiné par `diagramSvg` : le dessin de l’écrivain du tableau blanc, jamais celui d’une procédure', () => {
    for (const board of [sampleWhiteboard(), hostileWhiteboard()]) {
      expect(diagramSvg(board, { title: 'Atelier' })).toEqual(whiteboardSvg(board, { title: 'Atelier' }));
      expect(diagramSvg(board)).toEqual(whiteboardSvg(board));
    }
    const { svg } = diagramSvg(sampleWhiteboard());
    expect(svg).toContain('<desc>Tableau blanc : 5 éléments, 2 flèches, 2 tracés à main levée.</desc>');
    expect(svg).toContain('<polyline ');
    expect(svg).not.toContain('Procédure');
    expect(svg).not.toContain('formes, ');
  });

  it('mis en plan par `outlineEntries` et `diagramOutline` : le plan du tableau blanc, sans numéro d’étape ni tiret', () => {
    const board = sampleWhiteboard();
    expect(outlineEntries(board)).toEqual(whiteboardOutlineEntries(board));
    expect(diagramOutline(board)).toBe(whiteboardOutline(board));
    expect(diagramOutline(board).split('\n').slice(0, 2)).toEqual(['Texte : Atelier du 12', 'Rectangle : Accueil']);
    expect(diagramOutline(board)).not.toMatch(/^1\. |^- /m);
    expect(diagramOutline(board)).not.toContain('tache-secrete-0001');
  });

  it('un fichier de plus de 4 Mio est refusé avant toute analyse, tableau blanc ou non', () => {
    const big = new Uint8Array(DIAGRAM_LIMITS.maxBytes + 1).fill(0x20);
    expect(refusalOf(() => parseDiagramBytes(big)).message).toBe('Schéma refusé : le fichier dépasse 4 Mio.');
  });

  it('l’aiguillage ne tient qu’à la valeur exacte `whiteboard` : toute autre sorte suit la règle des schémas', () => {
    for (const kind of ['Whiteboard', 'whiteboard ', ['whiteboard'], { toString: () => 'whiteboard' }, 'bpmn', undefined, null, 2]) {
      const refusal = refusalOf(() => checkDiagram({ ...sampleWhiteboard(), schemaVersion: 4, kind }));
      // Une sorte inconnue se juge comme un schéma : « plus récent » au-delà de 3 (D-1175).
      expect(refusal.message).toMatch(/écrit par une version plus récente de l’application \(format 4 ; ce poste lit le format 3\)/);
      expect(refusal.details).toEqual({ newerFormat: 4 });
    }
    const unknown = refusalOf(() => checkDiagram({ ...sampleMindmap(), kind: 'bpmn' }));
    expect(unknown.message).toBe('Schéma refusé : Sorte de schéma inconnue (carte d’idées, procédure, organigramme ou tableau blanc attendu).');
    // Un contenu de carte présenté comme tableau blanc est jugé par la règle du tableau blanc, jamais admis au mieux.
    expect(refusalOf(() => checkDiagram({ ...sampleMindmap(), kind: 'whiteboard' })).message).toMatch(/un tableau blanc s’écrit en version 2/);
    expect(refusalOf(() => checkDiagram({ ...sampleMindmap(), kind: 'whiteboard', schemaVersion: 2 })).message).toMatch(/Élément : /);
  });
});

describe('TB-3, TB-D4 — « plus récent » se juge par sorte', () => {
  it('tableau blanc en version 1 : refusé « un tableau blanc s’écrit en version 2 », sans marque de format plus récent', () => {
    const refusal = refusalOf(() => checkDiagram({ ...sampleWhiteboard(), schemaVersion: 1 }));
    expect(refusal.message).toBe('Schéma refusé : Version de format inconnue : un tableau blanc s’écrit en version 2.');
    expect(newerDiagramFormat(refusal.details)).toBeNull();
    expect(refusalOf(() => checkDiagram({ ...sampleWhiteboard(), schemaVersion: 0 })).message).toMatch(/un tableau blanc s’écrit en version 2/);
    expect(refusalOf(() => checkDiagram({ ...sampleWhiteboard(), schemaVersion: '2' })).message).toMatch(/un tableau blanc s’écrit en version 2/);
  });

  it('tableau blanc en version 6 : refusé « plus récent », avec `newerFormat: 6` et le format lu (5 depuis D-1086)', () => {
    const refusal = refusalOf(() => checkDiagram({ ...sampleWhiteboard(), schemaVersion: 6, champFutur: true }));
    expect(refusal.code).toBe('VALIDATION');
    expect(refusal.message).toBe('Schéma refusé : écrit par une version plus récente de l’application (format 6 ; ce poste lit le format 5). Mettez l’application à jour pour le modifier.');
    expect(refusal.details).toEqual({ newerFormat: 6 });
    expect(newerDiagramFormat(refusal.details)).toBe(6);
    expect(newerDiagramFormat(refusalOf(() => parseDiagramBytes(new TextEncoder().encode(JSON.stringify({ ...sampleWhiteboard(), schemaVersion: 6 })))).details)).toBe(6);
  });

  it('carte ou procédure en version 4 : « plus récente », avec `newerFormat: 4`', () => {
    for (const model of [sampleMindmap(), sampleProcedure()]) {
      const refusal = refusalOf(() => checkDiagram({ ...model, schemaVersion: 4 }));
      expect(refusal.message).toBe('Schéma refusé : écrit par une version plus récente de l’application (format 4 ; ce poste lit le format 3). Mettez l’application à jour pour le modifier.');
      expect(refusal.details).toEqual({ newerFormat: 4 });
    }
  });

  it('un poste d’avant (lecteur v1 figé) refuse un tableau blanc comme « plus récent », avec `newerFormat: 2`', () => {
    const { bytes } = encodeDiagram(sampleWhiteboard());
    for (const run of [() => v1.checkDiagram(sampleWhiteboard()), () => v1.parseDiagramBytes(bytes), () => v1.encodeDiagram(sampleWhiteboard())]) {
      const refusal = refusalOf(run);
      expect(refusal.code).toBe('VALIDATION');
      expect(refusal.message).toMatch(/écrit par une version plus récente de l’application \(format 2 ; ce poste lit le format 1\)/);
      expect(v1.newerDiagramFormat(refusal.details)).toBe(2);
    }
    // Son contrat (forme stricte v1), appliqué au contenu d'un appel : refus nommé, sans la marque.
    expect(issuesOf(v1.diagramModelSchema, sampleWhiteboard())![0]!.message).toMatch(/^Version de format inconnue/);
  });
});

describe('TB-3 — messages du contrat : ceux de la sorte, par l’aiguillage', () => {
  const mind = sampleMindmap();
  const proc = sampleProcedure();
  /** Défauts d'une carte ou d'une procédure : le schéma branché rend exactement ce que rendait le schéma d'avant. */
  const NARROW: [string, unknown][] = [
    ['pas un objet', 'du texte'],
    ['nul', null],
    ['tableau', []],
    ['clé inconnue à la racine', { ...mind, elements: [] }],
    ['clé inconnue dans un nœud', { ...mind, nodes: [{ id: 'n1', label: 'A', x: 0, y: 0, href: 'x' }], edges: [] }],
    ['identifiant hostile', { ...mind, nodes: [{ id: '<script>', label: 'A', x: 0, y: 0 }], edges: [] }],
    ['position non finie', { ...mind, nodes: [{ id: 'n1', label: 'A', x: Number.NaN, y: 0 }], edges: [] }],
    ['position en chaîne', { ...mind, nodes: [{ id: 'n1', label: 'A', x: '0', y: 0 }], edges: [] }],
    ['taille hors borne', { ...mind, nodes: [{ id: 'n1', label: 'A', x: 0, y: 0, w: 5 }], edges: [] }],
    ['couleur hors liste', { ...mind, nodes: [{ id: 'n1', label: 'A', x: 0, y: 0, color: 'url(x)' }], edges: [] }],
    ['libellé à contrôle', { ...mind, nodes: [{ id: 'n1', label: 'A\u0007', x: 0, y: 0 }], edges: [] }],
    ['libellé qui n’est pas un texte', { ...mind, nodes: [{ id: 'n1', label: 4, x: 0, y: 0 }], edges: [] }],
    ['libellé de lien à saut de ligne', { ...mind, nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }, { id: 'b', label: 'B', x: 0, y: 0 }], edges: [{ from: 'a', to: 'b', label: 'x\ny' }] }],
    ['identifiant de tâche hostile', { ...mind, nodes: [{ id: 'n1', label: 'A', x: 0, y: 0, itemId: 'a b' }], edges: [] }],
    ['2 001 nœuds', { ...mind, nodes: Array.from({ length: 2001 }, () => 0), edges: [] }],
    ['nœud en double', { ...mind, nodes: [{ id: 'n1', label: 'A', x: 0, y: 0 }, { id: 'n1', label: 'B', x: 0, y: 0 }], edges: [] }],
    ['cycle de parents', { ...mind, nodes: [{ id: 'a', label: 'A', x: 0, y: 0, parent: 'b' }, { id: 'b', label: 'B', x: 0, y: 0, parent: 'a' }], edges: [] }],
    ['procédure : couloir absent', { ...proc, lanes: [] }],
    ['procédure : couloir à clé inconnue', { ...proc, lanes: [{ id: 'l1', label: 'A', color: 'red' }] }],
    ['plusieurs défauts à la fois', { ...mind, extra: 1, nodes: [{ id: 'a b', label: 'A\n', x: 1e9, y: 0, w: 1 }], edges: 'non' }],
  ];

  it.each(NARROW)('carte ou procédure, %s : mêmes messages, mêmes chemins, mêmes codes que le schéma d’avant', (_name, value) => {
    const before = issuesOf(v1.diagramModelSchema, value);
    expect(before).not.toBeNull();
    expect(issuesOf(diagramModelSchema, value)).toEqual(before);
  });

  it('version 0, et version 2 sans rien de ce qu’elle apporte (D-722) : refus nommés', () => {
    expect(issuesOf(diagramModelSchema, { ...mind, schemaVersion: 0 })).toEqual([{ path: 'schemaVersion', message: 'Version de format inconnue : ce schéma a été écrit par une autre version de l’application (version 1 à 3 attendue).', code: 'invalid_value' }]);
    expect(issuesOf(diagramModelSchema, { ...mind, schemaVersion: 2 })).toEqual([{ path: '', message: 'Version de format inattendue : ce schéma s’écrit en version 1.', code: 'custom' }]);
  });

  it('libellé de 301 caractères : même message et même chemin ; seul le code interne du défaut change (règle commune, R9)', () => {
    const value = { ...mind, nodes: [{ id: 'n1', label: 'x'.repeat(301), x: 0, y: 0 }], edges: [] };
    // Avant : borne `max` de zod (code `too_big`) ; depuis TB-3 : `labelProblem` (code `custom`). Le répartiteur ne rend que le chemin et le message.
    expect(issuesOf(v1.diagramModelSchema, value)).toEqual([{ path: 'nodes.0.label', message: 'Nœud : libellé de plus de 300 caractères.', code: 'too_big' }]);
    expect(issuesOf(diagramModelSchema, value)).toEqual([{ path: 'nodes.0.label', message: 'Nœud : libellé de plus de 300 caractères.', code: 'custom' }]);
    // Un libellé à la fois trop long et porteur d'un contrôle : un seul défaut, le premier (avant : les deux).
    const both = { ...mind, nodes: [{ id: 'n1', label: `${'x'.repeat(301)}\n`, x: 0, y: 0 }], edges: [] };
    expect(issuesOf(v1.diagramModelSchema, both)!.map((i) => i.message)).toEqual(['Nœud : libellé de plus de 300 caractères.', 'Nœud : le libellé ne peut contenir ni saut de ligne ni caractère de contrôle.']);
    expect(issuesOf(diagramModelSchema, both)!.map((i) => i.message)).toEqual(['Nœud : libellé de plus de 300 caractères.']);
  });

  it('sorte inconnue : le message garde « Sorte de schéma inconnue » et cite toutes les sortes', () => {
    expect(issuesOf(diagramModelSchema, { ...mind, kind: 'bpmn' })).toEqual([{ path: 'kind', message: 'Sorte de schéma inconnue (carte d’idées, procédure, organigramme ou tableau blanc attendu).', code: 'invalid_value' }]);
    expect(issuesOf(v1.diagramModelSchema, { ...mind, kind: 'bpmn' })![0]).toMatchObject({ path: 'kind', code: 'invalid_value' });
  });

  const board = sampleWhiteboard();
  const WIDE: [string, unknown][] = [
    ['version 1', { ...board, schemaVersion: 1 }],
    ['version 3', { ...board, schemaVersion: 3 }],
    ['clé inconnue à la racine', { ...board, images: [] }],
    ['forme inconnue', { ...board, nodes: [{ id: 'a', label: 'A', shape: 'topic', x: 0, y: 0 }], edges: [] }],
    ['note de 31 lignes', { ...board, nodes: [{ id: 'a', label: Array.from({ length: 31 }, () => 'x').join('\n'), shape: 'note', x: 0, y: 0 }], edges: [] }],
    ['tracé de 5 001 points', { ...board, strokes: [{ id: 't1', color: 'red', width: 'thin', points: Array.from({ length: 10_002 }, () => 0) }] }],
    ['point non fini', { ...board, strokes: [{ id: 't1', color: 'red', width: 'thin', points: [0, 0, Number.POSITIVE_INFINITY, 0] }] }],
    ['flèche vers un élément absent', { ...board, edges: [{ from: 'e1', to: 'absent' }] }],
    ['tâche désignée par une forme', { ...board, nodes: [{ id: 'a', label: 'A', shape: 'rect', x: 0, y: 0, itemId: 'tache-1' }], edges: [] }],
    ['plusieurs défauts à la fois', { ...board, extra: 1, nodes: [{ id: 'a b', label: 'A\u0007', shape: 'rect', x: 1e9, y: 0 }], edges: 'non' }],
  ];

  it.each(WIDE)('tableau blanc, %s : mêmes messages, mêmes chemins, mêmes codes que le schéma du tableau blanc', (_name, value) => {
    const own = issuesOf(whiteboardModelSchema, value);
    expect(own).not.toBeNull();
    expect(issuesOf(diagramModelSchema, value)).toEqual(own);
  });

  it('dans un objet du contrat, le chemin d’un défaut est préfixé par le champ qui porte le schéma', async () => {
    const { z } = await import('zod');
    const params = z.strictObject({ content: diagramModelSchema });
    const parsed = params.safeParse({ content: { ...board, nodes: [{ id: 'a', label: 'A\u0007', shape: 'rect', x: 0, y: 0 }], edges: [] } });
    expect(parsed.success).toBe(false);
    expect(parsed.error!.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['content.nodes.0.label', 'Élément : le libellé ne peut contenir ni saut de ligne ni caractère de contrôle.']]);
    const narrow = params.safeParse({ content: { ...mind, nodes: [{ id: 'n1', label: 'A', x: 0, y: 0, href: 'x' }], edges: [] } });
    expect(narrow.error!.issues.map((i) => [i.path.join('.'), i.message])).toEqual([['content.nodes.0', 'Nœud : champ inconnu « href ».']]);
  });
});

describe('TB-3, TB-D11 — PNG : une réduction existe pour le plus grand dessin possible', () => {
  it('pire cas de côté (éléments aux deux coins, ±100 000, taille 2 000) : `pngScaleFor` n’est jamais `null`', () => {
    const corner = DIAGRAM_LIMITS.coord;
    const side = DIAGRAM_LIMITS.maxSize;
    const drawing = diagramSvg(checkDiagram({ schemaVersion: 2, kind: 'whiteboard', nodes: [{ id: 'a', label: 'A', shape: 'rect', x: -corner, y: -corner, w: side, h: side }, { id: 'b', label: 'B', shape: 'note', x: corner, y: corner, w: side, h: side }], edges: [{ from: 'a', to: 'b', label: 'x'.repeat(56) }], strokes: [{ id: 't', color: 'red', width: 'thick', points: [-corner, corner, corner, -corner] }] }));
    // Le cadre ne peut pas être plus grand : positions dans ±100 000, taille de 2 000 au plus, marge de 24 de chaque côté.
    expect([drawing.width, drawing.height]).toEqual([2 * corner + side + 48, 2 * corner + side + 48]);
    const scale = pngScaleFor(drawing);
    expect(scale).not.toBeNull();
    expect(scale).toBe(1 / 25);
    const image = pngSize(drawing, scale!);
    expect(Math.max(image.width, image.height)).toBeLessThanOrEqual(DIAGRAM_PNG_LIMITS.maxSide);
    expect(image.width * image.height).toBeLessThanOrEqual(PNG_MAX_PIXELS);
    // Le service admet cette image réduite pour ce dessin.
    expect(pngMatchesDrawing(image, drawing)).toBe(true);
  });

  it('tout cadre jusqu’au plus grand possible a une réduction (balayage sans hasard)', () => {
    const max = 2 * DIAGRAM_LIMITS.coord + DIAGRAM_LIMITS.maxSize + 48;
    for (let w = 1; w <= max; w = Math.ceil(w * 1.37)) for (const h of [1, 72, w, max]) expect(pngScaleFor({ width: w, height: h }), `${w} × ${h}`).not.toBeNull();
    expect(pngScaleFor({ width: max, height: max })).not.toBeNull();
  });
});

describe('TB-3 — l’index du noyau', () => {
  it('branché par l’index : le modèle, la simplification, l’écrivain et le plan du tableau blanc y sont', () => {
    for (const name of ['checkWhiteboard', 'encodeWhiteboard', 'parseWhiteboardBytes', 'emptyWhiteboard', 'whiteboardModelSchema', 'WHITEBOARD_LIMITS', 'simplifyPoints', 'whiteboardSvg', 'whiteboardBounds', 'whiteboardOutline', 'whiteboardOutlineEntries']) expect(Object.keys(diagrams)).toContain(name);
  });
});
