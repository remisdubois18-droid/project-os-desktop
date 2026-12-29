/**
 * TABLEAU-BLANC TB-1 — modèle pur du tableau blanc (branché par l'index depuis TB-3) : forme stricte, bornes (tracés et points comptés avant
 * l'analyse des éléments), structure, lecture bornée des octets. Un fichier de tableau blanc est une entrée non fiable ;
 * un refus est en français et rien n'est corrigé en silence.
 */
import { describe, expect, it } from 'vitest';
import * as diagrams from '../../src/core/diagrams';
import { DIAGRAM_COLORS, DIAGRAM_LIMITS, DIAGRAM_SHAPES, newerDiagramFormat } from '../../src/core/diagrams';
import { PosError } from '../../src/core/contracts/errors';
import {
  checkWhiteboard,
  emptyWhiteboard,
  encodeWhiteboard,
  parseWhiteboardBytes,
  WHITEBOARD_LIMITS,
  WHITEBOARD_SCHEMA_VERSION,
  WHITEBOARD_SHAPES,
  WHITEBOARD_STROKE_WIDTHS,
  whiteboardModelSchema,
} from '../../src/core/diagrams/whiteboard-model';
import { sampleWhiteboard, strokePoints } from '../fixtures/tableau-blanc/models';

const bytes = (value: unknown) => new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value));
const node = (extra: Record<string, unknown> = {}) => ({ id: 'e1', label: 'A', shape: 'rect', x: 0, y: 0, ...extra });
const stroke = (extra: Record<string, unknown> = {}) => ({ id: 't1', color: 'blue', width: 'thin', points: [0, 0, 10, 10], ...extra });
const board = (nodes: unknown[] = [], edges: unknown[] = [], strokes: unknown[] = [], extra: Record<string, unknown> = {}) => ({ schemaVersion: 2, kind: 'whiteboard', nodes, edges, strokes, ...extra });
const refused = (value: unknown, message: RegExp) => {
  expect(() => checkWhiteboard(value)).toThrowError(message);
  expect(() => checkWhiteboard(value)).toThrowError(/^Schéma refusé : /);
  expect(whiteboardModelSchema.safeParse(value).success).toBe(false);
};

describe('TB-1 — modèles valides', () => {
  it('tableau blanc d’exemple et tableau vide : acceptés, rendus à l’identique, aller-retour par les octets', () => {
    for (const model of [sampleWhiteboard(), emptyWhiteboard()]) {
      expect(checkWhiteboard(model)).toEqual(model);
      expect(checkWhiteboard(model)).not.toBe(model);
      expect(parseWhiteboardBytes(encodeWhiteboard(model).bytes)).toEqual(model);
    }
    expect(emptyWhiteboard()).toEqual({ schemaVersion: 2, kind: 'whiteboard', nodes: [], edges: [], strokes: [] });
  });

  it('les octets écrits suivent l’ordre du format, quel que soit l’ordre reçu', () => {
    const shuffled = { strokes: [{ points: [1, 2, 3.5, 4], arrow: true, width: 'thick', color: 'red', id: 't1' }], edges: [], nodes: [{ y: 2, x: 1, shape: 'note', label: 'A\nB', id: 'e1' }], kind: 'whiteboard', schemaVersion: 2 };
    expect(new TextDecoder().decode(encodeWhiteboard(shuffled).bytes)).toBe(
      '{"schemaVersion":2,"kind":"whiteboard","nodes":[{"id":"e1","label":"A\\nB","shape":"note","x":1,"y":2}],"edges":[],"strokes":[{"id":"t1","color":"red","width":"thick","points":[1,2,3.5,4],"arrow":true}]}',
    );
  });

  it('listes fermées : formes propres au tableau blanc, épaisseurs, couleurs du modèle des schémas', () => {
    expect([...WHITEBOARD_SHAPES]).toEqual(['rect', 'ellipse', 'diamond', 'note', 'text']);
    expect([...WHITEBOARD_STROKE_WIDTHS]).toEqual(['thin', 'medium', 'thick']);
    expect(WHITEBOARD_SCHEMA_VERSION).toBe(2);
    expect(WHITEBOARD_LIMITS).toMatchObject({ strokes: 2000, pointsPerStroke: 5000, totalPoints: 100_000, noteChars: 2000, noteLines: 30 });
    for (const shape of WHITEBOARD_SHAPES) expect(checkWhiteboard(board([node({ shape })])).nodes[0]!.shape).toBe(shape);
    for (const width of WHITEBOARD_STROKE_WIDTHS) expect(checkWhiteboard(board([], [], [stroke({ width })])).strokes[0]!.width).toBe(width);
    for (const color of DIAGRAM_COLORS) {
      expect(checkWhiteboard(board([node({ color })])).nodes[0]!.color).toBe(color);
      expect(checkWhiteboard(board([], [], [stroke({ color })])).strokes[0]!.color).toBe(color);
    }
  });

  it('branché par l’index (TB-3) ; formes et sortes des schémas : celles d’avant d’abord, puis D-722 et D-724', () => {
    expect([...DIAGRAM_SHAPES]).toEqual(['topic', 'start', 'step', 'decision', 'end', 'document', 'data', 'database', 'subprocess', 'manual', 'delay', 'reference', 'note', 'person']);
    expect([...diagrams.DIAGRAM_KINDS]).toEqual(['mindmap', 'procedure', 'orgchart']);
    expect(diagrams.DIAGRAM_SCHEMA_VERSION).toBe(1);
    expect(diagrams.checkWhiteboard).toBe(checkWhiteboard);
    expect(diagrams.whiteboardModelSchema).toBe(whiteboardModelSchema);
    expect(diagrams.WHITEBOARD_LIMITS).toBe(WHITEBOARD_LIMITS);
    // La porte commune reconnaît le tableau blanc et rend le même modèle que la sienne.
    expect(diagrams.checkDiagram(sampleWhiteboard())).toEqual(checkWhiteboard(sampleWhiteboard()));
  });

  it('aux bornes exactes : 2 000 éléments, 2 000 tracés, position ±100 000, libellé de 300 caractères', () => {
    const nodes = Array.from({ length: DIAGRAM_LIMITS.nodes }, (_, k) => node({ id: `e${k}`, label: 'x'.repeat(k === 0 ? 300 : 1), x: k === 0 ? -100_000 : 100_000 }));
    const strokes = Array.from({ length: WHITEBOARD_LIMITS.strokes }, (_, k) => stroke({ id: `t${k}`, points: [-100_000, 100_000, 0, 0.1] }));
    const model = checkWhiteboard(board(nodes, [], strokes));
    expect([model.nodes.length, model.strokes.length]).toEqual([2000, 2000]);
  });

  it('tracé de 5 000 points accepté, 5 001 refusé', () => {
    expect(checkWhiteboard(board([], [], [stroke({ points: strokePoints(5000) })])).strokes[0]!.points).toHaveLength(10_000);
    refused(board([], [], [stroke({ points: strokePoints(5001) })]), /^Schéma refusé : Tracé « t1 » : plus de 5000 points\.$/);
  });

  it('100 000 points en tout acceptés, 100 001 refusés', () => {
    const full = Array.from({ length: 19 }, (_, k) => stroke({ id: `t${k}`, points: strokePoints(5000, k) }));
    const ok = [...full, stroke({ id: 'a', points: strokePoints(4998) }), stroke({ id: 'b', points: strokePoints(2) })];
    expect(checkWhiteboard(board([], [], ok)).strokes.reduce((n, s) => n + s.points.length / 2, 0)).toBe(100_000);
    const over = [...full, stroke({ id: 'a', points: strokePoints(4999) }), stroke({ id: 'b', points: strokePoints(2) })];
    refused(board([], [], over), /^Schéma refusé : Tableau blanc : plus de 100000 points en tout\.$/);
  });

  it('100 000 points : le fichier écrit reste sous 4 Mio', () => {
    const strokes = Array.from({ length: 20 }, (_, k) => stroke({ id: `t${k}`, points: Array.from({ length: 10_000 }, (_, i) => (i % 2 === 0 ? -99_999.9 : 99_999.9)) }));
    const { bytes: out } = encodeWhiteboard(board([], [], strokes));
    expect(out.byteLength).toBeLessThan(DIAGRAM_LIMITS.maxBytes / 2);
  });
});

describe('TB-1 — bornes contrôlées avant l’analyse des éléments', () => {
  it('total au-delà de la borne : refusé sans lire un seul point', () => {
    let read = 0;
    const spied = (n: number) =>
      new Proxy(strokePoints(n), {
        get(target, key, receiver) {
          if (typeof key === 'string' && /^\d+$/.test(key)) read++;
          return Reflect.get(target, key, receiver) as unknown;
        },
      });
    const over = Array.from({ length: 21 }, (_, k) => stroke({ id: `t${k}`, points: spied(5000) }));
    expect(() => checkWhiteboard(board([], [], over))).toThrowError(/plus de 100000 points en tout/);
    expect(read).toBe(0);
    expect(() => checkWhiteboard(board([], [], [stroke({ points: spied(5001) })]))).toThrowError(/plus de 5000 points/);
    expect(read).toBe(0);
    // Sous les bornes, les points sont bien lus (l'essai ci-dessus ne passe pas par hasard).
    expect(checkWhiteboard(board([], [], [stroke({ points: spied(3) })])).strokes[0]!.points).toHaveLength(6);
    expect(read).toBeGreaterThan(0);
  });

  it('2 001 tracés, 2 001 éléments, 10 001 flèches : refusés au compte, avant l’analyse de chacun', () => {
    // Des éléments tous invalides : si chacun était analysé, le refus nommerait un élément ; il nomme le nombre.
    expect(() => checkWhiteboard(board([], [], Array.from({ length: 2001 }, () => 'pas un tracé')))).toThrowError(/^Schéma refusé : Tableau blanc : plus de 2000 tracés\.$/);
    expect(() => checkWhiteboard(board(Array.from({ length: 2001 }, () => 'pas un élément')))).toThrowError(/^Schéma refusé : Tableau blanc : plus de 2000 éléments\.$/);
    expect(() => checkWhiteboard(board([node()], Array.from({ length: 10_001 }, () => ({ nimporte: 'quoi' }))))).toThrowError(/^Schéma refusé : Tableau blanc : plus de 10000 flèches\.$/);
  });

  it('liste géante : aucun élément n’est lu avant le refus', () => {
    let read = 0;
    const spy = () => Object.defineProperty({}, 'points', { enumerable: true, get: () => (read++, [0, 0, 1, 1]) });
    expect(() => checkWhiteboard(board([], [], Array.from({ length: 2001 }, spy)))).toThrowError(/plus de 2000 tracés/);
    expect(read).toBe(0);
  });
});

describe('TB-1 — refus de forme', () => {
  it.each([
    ['pas un objet', 'du texte', /forme inattendue/],
    ['un tableau', [], /forme inattendue/],
    ['nul', null, /forme inattendue/],
    ['version 1 (un tableau blanc s’écrit en version 2)', board([], [], [], { schemaVersion: 1 }), /Version de format inconnue/],
    ['version en texte', board([], [], [], { schemaVersion: '2' }), /Version de format inconnue/],
    ['version absente', { kind: 'whiteboard', nodes: [], edges: [], strokes: [] }, /Version de format inconnue/],
    ['carte d’idées en version 2', board([], [], [], { kind: 'mindmap' }), /Sorte de schéma inconnue/],
    ['sorte inconnue', board([], [], [], { kind: 'bpmn' }), /Sorte de schéma inconnue/],
    ['liste de tracés absente', { schemaVersion: 2, kind: 'whiteboard', nodes: [], edges: [] }, /liste de tracés attendue/],
    ['clé inconnue à la racine', board([], [], [], { elements: [] }), /Tableau blanc : champ inconnu « elements »/],
    ['couloirs (réservés à la procédure)', board([], [], [], { lanes: [] }), /Tableau blanc : champ inconnu « lanes »/],
    ['liste d’images vide (TB-7 : un tableau blanc sans image ne porte pas le champ)', board([], [], [], { images: [] }), /Tableau blanc : liste d’images vide/],
    ['clé `__proto__` dans un élément', JSON.parse('{"schemaVersion":2,"kind":"whiteboard","edges":[],"strokes":[],"nodes":[{"id":"e1","label":"A","shape":"rect","x":0,"y":0,"__proto__":{"itemId":"x"}}]}'), /champ inconnu/],
    ['clé `__proto__` dans un tracé', JSON.parse('{"schemaVersion":2,"kind":"whiteboard","edges":[],"nodes":[],"strokes":[{"id":"t1","color":"red","width":"thin","points":[0,0,1,1],"__proto__":{"arrow":true}}]}'), /champ inconnu/],
    ['clé `__proto__` à la racine', JSON.parse('{"schemaVersion":2,"kind":"whiteboard","edges":[],"nodes":[],"strokes":[],"__proto__":{"nodes":[]}}'), /champ inconnu/],
    ['clé inconnue dans un élément', board([node({ parent: 'e0' })]), /Élément : champ inconnu « parent »/],
    ['clé inconnue dans une flèche', board([node({ id: 'a' }), node({ id: 'b' })], [{ from: 'a', to: 'b', href: 'https://exemple.invalid' }]), /Flèche : champ inconnu « href »/],
    ['clé inconnue dans un tracé', board([], [], [stroke({ style: 'stroke:url(x)' })]), /Tracé : champ inconnu « style »/],
    ['HTML rangé dans un champ inconnu', board([node({ dangerouslySetInnerHTML: '<img src=x>' })]), /champ inconnu « dangerouslySetInnerHTML »/],
    ['forme absente', board([{ id: 'e1', label: 'A', x: 0, y: 0 }]), /forme inconnue/],
    ['forme des schémas (étape)', board([node({ shape: 'step' })]), /forme inconnue/],
    ['forme inconnue', board([node({ shape: 'hexagon' })]), /forme inconnue/],
    ['identifiant avec espace', board([node({ id: 'a b' })]), /identifiant invalide/],
    ['identifiant avec chemin', board([node({ id: '../x' })]), /identifiant invalide/],
    ['identifiant de tracé de 41 signes', board([], [], [stroke({ id: 'a'.repeat(41) })]), /identifiant invalide/],
    ['libellé de 301 caractères', board([node({ label: 'x'.repeat(301) })]), /plus de 300 caractères/],
    ['libellé avec caractère nul', board([node({ label: 'a\u0000b' })]), /caractère de contrôle/],
    ['libellé qui n’est pas un texte', board([node({ label: { html: '<b>' } })]), /texte attendu/],
    ['x infini', board([node({ x: Number.POSITIVE_INFINITY })]), /position hors des bornes|nombre attendu/],
    ['x NaN', board([node({ x: Number.NaN })]), /position hors des bornes|nombre attendu/],
    ['x en texte', board([node({ x: '12' })]), /nombre attendu/],
    ['x au-delà de 100 000', board([node({ x: 100_001 })]), /position hors des bornes/],
    ['y en deçà de -100 000', board([node({ y: -100_001 })]), /position hors des bornes/],
    ['largeur nulle', board([node({ w: 0 })]), /taille hors des bornes/],
    ['hauteur géante', board([node({ h: 2001 })]), /taille hors des bornes/],
    ['couleur libre', board([node({ color: '#ff0000' })]), /couleur inconnue/],
    ['couleur de tracé qui porte du style', board([], [], [stroke({ color: 'red;background:url(https://exemple.invalid/x)' })]), /Tracé : couleur inconnue/],
    ['couleur de tracé absente', board([], [], [{ id: 't1', width: 'thin', points: [0, 0, 1, 1] }]), /Tracé : couleur inconnue/],
    ['épaisseur hors liste', board([], [], [stroke({ width: 'huge' })]), /Tracé : épaisseur inconnue/],
    ['épaisseur en nombre', board([], [], [stroke({ width: 3 })]), /Tracé : épaisseur inconnue/],
    ['épaisseur absente', board([], [], [{ id: 't1', color: 'red', points: [0, 0, 1, 1] }]), /Tracé : épaisseur inconnue/],
    ['pointe qui n’est pas un booléen', board([], [], [stroke({ arrow: 'yes' })]), /Tracé : pointe/],
    ['identifiant de tâche avec espace', board([node({ shape: 'note', itemId: 'a b' })]), /identifiant de tâche invalide/],
    ['identifiant de tâche trop long', board([node({ shape: 'note', itemId: 'a'.repeat(65) })]), /identifiant de tâche invalide/],
  ])('%s', (_name, value, message) => refused(value, message));

  it.each([
    ['NaN', [0, 0, Number.NaN, 1], /Tracé « t1 » : point 2 : nombre fini attendu/],
    ['Infinity', [0, 0, 1, Number.POSITIVE_INFINITY], /Tracé « t1 » : point 2 : nombre fini attendu/],
    ['nombre en chaîne', [0, 0, '12', 1], /Tracé « t1 » : point 2 : nombre fini attendu/],
    ['nul', [0, null, 1, 1], /Tracé « t1 » : point 1 : nombre fini attendu/],
    ['point dans un objet', [{ x: 0, y: 0 }, { x: 1, y: 1 }], /Tracé « t1 » : point 1 : nombre fini attendu/],
    ['point impair', [0, 0, 1, 1, 2], /Tracé « t1 » : nombre impair de coordonnées/],
    ['un seul point', [0, 0], /Tracé « t1 » : deux points au moins/],
    ['aucun point', [], /Tracé « t1 » : deux points au moins/],
    ['au-delà de 100 000', [0, 0, 100_000.1, 1], /Tracé « t1 » : point 2 : position hors des bornes/],
    ['en deçà de -100 000', [0, -100_001, 1, 1], /Tracé « t1 » : point 1 : position hors des bornes/],
    ['non arrondi au dixième', [0, 0, 1.23, 1], /Tracé « t1 » : point 2 : position non arrondie au dixième/],
    ['pas une liste', '0,0 1,1', /liste de points attendue/],
    ['liste absente', undefined, /liste de points attendue/],
  ])('points d’un tracé : %s', (_name, points, message) => refused(board([], [], [{ id: 't1', color: 'red', width: 'thin', ...(points === undefined ? {} : { points }) }]), message));

  it('`<script>` dans un libellé : gardé en texte, tel quel (l’écrivain l’échappe)', () => {
    const label = '<script>alert(1)</script>';
    const model = checkWhiteboard(board([node({ label }), node({ id: 'e2', label, shape: 'text' }), node({ id: 'e3', label, shape: 'note' })], [{ from: 'e1', to: 'e2', label }]));
    expect(model.nodes.map((n) => n.label)).toEqual([label, label, label]);
    expect(model.edges[0]!.label).toBe(label);
  });
});

describe('TB-1 — refus de structure', () => {
  it.each([
    ['éléments en double', board([node(), node()]), /Élément « e1 » en double/],
    ['tracés en double', board([], [], [stroke(), stroke()]), /Tracé « t1 » en double/],
    ['un tracé et un élément de même identifiant', board([node({ id: 'x' })], [], [stroke({ id: 'x' })]), /Tracé « x » : identifiant déjà porté par un élément/],
    ['flèche vers un élément absent (arrivée)', board([node()], [{ from: 'e1', to: 'fantome' }]), /Flèche vers un élément absent « fantome »/],
    ['flèche vers un élément absent (départ)', board([node()], [{ from: 'fantome', to: 'e1' }]), /Flèche vers un élément absent « fantome »/],
    ['flèche vers un tracé', board([node()], [{ from: 'e1', to: 't1' }], [stroke()]), /Flèche vers un élément absent « t1 »/],
    ['flèche d’un élément vers lui-même', board([node()], [{ from: 'e1', to: 'e1' }]), /à lui-même/],
    ['flèche en double', board([node({ id: 'a' }), node({ id: 'b' })], [{ from: 'a', to: 'b' }, { from: 'a', to: 'b', label: 'bis' }]), /Flèche en double/],
    ['tâche reliée à une forme (seules les notes se relient)', board([node({ itemId: 'tache-1' })]), /Élément « e1 » : seule une note peut désigner une tâche/],
    ['tâche reliée à un texte', board([node({ shape: 'text', itemId: 'tache-1' })]), /seule une note peut désigner une tâche/],
  ])('%s', (_name, value, message) => refused(value, message));

  it('deux flèches de sens opposés entre deux éléments : acceptées', () => {
    expect(checkWhiteboard(board([node({ id: 'a' }), node({ id: 'b' })], [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }])).edges).toHaveLength(2);
  });

  it('note reliée à une tâche : seul l’identifiant est rangé', () => {
    expect(checkWhiteboard(board([node({ shape: 'note', itemId: 'tache:2026.11-A' })])).nodes[0]).toEqual({ id: 'e1', label: 'A', shape: 'note', x: 0, y: 0, itemId: 'tache:2026.11-A' });
  });
});

describe('TB-1 — format plus récent', () => {
  it('version 6 (3 : image, TB-7 ; 4 : sections, D-592 ; 5 : plusieurs lignes, D-1086) : refus qui le dit et le marque (`newerFormat`), avant la forme stricte', () => {
    try {
      checkWhiteboard({ schemaVersion: 6, kind: 'whiteboard', champFutur: true });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(PosError);
      expect((error as PosError).code).toBe('VALIDATION');
      expect((error as PosError).message).toMatch(/écrit par une version plus récente de l’application \(format 6 ; ce poste lit le format 5\)/);
      expect((error as PosError).details).toEqual({ newerFormat: 6 });
      expect(newerDiagramFormat((error as PosError).details)).toBe(6);
    }
  });

  it('version 2,5 (non entière) : refus ordinaire de version, sans l’avis « format plus récent » (relance 1, m3)', () => {
    try {
      checkWhiteboard({ schemaVersion: 2.5, kind: 'whiteboard', nodes: [], edges: [], strokes: [] });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(PosError);
      expect((error as PosError).code).toBe('VALIDATION');
      expect((error as PosError).message).toBe('Schéma refusé : Version de format inconnue : un tableau blanc s’écrit en version 2.');
      expect((error as PosError).message).not.toMatch(/plus récente/);
      expect(newerDiagramFormat((error as PosError).details)).toBeNull();
      expect((error as PosError).details).not.toHaveProperty('newerFormat');
    }
  });

  it('un refus ordinaire ne porte pas `newerFormat`', () => {
    try {
      checkWhiteboard(board([node(), node()]));
      expect.unreachable();
    } catch (error) {
      expect((error as PosError).code).toBe('VALIDATION');
      expect(newerDiagramFormat((error as PosError).details)).toBeNull();
      expect((error as PosError).details).toMatchObject({ issues: [{ message: 'Élément « e1 » en double.' }] });
    }
  });
});

describe('TB-1 — lecture des octets', () => {
  it('fichier de plus de 4 Mio : refusé avant tout décodage', () => {
    const big = new Uint8Array(DIAGRAM_LIMITS.maxBytes + 1).fill(0xff);
    expect(() => parseWhiteboardBytes(big)).toThrowError(/^Schéma refusé : le fichier dépasse 4 Mio\.$/);
    // À la borne exacte, la taille passe : c'est le contenu (octets non UTF-8) qui est refusé.
    expect(() => parseWhiteboardBytes(new Uint8Array(DIAGRAM_LIMITS.maxBytes).fill(0xff))).toThrowError(/n’est pas un schéma lisible/);
  });

  it.each([
    ['texte qui n’est pas du JSON', 'kind: whiteboard'],
    ['octets non UTF-8', new Uint8Array([0x7b, 0xff, 0xfe, 0x7d])],
    ['JSON tronqué', '{"schemaVersion":2,"kind":"whiteboard","nodes":['],
    ['2 000 000 de crochets', '['.repeat(2_000_000)],
    ['2 000 000 de crochets dans les points', `{"schemaVersion":2,"kind":"whiteboard","nodes":[],"edges":[],"strokes":[{"id":"t1","color":"red","width":"thin","points":${'['.repeat(2_000_000)}`],
  ])('%s : refus nommé, rien n’est lu', (_name, content) => {
    expect(() => parseWhiteboardBytes(typeof content === 'string' ? bytes(content) : content)).toThrowError(/^Schéma refusé : le fichier n’est pas un schéma lisible \(JSON attendu\)\.$/);
  });

  it('JSON bien formé dont un libellé porte l’octet 0xFF : refusé, jamais lu « au mieux » (décodage UTF-8 strict ; relance 1, m2)', () => {
    const text = JSON.stringify(board([node({ label: 'A\u0001B' })]));
    const content = bytes(text);
    const at = content.indexOf(0x5c); // la barre de `\u0001`, seule barre oblique inverse du texte
    expect(text.slice(at, at + 6)).toBe('\\u0001');
    // `"A\xffB"` en octets : les six octets de `\u0001` remplacés par le seul octet 0xFF.
    const hostile = new Uint8Array([...content.subarray(0, at), 0xff, ...content.subarray(at + 6)]);
    expect(Array.from(hostile.subarray(at - 2, at + 3))).toEqual([0x22, 0x41, 0xff, 0x42, 0x22]);
    expect(() => parseWhiteboardBytes(hostile)).toThrowError(/^Schéma refusé : le fichier n’est pas un schéma lisible \(JSON attendu\)\.$/);
    // Le même fichier, l'octet remplacé par une lettre : lu. Seul l'octet hors UTF-8 fait le refus.
    const sane = Uint8Array.from(hostile, (v) => (v === 0xff ? 0x43 : v));
    expect(parseWhiteboardBytes(sane).nodes[0]!.label).toBe('ACB');
  });

  it('points imbriqués (listes dans la liste) : refusés sans épuiser la pile', () => {
    let nested: unknown = 1;
    for (let k = 0; k < 500; k++) nested = [nested];
    refused(board([], [], [stroke({ points: [0, 0, nested, 1] })]), /point 2 : nombre fini attendu/);
  });

  it('clé en double dans le JSON : la dernière valeur est validée comme le reste', () => {
    expect(() => parseWhiteboardBytes(bytes('{"schemaVersion":2,"kind":"whiteboard","nodes":[],"edges":[],"strokes":[],"strokes":"x"}'))).toThrowError(/liste de tracés attendue/);
  });

  it('écriture : un tableau blanc valide mais de plus de 4 Mio une fois écrit est refusé', () => {
    // 600 notes de 2 000 signes sur quatre octets : chaque borne est tenue, le fichier ferait 4,8 Mo.
    const nodes = Array.from({ length: 600 }, (_, k) => node({ id: `e${k}`, shape: 'note', label: '😀'.repeat(2000) }));
    expect(checkWhiteboard(board(nodes)).nodes).toHaveLength(600);
    expect(() => encodeWhiteboard(board(nodes))).toThrowError(/^Schéma refusé : le fichier dépasse 4 Mio\.$/);
  });

  it('écriture : un modèle refusé n’est pas écrit', () => {
    expect(() => encodeWhiteboard(board([node(), node()]))).toThrowError(/en double/);
  });
});
