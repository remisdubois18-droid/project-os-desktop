/**
 * SCHEMAS T1 — écrivains purs : SVG (seul chemin d'un schéma vers une image), plan textuel (équivalent lisible, rangé comme
 * texte de recherche), export Visio (`.vsdx`).
 */
import { describe, expect, it } from 'vitest';
import { borderPoint, checkDiagram, diagramBounds, diagramOutline, diagramSvg, diagramVsdxParts, laneBands, nodeBox, outlineEntries, placeLabel, procedureOrder, shapeDrawing, wrapLabel, type DiagramModel } from '../../src/core/diagrams';
import { hasXml10ForbiddenChar } from '../../src/core/documents/xml';
import { deepMindmap, HOSTILE_LABELS, hostileMindmap, sampleMindmap, sampleProcedure } from '../fixtures/schemas/models';

/** Toute balise suit la grammaire stricte : attributs entre guillemets doubles, sans `"`, `<` ni `>` dans une valeur. */
const TAG = /^<\/?[a-zA-Z][a-zA-Z0-9]*(\s+[a-zA-Z][a-zA-Z0-9:-]*="[^"<>]*")*\s*\/?>$/;
const tagsOf = (svg: string) => svg.match(/<[^>]*>/g) ?? [];
const namesOf = (svg: string) => [...new Set((svg.match(/<[a-zA-Z]+/g) ?? []).map((t) => t.slice(1)))].sort();
const attributesOf = (svg: string) => [...new Set([...svg.matchAll(/\s([a-zA-Z][a-zA-Z0-9:-]*)="/g)].map((m) => m[1]!))].sort();

function assertSafeSvg(svg: string): void {
  for (const tag of tagsOf(svg)) expect(tag).toMatch(TAG);
  expect(svg.split(/<[^>]*>/).join('')).not.toMatch(/[<>]/);
  expect(svg).not.toMatch(/<script|<foreignObject|<iframe|<image|<use|<style|<a[\s>]|<animate|<set[\s>]/i);
  for (const name of attributesOf(svg)) expect(name).not.toMatch(/^on|href|^src$|^style$/i);
  // Aucune valeur d'attribut ne référence une ressource (un libellé peut contenir ces mots : il reste du texte).
  expect(svg).not.toMatch(/="[^"]*(url\(|javascript:|data:|@import)/i);
  expect(hasXml10ForbiddenChar(svg)).toBe(false);
}

describe('SCHEMAS T1 — écrivain SVG', () => {
  it('carte d’idées : un rectangle par nœud, un trait par branche, une flèche par lien libre, une pastille par branche reliée', () => {
    const { svg, width, height } = diagramSvg(sampleMindmap(), { title: 'Carte du projet' });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ')).toBe(true);
    expect(svg).toContain(`viewBox="0 0 ${width} ${height}"`);
    expect(svg).toContain('<title>Carte du projet</title>');
    expect(svg).toContain('role="img"');
    expect((svg.match(/<rect /g) ?? []).length).toBe(1 + 4 + 1); // fond, quatre nœuds, fond du libellé du lien
    expect((svg.match(/<line /g) ?? []).length).toBe(3 + 1); // trois branches, un lien libre
    expect((svg.match(/<polygon /g) ?? []).length).toBe(1); // pointe du lien libre seulement
    expect((svg.match(/<circle /g) ?? []).length).toBe(1); // branche reliée à une tâche
    for (const label of ['Refonte du site', 'Contenus', 'Technique', 'Hébergement', 'dépend de']) expect(svg).toContain(`>${label}</tspan>`);
    expect(namesOf(svg)).toEqual(['circle', 'desc', 'g', 'line', 'polygon', 'rect', 'svg', 'text', 'title', 'tspan']);
    assertSafeSvg(svg);
  });

  it('l’identifiant d’une tâche reliée n’est jamais écrit', () => {
    expect(diagramSvg(sampleMindmap()).svg).not.toContain('tache-secrete-0001');
  });

  it('procédure : losange de décision, extrémités arrondies, couloirs nommés, flèches', () => {
    const { svg } = diagramSvg(sampleProcedure());
    expect((svg.match(/<polygon /g) ?? []).length).toBe(1 + 4); // un losange, quatre pointes
    expect(svg).toContain('>Accueil</tspan>');
    expect(svg).toContain('>Service</tspan>');
    expect(svg).toContain('>Oui</tspan>');
    expect(svg).toContain('>Non</tspan>');
    // Fin : trait épais (jamais la seule couleur).
    expect(svg).toMatch(/<rect [^>]*rx="24" ry="24"[^>]*stroke-width="3"/);
    assertSafeSvg(svg);
  });

  it('libellés hostiles (`<script>`, `]]>`, guillemets, balises) : rendus en texte, jamais en balise ni en attribut', () => {
    const { svg } = diagramSvg(hostileMindmap());
    assertSafeSvg(svg);
    expect(namesOf(svg)).toEqual(['desc', 'g', 'line', 'polygon', 'rect', 'svg', 'text', 'title', 'tspan']);
    expect(svg).toContain('&lt;script&gt;alert(1)&lt;/scrip');
    expect(svg).toContain(']]&gt;&lt;svg onload=&quot;x&quot;&gt;');
    expect(svg).not.toContain(']]>');
    for (const label of HOSTILE_LABELS.filter((l) => /[<"]/.test(l))) expect(svg).not.toContain(label);
    // Le titre et le nom d'un couloir sont échappés de même.
    const proc: DiagramModel = { ...sampleProcedure(), lanes: [{ id: 'l1', label: '"><script>1</script>' }, { id: 'l2', label: 'B' }] };
    const titled = diagramSvg(proc, { title: '</title><script>alert(3)</script>' }).svg;
    assertSafeSvg(titled);
    expect(titled).toContain('<title>&lt;/title&gt;&lt;script&gt;alert(3)&lt;/script&gt;</title>');
  });

  it('une apostrophe dans un libellé reste du texte : tout attribut est entre guillemets doubles', () => {
    const model = checkDiagram({ schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'a', label: "l'idée d'Anne", x: 0, y: 0 }], edges: [] });
    const { svg } = diagramSvg(model, { title: "L'essai" });
    for (const tag of tagsOf(svg)) expect(tag).toMatch(TAG);
    expect(svg).toContain(">l'idée d'Anne</tspan>");
    expect(svg).toContain("<title>L'essai</title>");
    // Aucune valeur d'attribut n'est entre apostrophes.
    expect(svg).not.toMatch(/=\s*'/);
  });

  it('caractères interdits en XML retirés ; schéma vide et nœud sans libellé dessinés', () => {
    const empty = diagramSvg({ schemaVersion: 1, kind: 'mindmap', nodes: [], edges: [] });
    expect(empty.width).toBeGreaterThan(0);
    assertSafeSvg(empty.svg);
    const blank = diagramSvg({ schemaVersion: 1, kind: 'procedure', nodes: [{ id: 'a', label: '  ', x: 0, y: 0 }], edges: [] }).svg;
    expect(blank).toContain('>(sans titre)</tspan>');
    // Un modèle non validé qui porterait un caractère de contrôle ne produit pas un XML mal formé.
    const raw = diagramSvg({ schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'a', label: 'a\u0000b\u000bc', x: 0, y: 0 }], edges: [] }).svg;
    expect(hasXml10ForbiddenChar(raw)).toBe(false);
  });

  it('arbre de 2 000 niveaux et schéma aux bornes : dessinés, taille raisonnable', () => {
    const deep = diagramSvg(checkDiagram(deepMindmap(2000)));
    expect((deep.svg.match(/<g>/g) ?? []).length).toBe(2000);
    expect(deep.svg.length).toBeLessThan(2 * 1024 * 1024);
    assertSafeSvg(deep.svg);
  });

  it('dimensions : le cadre couvre tous les nœuds, à coordonnées négatives aussi', () => {
    const model = checkDiagram({ schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'a', label: 'A', x: -500, y: -300 }, { id: 'b', label: 'B', x: 400, y: 200, w: 100, h: 40 }], edges: [] });
    // TABLEAU-BLANC TB-3 : `checkDiagram` rend toute sorte de schéma ; le cadre des schémas ne vaut que pour la carte et la procédure.
    if (model.kind === 'whiteboard') throw new Error('Carte d’idées attendue.');
    const b = diagramBounds(model);
    expect(b).toEqual({ x: -500, y: -300, w: 1000, h: 540 });
    const { svg, width, height } = diagramSvg(model);
    expect([width, height]).toEqual([1048, 588]);
    // Tout nombre écrit est fini et dans le cadre.
    for (const m of svg.matchAll(/\s(?:x|y|x1|x2|y1|y2|cx|cy)="(-?[0-9.]+)"/g)) {
      const v = Number(m[1]);
      expect(Number.isFinite(v) && v >= 0 && v <= Math.max(width, height)).toBe(true);
    }
    expect(svg).not.toMatch(/NaN|Infinity/);
  });
});

describe('SCHEMAS T1 — géométrie commune à l’écran et à l’export', () => {
  it('taille par défaut selon la forme, taille rangée respectée', () => {
    const p = sampleProcedure();
    expect(nodeBox(p, p.nodes[2]!)).toEqual({ x: 460, y: 160, w: 180, h: 96 });
    expect(nodeBox(p, { ...p.nodes[1]!, w: 300, h: 80 })).toEqual({ x: 220, y: 0, w: 300, h: 80 });
    expect(nodeBox(sampleMindmap(), sampleMindmap().nodes[0]!)).toEqual({ x: 0, y: 100, w: 180, h: 48 });
  });

  it('bandes des couloirs : du nœud le plus haut au plus bas, marge comprise ; couloir sans étape en bande vide dessous', () => {
    const p: DiagramModel = { ...sampleProcedure(), lanes: [...sampleProcedure().lanes!, { id: 'l3', label: 'Vide' }] };
    expect(laneBands(p)).toEqual([
      { id: 'l1', label: 'Accueil', y: -20, h: 100 },
      { id: 'l2', label: 'Service instructeur', y: 140, h: 136 },
      { id: 'l3', label: 'Vide', y: 296, h: 80 },
    ]);
    // Un schéma sans aucune étape reste vide.
    expect(laneBands({ ...p, nodes: [], edges: [] })).toEqual([]);
  });

  it('point du bord : rectangle et losange', () => {
    const box = { x: 0, y: 0, w: 100, h: 50 };
    expect(borderPoint(box, 500, 25)).toEqual({ x: 100, y: 25 });
    expect(borderPoint(box, 50, -500)).toEqual({ x: 50, y: 0 });
    expect(borderPoint(box, 50, 25)).toEqual({ x: 50, y: 25 });
    const d = borderPoint(box, 150, 75, true);
    expect(Math.abs(d.x - 50) / 50 + Math.abs(d.y - 25) / 25).toBeCloseTo(1, 6);
  });

  it('coupe des libellés : lignes bornées, mot trop long coupé, suite remplacée par « … »', () => {
    expect(wrapLabel('Vérifier le dossier complet', 12, 3)).toEqual(['Vérifier le', 'dossier', 'complet']);
    expect(wrapLabel('anticonstitutionnellement', 10, 5)).toEqual(['anticonsti', 'tutionnell', 'ement']);
    expect(wrapLabel('un deux trois quatre cinq six', 8, 2)).toEqual(['un deux', 'trois…']);
    expect(wrapLabel('court', 20, 1)).toEqual(['court']);
    for (const line of wrapLabel('x'.repeat(300), 22, 2)) expect(line.length).toBeLessThanOrEqual(22);
  });
});

describe('SCHEMAS T1 — plan textuel', () => {
  it('carte d’idées : liste imbriquée, puis les liens libres', () => {
    expect(diagramOutline(sampleMindmap())).toBe(['- Refonte du site', '  - Contenus', '  - Technique', '    - Hébergement', 'Liens entre les idées :', '  « Contenus » vers « Hébergement » (dépend de)'].join('\n'));
    expect(outlineEntries(sampleMindmap()).map((e) => e.depth)).toEqual([0, 1, 1, 2, 0, 1]);
  });

  it('procédure : étapes numérotées dans l’ordre de lecture, couloir, « si… alors… »', () => {
    expect(diagramOutline(sampleProcedure()).split('\n')).toEqual([
      '1. Début : Réception de la demande (couloir : Accueil) — ensuite étape 2',
      '2. Étape : Vérifier le dossier (couloir : Accueil) — ensuite étape 3',
      '3. Décision : Dossier complet ? (couloir : Service instructeur) — si « Oui » alors étape 4 ; si « Non » alors étape 2',
      '4. Fin : Clôture (couloir : Service instructeur)',
    ]);
  });

  it('ordre de lecture : depuis le début, même si le modèle range les nœuds autrement ; un nœud isolé vient à la fin', () => {
    const p = sampleProcedure();
    const shuffled: DiagramModel = { ...p, nodes: [p.nodes[3]!, { id: 'seul', label: 'Isolé', x: 0, y: 400 }, p.nodes[2]!, p.nodes[1]!, p.nodes[0]!] };
    expect(procedureOrder(shuffled).map((n) => n.id)).toEqual(['s1', 's2', 's3', 's4', 'seul']);
    expect(diagramOutline(shuffled).split('\n')[4]).toBe('5. Étape : Isolé');
  });

  it('boucle sans début : chaque nœud une fois, sans tourner sans fin', () => {
    const loop = checkDiagram({ schemaVersion: 1, kind: 'procedure', nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }, { id: 'b', label: 'B', x: 0, y: 0 }], edges: [{ from: 'a', to: 'b' }, { from: 'b', to: 'a' }] });
    expect(diagramOutline(loop).split('\n')).toEqual(['1. Étape : A — ensuite étape 2', '2. Étape : B — ensuite étape 1']);
  });

  it('ni identifiant ni titre de tâche dans le plan ; nœud sans libellé lisible', () => {
    const text = diagramOutline(sampleMindmap());
    expect(text).not.toContain('tache-secrete-0001');
    expect(text).not.toMatch(/itemId/);
    expect(diagramOutline({ schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'a', label: '', x: 0, y: 0 }], edges: [] })).toBe('- (sans titre)');
  });

  it('arbre de 2 000 niveaux : plan complet, sans épuiser la pile ; plusieurs racines dans l’ordre du modèle', () => {
    const entries = outlineEntries(deepMindmap(2000));
    expect(entries).toHaveLength(2000);
    expect(entries[1999]).toEqual({ depth: 1999, text: 'Niveau 1999', nodeId: 'd1999' });
    const forest = checkDiagram({ schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'b', label: 'B', x: 0, y: 0 }, { id: 'a', label: 'A', x: 0, y: 0 }, { id: 'a1', label: 'A1', x: 0, y: 0, parent: 'a' }], edges: [] });
    expect(diagramOutline(forest)).toBe('- B\n- A\n  - A1');
  });

  it('modèle non validé à cycle : le plan s’arrête (aucun nœud n’est écrit deux fois)', () => {
    const cyclic = { schemaVersion: 1, kind: 'mindmap', nodes: [{ id: 'r', label: 'R', x: 0, y: 0 }, { id: 'a', label: 'A', x: 0, y: 0, parent: 'b' }, { id: 'b', label: 'B', x: 0, y: 0, parent: 'a' }], edges: [] } as DiagramModel;
    expect(diagramOutline(cyclic)).toBe('- R');
  });
});

describe('SCHEMAS T1 — export Visio (D-884)', () => {
  const pageOf = (model: DiagramModel, title = 'Essai') => diagramVsdxParts(model, title).find((p) => p.name === 'visio/pages/page1.xml')!.data;
  const shapesOf = (page: string) => (page.match(/<Shape .*?<\/Shape>/gs) ?? []);
  const cellOf = (shape: string, name: string) => /V="([^"]*)"/.exec(new RegExp(`<Cell N="${name}"[^>]*>`).exec(shape)?.[0] ?? '')?.[1];

  it('procédure : vraies formes, couloirs, places, traits accrochés ; rien n’est réécrit dans les libellés', () => {
    const parts = diagramVsdxParts(sampleProcedure(), 'Instruction');
    expect(parts[0]!.name).toBe('[Content_Types].xml');
    const page = pageOf(sampleProcedure());
    const shapes = shapesOf(page);
    expect(shapes.map((s) => /NameU="([^."]*)/.exec(s)![1])).toEqual(['Swimlane', 'Swimlane', ...Array<string>(4).fill('Dynamic connector'), 'Start event', 'Process', 'Decision', 'End event']);
    expect(page).toContain('<Text>Dossier complet ?</Text>');
    expect(page).not.toContain('[');
    // Début et étape sur la même ligne du dessin : l'étape est à 220 pixels plus à droite, à 96 pixels par pouce.
    const [start, step] = [shapes[6]!, shapes[7]!];
    const left = (s: string) => Number(cellOf(s, 'PinX')) - Number(cellOf(s, 'Width')) / 2;
    expect((left(step) - left(start)) * 96).toBeCloseTo(220, 1);
    // Quatre liens, deux bouts chacun, accrochés à des formes qui existent.
    const glued = [...page.matchAll(/<Connect FromSheet="(\d+)" FromCell="(\w+)"[^>]* ToSheet="(\d+)"/g)].map((m) => [Number(m[1]), m[2], Number(m[3])]);
    expect(glued).toHaveLength(8);
    expect(glued[0]).toEqual([3, 'BeginX', 7]);
    expect(glued[1]).toEqual([3, 'EndX', 8]);
    const ids = new Set(shapes.map((s) => Number(/ID="(\d+)"/.exec(s)![1])));
    expect(ids.size).toBe(shapes.length);
    for (const [, , to] of glued) expect(ids.has(to as number)).toBe(true);
  });

  it('carte d’idées : traits de l’arbre sans pointe, lien libre fléché, couleurs ; ni identifiant ni titre de tâche', () => {
    const page = pageOf(sampleMindmap(), '  ');
    const shapes = shapesOf(page);
    expect(shapes.slice(0, 4).map((s) => cellOf(s, 'EndArrow'))).toEqual(['0', '0', '0', '4']);
    expect(shapes[3]).toContain('<Text>dépend de</Text>');
    expect(cellOf(shapes[5]!, 'FillForegnd')).toBe('#dbeafe');
    expect(diagramVsdxParts(sampleMindmap(), '  ').find((p) => p.name === 'visio/pages/pages.xml')!.data).toContain('Name="Schéma"');
    expect(JSON.stringify(diagramVsdxParts(sampleMindmap(), 'Carte'))).not.toContain('tache-secrete-0001');
  });

  it('organigramme : le nom, puis la fonction ; traits à angles droits', () => {
    const page = pageOf({ schemaVersion: 2, kind: 'orgchart', nodes: [{ id: 'a', label: 'Alix Morel', detail: 'Direction', shape: 'person', x: 200, y: 0 }, { id: 'b', label: 'Sam Petit', shape: 'person', x: 0, y: 160, parent: 'a' }], edges: [] });
    expect(page).toContain('<Text>Alix Morel\nDirection</Text>');
    expect(shapesOf(page)[0]!.match(/<Row T="LineTo"/g)).toHaveLength(3);
  });

  it('libellés hostiles échappés ; schéma aux bornes accepté ; aucun nombre invalide', () => {
    const xml = diagramVsdxParts(hostileMindmap(), 'Essai').map((p) => p.data).join('');
    expect(xml).not.toMatch(/<script/i);
    expect(xml).toContain('&lt;script&gt;');
    const big = checkDiagram({ schemaVersion: 1, kind: 'procedure', nodes: Array.from({ length: 2000 }, (_, k) => ({ id: `n${k}`, label: 'x'.repeat(300), x: 0, y: 0 })), edges: [{ from: 'n0', to: 'n1', label: 'même place' }] });
    // TABLEAU-BLANC TB-3 : `checkDiagram` rend toute sorte de schéma ; le `.vsdx` ne vaut que pour la carte et la procédure.
    if (big.kind === 'whiteboard') throw new Error('Procédure attendue.');
    const page = pageOf(big);
    expect(shapesOf(page)).toHaveLength(2001);
    expect(page).not.toMatch(/NaN|Infinity|undefined/);
  });
});

describe('SD-15 — étiquette d’un lien', () => {
  const at = (x: number, y: number) => ({ x, y });
  it('au milieu d’un trait assez long, au-dessus d’un trait court, au-dessus des formes si la place manque', () => {
    expect(placeLabel('Oui', at(0, 50), at(200, 50), 20).box).toMatchObject({ y: 40, h: 20 });
    const near = placeLabel('Oui', at(0, 50), at(50, 50), 20).box;
    expect(near.y + near.h).toBeLessThan(50);
    const tight = placeLabel('Oui, avec réserve', at(0, 50), at(50, 50), 20).box;
    expect(tight.y + tight.h).toBeLessThanOrEqual(20);
  });
  it('à droite d’un trait vertical court', () => {
    const box = placeLabel('Oui', at(100, 0), at(100, 30), 0).box;
    expect(box.x).toBeGreaterThan(100);
  });
  it.each([[50, 20], [20, 45], [35, 30], [55, 5], [-50, 20]])('trait court oblique (%i, %i) : jamais recouvert', (dx, dy) => {
    const box = placeLabel('Oui', at(0, 0), at(dx, dy), -200).box;
    for (let t = 0; t <= 1; t += 0.02) {
      const [x, y] = [dx * t, dy * t];
      expect(x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h).toBe(false);
    }
  });
  it('une étiquette passée au-dessus des formes reste dans la feuille', () => {
    const model: DiagramModel = { schemaVersion: 1, kind: 'procedure', nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }, { id: 'b', label: 'B', x: 200, y: 0 }], edges: [{ from: 'a', to: 'b', label: 'Dossier complet et reçu avant la date limite' }] };
    const { svg } = diagramSvg(model);
    for (const [, x, y] of svg.matchAll(/<rect x="([-\d.]+)" y="([-\d.]+)"/g)) expect(Math.min(Number(x), Number(y))).toBeGreaterThanOrEqual(0);
  });
  it('cylindre : un texte long reste sous le trait du haut', () => {
    const model: DiagramModel = { schemaVersion: 2, kind: 'procedure', nodes: [{ id: 'a', label: 'Registre des demandes reçues par le service instructeur et des réponses envoyées', shape: 'database', x: 0, y: 0 }], edges: [] };
    const { svg } = diagramSvg(model);
    const box = nodeBox(model, model.nodes[0]!);
    const top = Number(/<text[^>]*?y="([\d.]+)"/.exec(svg)?.[1] ?? /<tspan[^>]*?y="([\d.]+)"/.exec(svg)![1]);
    const drawn = shapeDrawing('database', box.w, box.h)!;
    // `y` est la ligne de base : la première ligne commence sous l'ellipse du haut.
    expect(top - 24 - 11).toBeGreaterThanOrEqual(drawn.textTop!);
  });
});
