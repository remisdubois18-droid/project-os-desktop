/**
 * SCHEMAS T1 — modèle d'un schéma : bornes, forme stricte, structure. Un fichier de schéma est une entrée non fiable : la
 * taille est contrôlée avant toute analyse, puis tout est validé ; un refus est en français et rien n'est corrigé en silence.
 */
import { describe, expect, it } from 'vitest';
import { checkDiagram, DIAGRAM_COLORS, DIAGRAM_LIMITS, diagramModelSchema, emptyDiagram, encodeDiagram, isDiagramFileName, parseDiagramBytes } from '../../src/core/diagrams';
import { VSDX_LIMITS } from '../../src/core/formats/vsdx-writer';
import { deepMindmap, sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';

const bytes = (value: unknown) => new TextEncoder().encode(typeof value === 'string' ? value : JSON.stringify(value));
const node = (extra: Record<string, unknown> = {}) => ({ id: 'n1', label: 'A', x: 0, y: 0, ...extra });
const mind = (nodes: unknown[], edges: unknown[] = [], extra: Record<string, unknown> = {}) => ({ schemaVersion: 1, kind: 'mindmap', nodes, edges, ...extra });
const proc = (nodes: unknown[], edges: unknown[] = [], extra: Record<string, unknown> = {}) => ({ schemaVersion: 1, kind: 'procedure', nodes, edges, ...extra });

describe('SCHEMAS T1 — modèles valides', () => {
  it('carte et procédure d’exemple : acceptées, rendues à l’identique, aller-retour par les octets', () => {
    for (const model of [sampleMindmap(), sampleProcedure(), emptyDiagram('mindmap', 'Idée centrale'), emptyDiagram('procedure', 'Début')]) {
      expect(checkDiagram(model)).toEqual(model);
      const encoded = encodeDiagram(model);
      expect(parseDiagramBytes(encoded.bytes)).toEqual(model);
    }
  });

  it('les octets écrits suivent l’ordre du format, quel que soit l’ordre reçu', () => {
    const shuffled = { edges: [], nodes: [{ y: 2, x: 1, label: 'A', id: 'n1' }], kind: 'mindmap', schemaVersion: 1 };
    expect(new TextDecoder().decode(encodeDiagram(shuffled).bytes)).toBe('{"schemaVersion":1,"kind":"mindmap","nodes":[{"id":"n1","label":"A","x":1,"y":2}],"edges":[]}');
  });

  it('bornes alignées sur l’écrivain .vsdx', () => {
    expect([DIAGRAM_LIMITS.nodes, DIAGRAM_LIMITS.edges, DIAGRAM_LIMITS.labelChars]).toEqual([VSDX_LIMITS.nodes, VSDX_LIMITS.edges, VSDX_LIMITS.labelChars]);
  });

  it('aux bornes exactes : 2 000 nœuds, libellé de 300 caractères, position ±100 000', () => {
    const nodes = Array.from({ length: DIAGRAM_LIMITS.nodes }, (_, k) => ({ id: `n${k}`, label: 'x'.repeat(k === 0 ? 300 : 1), x: k === 0 ? -100_000 : 100_000, y: 0 }));
    expect(checkDiagram(mind(nodes)).nodes).toHaveLength(2000);
  });

  it('arbre profond (2 000 niveaux) : validé sans épuiser la pile', () => {
    expect(checkDiagram(deepMindmap(2000)).nodes).toHaveLength(2000);
  });

  it('une procédure peut boucler par ses liens (retour à une étape)', () => {
    expect(checkDiagram(proc([node({ id: 'a' }), node({ id: 'b' })], [{ from: 'a', to: 'b' }, { from: 'b', to: 'a', label: 'Non' }])).edges).toHaveLength(2);
  });

  it('nom de fichier d’un schéma', () => {
    expect(isDiagramFileName('v1-DOC-1 Carte.posschema')).toBe(true);
    expect(isDiagramFileName('Carte.POSSCHEMA')).toBe(true);
    expect(isDiagramFileName('carte.posschema.exe')).toBe(false);
    expect(isDiagramFileName('carte.json')).toBe(false);
  });
});

describe('SCHEMAS T1 — refus de forme', () => {
  it.each([
    ['pas un objet', 'du texte', /forme inattendue/],
    ['un tableau', [], /forme inattendue/],
    ['nul', null, /forme inattendue/],
    ['version 2 (format plus récent, relance 2)', { ...sampleMindmap(), schemaVersion: 2 }, /écrit par une version plus récente de l’application/],
    ['version 0', { ...sampleMindmap(), schemaVersion: 0 }, /Version de format inconnue/],
    ['version en texte', { ...sampleMindmap(), schemaVersion: '1' }, /Version de format inconnue/],
    ['sorte inconnue', { ...sampleMindmap(), kind: 'whiteboard' }, /Sorte de schéma inconnue/],
    ['clé inconnue à la racine', mind([node()], [], { elements: [] }), /Schéma : champ inconnu « elements »/],
    ['clé `__proto__` dans un nœud', JSON.parse('{"schemaVersion":1,"kind":"mindmap","edges":[],"nodes":[{"id":"n1","label":"A","x":0,"y":0,"__proto__":{"itemId":"x"}}]}'), /champ inconnu/],
    ['clé inconnue dans un lien', mind([node({ id: 'a' }), node({ id: 'b' })], [{ from: 'a', to: 'b', href: 'https://exemple.invalid' }]), /Lien : champ inconnu « href »/],
    ['clé inconnue dans un couloir', proc([node()], [], { lanes: [{ id: 'l1', label: 'A', color: 'red' }] }), /Couloir : champ inconnu « color »/],
    ['HTML rangé dans un champ inconnu', mind([node({ dangerouslySetInnerHTML: '<img src=x>' })]), /champ inconnu « dangerouslySetInnerHTML »/],
    ['identifiant avec espace', mind([node({ id: 'a b' })]), /identifiant invalide/],
    ['identifiant avec chemin', mind([node({ id: '../x' })]), /identifiant invalide/],
    ['identifiant de 41 signes', mind([node({ id: 'a'.repeat(41) })]), /identifiant invalide/],
    ['libellé de 301 caractères', mind([node({ label: 'x'.repeat(301) })]), /plus de 300 caractères/],
    ['libellé avec saut de ligne', mind([node({ label: 'a\nb' })]), /ni saut de ligne ni caractère de contrôle/],
    ['libellé avec caractère nul', mind([node({ label: 'a\u0000b' })]), /caractère de contrôle/],
    ['libellé qui n’est pas un texte', mind([node({ label: { html: '<b>' } })]), /texte attendu/],
    ['x infini', mind([node({ x: Number.POSITIVE_INFINITY })]), /position hors des bornes|nombre attendu/],
    ['x NaN', mind([node({ x: Number.NaN })]), /position hors des bornes|nombre attendu/],
    ['x en texte', mind([node({ x: '12' })]), /nombre attendu/],
    ['x au-delà de 100 000', mind([node({ x: 100_001 })]), /position hors des bornes/],
    ['y en deçà de -100 000', mind([node({ y: -100_001 })]), /position hors des bornes/],
    ['largeur nulle', mind([node({ w: 0 })]), /taille hors des bornes/],
    ['hauteur géante', mind([node({ h: 2001 })]), /taille hors des bornes/],
    ['couleur libre', mind([node({ color: '#ff0000' })]), /couleur inconnue/],
    ['couleur qui porte du style', mind([node({ color: 'red;background:url(https://exemple.invalid/x)' })]), /couleur inconnue/],
    ['forme inconnue', proc([node({ shape: 'hexagon' })]), /forme inconnue/],
    ['identifiant de tâche avec espace', mind([node({ itemId: 'a b' })]), /identifiant de tâche invalide/],
    ['identifiant de tâche trop long', mind([node({ itemId: 'a'.repeat(65) })]), /identifiant de tâche invalide/],
    ['2 001 nœuds', mind(Array.from({ length: 2001 }, (_, k) => node({ id: `n${k}` }))), /plus de 2000 nœuds/],
    ['51 couloirs', proc([node()], [], { lanes: Array.from({ length: 51 }, (_, k) => ({ id: `l${k}`, label: 'A' })) }), /plus de 50 couloirs/],
  ])('%s', (_name, value, message) => {
    expect(() => checkDiagram(value)).toThrowError(message);
    expect(() => checkDiagram(value)).toThrowError(/^Schéma refusé : /);
    expect(diagramModelSchema.safeParse(value).success).toBe(false);
  });

  it('10 001 liens : refusés au compte, avant l’analyse de chaque lien', () => {
    // Des liens tous invalides : si chacun était analysé, le refus nommerait un lien ; il nomme le nombre.
    const edges = Array.from({ length: 10_001 }, () => ({ nimporte: 'quoi' }));
    expect(() => checkDiagram(mind([node()], edges))).toThrowError(/^Schéma refusé : Schéma : plus de 10000 liens\.$/);
    const nodes = Array.from({ length: 2001 }, () => 'pas un nœud');
    expect(() => checkDiagram(mind(nodes))).toThrowError(/^Schéma refusé : Schéma : plus de 2000 nœuds\.$/);
  });

  it('liste géante : aucun élément n’est lu avant le refus', () => {
    let read = 0;
    const spy = () => Object.defineProperty({}, 'from', { enumerable: true, get: () => (read++, 'a') });
    expect(() => checkDiagram(mind([node()], Array.from({ length: 10_001 }, spy)))).toThrowError(/plus de 10000 liens/);
    expect(read).toBe(0);
    // Sous la borne, les éléments sont bien lus (l'essai ci-dessus ne passe pas par hasard).
    expect(() => checkDiagram(mind([node()], Array.from({ length: 3 }, spy)))).toThrowError(/Schéma refusé/);
    expect(read).toBeGreaterThan(0);
  });

  it('les couleurs sont une liste fermée de jetons', () => {
    expect([...DIAGRAM_COLORS]).toEqual(['neutral', 'blue', 'green', 'yellow', 'orange', 'red', 'purple']);
    for (const color of DIAGRAM_COLORS) expect(checkDiagram(mind([node({ color })])).nodes[0]!.color).toBe(color);
  });
});

describe('SCHEMAS T1 — refus de structure', () => {
  it.each([
    ['identifiants en double', mind([node(), node()]), /Nœud « n1 » en double/],
    ['lien vers un nœud absent (arrivée)', mind([node()], [{ from: 'n1', to: 'fantome' }]), /Lien vers un nœud absent « fantome »/],
    ['lien vers un nœud absent (départ)', mind([node()], [{ from: 'fantome', to: 'n1' }]), /Lien vers un nœud absent « fantome »/],
    ['lien d’un nœud vers lui-même', mind([node()], [{ from: 'n1', to: 'n1' }]), /à lui-même/],
    ['lien en double', mind([node({ id: 'a' }), node({ id: 'b' })], [{ from: 'a', to: 'b' }, { from: 'a', to: 'b', label: 'bis' }]), /Lien en double/],
    ['parent absent', mind([node({ parent: 'fantome' })]), /parent absent « fantome »/],
    ['nœud parent de lui-même', mind([node({ parent: 'n1' })]), /Cycle/],
    ['cycle de deux', mind([node({ id: 'a', parent: 'b' }), node({ id: 'b', parent: 'a' })]), /Cycle/],
    ['cycle de trois, loin de la racine', mind([node({ id: 'r' }), node({ id: 'a', parent: 'c' }), node({ id: 'b', parent: 'a' }), node({ id: 'c', parent: 'b' })]), /Cycle/],
    ['couloir dans une carte d’idées', mind([node()], [], { lanes: [{ id: 'l1', label: 'A' }] }), /n’a pas de couloir/],
    ['nœud d’une carte dans un couloir', mind([node({ lane: 'l1' })]), /n’a pas de couloir/],
    ['forme de procédure dans une carte', mind([node({ shape: 'decision' })]), /réservée à la procédure/],
    ['parent dans une procédure', proc([node({ id: 'a' }), node({ id: 'b', parent: 'a' })]), /n’a pas de parent/],
    ['forme de carte dans une procédure', proc([node({ shape: 'topic' })]), /réservée à la carte d’idées/],
    ['couloir absent', proc([node({ lane: 'fantome' })]), /couloir absent « fantome »/],
    ['couloirs en double', proc([node()], [], { lanes: [{ id: 'l1', label: 'A' }, { id: 'l1', label: 'B' }] }), /Couloir « l1 » en double/],
  ])('%s', (_name, value, message) => {
    expect(() => checkDiagram(value)).toThrowError(message);
  });

  it('cycle au bout d’une chaîne de 1 999 nœuds : trouvé, sans épuiser la pile', () => {
    const model = deepMindmap(2000) as { nodes: { id: string; parent?: string }[] };
    model.nodes[0]!.parent = 'd1999';
    expect(() => checkDiagram(model)).toThrowError(/Cycle/);
  });
});

describe('SCHEMAS T1 — octets : bornes avant analyse', () => {
  it('un fichier au-delà de 4 Mio est refusé sans être décodé ni analysé', () => {
    // Des octets qui ne sont ni de l'UTF-8 ni du JSON : s'ils étaient décodés, le refus serait « pas un schéma lisible ».
    const big = new Uint8Array(DIAGRAM_LIMITS.maxBytes + 1).fill(0xff);
    expect(() => parseDiagramBytes(big)).toThrowError(/^Schéma refusé : le fichier dépasse 4 Mio\.$/);
    // À la borne exacte, le contenu est lu (et refusé pour ce qu'il est).
    expect(() => parseDiagramBytes(new Uint8Array(DIAGRAM_LIMITS.maxBytes).fill(0xff))).toThrowError(/n’est pas un schéma lisible/);
  });

  it.each([
    ['vide', ''],
    ['pas du JSON', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'],
    ['JSON coupé', '{"schemaVersion":1,"kind":"mindmap","nodes":['],
    ['imbrication qui épuiserait l’analyseur', '['.repeat(2_000_000)],
  ])('%s : refusé proprement', (_name, text) => {
    expect(() => parseDiagramBytes(bytes(text))).toThrowError(/^Schéma refusé : /);
  });

  it('octets qui ne sont pas de l’UTF-8 : refusés', () => {
    expect(() => parseDiagramBytes(new Uint8Array([0x7b, 0xff, 0xfe, 0x7d]))).toThrowError(/n’est pas un schéma lisible/);
  });

  it('JSON valide mais schéma non valide : même refus qu’à l’écriture', () => {
    expect(() => parseDiagramBytes(bytes({ ...sampleMindmap(), schemaVersion: 7 }))).toThrowError(/écrit par une version plus récente de l’application/);
    expect(() => parseDiagramBytes(bytes(mind([node({ onclick: 'alert(1)' })])))).toThrowError(/champ inconnu « onclick »/);
  });

  it('à l’écriture, un schéma dans les bornes de nombre mais de plus de 4 Mio est refusé', () => {
    const nodes = Array.from({ length: 2000 }, (_, k) => ({ id: `n${k}`, label: 'é'.repeat(300), x: 0, y: 0 }));
    const edges = Array.from({ length: 6000 }, (_, k) => ({ from: `n${k % 2000}`, to: `n${(k % 2000 + 1 + Math.floor(k / 2000)) % 2000}`, label: 'é'.repeat(300) }));
    expect(() => encodeDiagram(mind(nodes, edges))).toThrowError(/dépasse 4 Mio/);
  });

  it('le modèle rendu est une copie : la valeur reçue n’est ni gardée ni modifiée', () => {
    const input = sampleMindmap();
    const frozen = JSON.stringify(input);
    const out = checkDiagram(input);
    expect(out).not.toBe(input);
    out.nodes[0]!.label = 'changé';
    expect(JSON.stringify(input)).toBe(frozen);
  });
});
