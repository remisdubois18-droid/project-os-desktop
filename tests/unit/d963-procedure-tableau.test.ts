/** D-962, D-963 : contrôle d'une procédure, et procédure lue dans un tableau collé. */
import { describe, expect, it } from 'vitest';
import { procedureFromTable, procedureIssues, type DiagramModel } from '../../src/core/diagrams';

const table = (...rows: string[][]) => rows.map((r) => r.join('\t')).join('\n');
const links = (m: DiagramModel) => m.edges.map((e) => `${e.from}>${e.to}${e.label ? `:${e.label}` : ''}`);

describe('D-963 — tableau collé', () => {
  it('titres, acteurs, réponses et formes déduites', () => {
    const t = procedureFromTable(table(['N°', 'Étape', 'Acteur', 'Suite'], ['1', 'Recevoir la demande', 'Accueil', ''], ['2', 'Dossier complet ?', 'Instruction', 'Oui : 4 ; Non : 3'], ['3', 'Demander les pièces', 'Accueil', '2'], ['4', 'Répondre', 'Instruction', 'Fin']));
    expect(t.model.nodes.map((n) => n.shape)).toEqual(['start', 'decision', 'step', 'end']);
    expect(t.model.lanes?.map((l) => l.label)).toEqual(['Accueil', 'Instruction']);
    expect(links(t.model)).toEqual(['n1>n2', 'n2>n4:Oui', 'n2>n3:Non', 'n3>n2']);
    expect([t.unknown, t.doubled, t.shapes]).toEqual([[], [], []]);
    expect(procedureIssues(t.model)).toEqual([]);
  });

  it('sans titres : la première colonne de numéros est reconnue, une liste simple s’enchaîne', () => {
    expect(links(procedureFromTable(table(['10', 'Ouvrir'], ['20', 'Fermer'])).model)).toEqual(['n1>n2']);
    expect(links(procedureFromTable('Ouvrir\nTrier\nFermer').model)).toEqual(['n1>n2', 'n2>n3']);
  });

  it('autres écritures d’une suite : flèche, parenthèses, nom de l’étape, « étape 3 »', () => {
    const t = procedureFromTable(table(['Étape', 'Suite'], ['Choisir', 'Oui → 2, 3 (Non)'], ['Payer, puis signer', 'étape 4'], ['Refuser', 'Classer'], ['Classer', '']));
    expect(links(t.model)).toEqual(['n1>n2:Oui', 'n1>n3:Non', 'n2>n4', 'n3>n4']);
  });

  it('plusieurs suites dans une case, quel que soit le séparateur ; une virgule reste possible dans une réponse', () => {
    for (const cell of ['Oui : 2 ; Non : 3', 'Oui : 2, Non : 3', 'Oui : 2 | Non : 3']) expect(links(procedureFromTable(table(['Étape', 'Suite'], ['A', cell], ['B', 'Fin'], ['C', 'Fin'])).model), cell).toEqual(['n1>n2:Oui', 'n1>n3:Non']);
    expect(links(procedureFromTable(table(['Étape', 'Suite'], ['A', 'Oui, si urgent : 2'], ['B', 'Fin'])).model)).toEqual(['n1>n2:Oui, si urgent']);
    expect(procedureFromTable(table(['Étape', 'Suite'], ['A', 'Perdu ; Non : 2'], ['B', 'Fin'])).unknown).toEqual(['A : Perdu']);
  });

  it('dit ce qu’il n’a pas relié : suite introuvable, numéro en double, forme inconnue', () => {
    const t = procedureFromTable(table(['N°', 'Étape', 'Forme', 'Suite'], ['1', 'A', 'Nuage', '9'], ['1', 'B', '', 'Fin']));
    expect(t.unknown).toEqual(['A : 9']);
    expect(t.doubled).toEqual(['1']);
    expect(t.shapes).toEqual(['Nuage']);
    expect(t.model.edges).toEqual([]);
  });

  it('refuse un tableau sans étape, et trop d’acteurs', () => {
    expect(() => procedureFromTable('')).toThrow(/Aucune étape/);
    expect(() => procedureFromTable(table(['Étape', 'Acteur'], ...Array.from({ length: 200 }, (_, k) => [`E${k}`, `Acteur ${k}`])))).toThrow(/acteurs/);
  });

  it('un tableau hostile très long reste rapide', () => {
    const start = performance.now();
    try {
      procedureFromTable(table(['Étape', 'Suite'], ['A', '(:→;,'.repeat(200_000)]));
    } catch {
      // Un refus convient aussi.
    }
    expect(performance.now() - start).toBeLessThan(2_000);
  });
});

describe('D-962 — contrôle', () => {
  const node = (id: string, shape: string) => ({ id, label: id, shape, x: 0, y: 0 });
  const model = (nodes: unknown[], edges: unknown[]) => ({ schemaVersion: 1, kind: 'procedure', nodes, edges }) as DiagramModel;
  const found = (m: DiagramModel) => Object.fromEntries(procedureIssues(m).map((i) => [i.nodeId, i.problem]));

  it('isolée, sans suite, décision à une suite ou sans réponse', () => {
    expect(found(model([node('d', 'start'), node('q', 'decision'), node('a', 'step'), node('b', 'end'), node('seule', 'step')], [{ from: 'd', to: 'q' }, { from: 'q', to: 'a', label: 'Oui' }, { from: 'q', to: 'b' }]))).toEqual({ q: 'unsaid', a: 'no-next', seule: 'isolated' });
    expect(found(model([node('d', 'start'), node('q', 'decision'), node('b', 'end')], [{ from: 'd', to: 'q' }, { from: 'q', to: 'b', label: 'Oui' }]))).toEqual({ q: 'one-way' });
  });
  it('boucle jamais atteinte, fin qui continue, étape où rien ne mène', () => {
    expect(found(model([node('d', 'start'), node('f', 'end'), node('x', 'step'), node('y', 'step')], [{ from: 'd', to: 'f' }, { from: 'x', to: 'y' }, { from: 'y', to: 'x' }]))).toEqual({ x: 'loop', y: 'loop' });
    expect(found(model([node('d', 'start'), node('e', 'end'), node('f', 'end'), node('z', 'step')], [{ from: 'd', to: 'e' }, { from: 'e', to: 'f' }, { from: 'z', to: 'f' }]))).toEqual({ e: 'end-goes-on', z: 'no-entry' });
  });
  it('commentaire ignoré, une seule étape ou une carte d’idées : rien', () => {
    expect(found(model([node('d', 'start'), node('f', 'end'), node('n', 'note')], [{ from: 'd', to: 'f' }]))).toEqual({});
    expect(found(model([node('d', 'step')], []))).toEqual({});
  });
});
