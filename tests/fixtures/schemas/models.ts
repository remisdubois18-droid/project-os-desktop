/** Modèles d'essai du chantier SCHEMAS : une carte d'idées et une procédure valides, et des fabriques de cas limites. */
import type { DiagramModel } from '../../../src/core/diagrams';

/** Carte d'idées : une racine, deux branches, une sous-branche, un lien libre, une branche reliée à une tâche. */
export function sampleMindmap(): DiagramModel {
  return {
    schemaVersion: 1,
    kind: 'mindmap',
    nodes: [
      { id: 'n1', label: 'Refonte du site', x: 0, y: 100 },
      { id: 'n2', label: 'Contenus', color: 'blue', x: 260, y: 40, parent: 'n1' },
      { id: 'n3', label: 'Technique', color: 'green', x: 260, y: 160, parent: 'n1' },
      { id: 'n4', label: 'Hébergement', x: 520, y: 160, parent: 'n3', itemId: 'tache-secrete-0001' },
    ],
    edges: [{ from: 'n2', to: 'n4', label: 'dépend de' }],
  };
}

/** Procédure : début, étape, décision à deux sorties (dont un retour), fin ; deux couloirs. */
export function sampleProcedure(): DiagramModel {
  return {
    schemaVersion: 1,
    kind: 'procedure',
    lanes: [
      { id: 'l1', label: 'Accueil' },
      { id: 'l2', label: 'Service instructeur' },
    ],
    nodes: [
      { id: 's1', label: 'Réception de la demande', shape: 'start', x: 0, y: 0, lane: 'l1' },
      { id: 's2', label: 'Vérifier le dossier', shape: 'step', x: 220, y: 0, lane: 'l1' },
      { id: 's3', label: 'Dossier complet ?', shape: 'decision', x: 460, y: 160, lane: 'l2' },
      { id: 's4', label: 'Clôture', shape: 'end', x: 720, y: 180, lane: 'l2' },
    ],
    edges: [
      { from: 's1', to: 's2' },
      { from: 's2', to: 's3' },
      { from: 's3', to: 's4', label: 'Oui' },
      { from: 's3', to: 's2', label: 'Non' },
    ],
  };
}

/** Chaîne de `n` nœuds, chacun enfant du précédent (arbre profond). */
export function deepMindmap(n: number): DiagramModel {
  return {
    schemaVersion: 1,
    kind: 'mindmap',
    nodes: Array.from({ length: n }, (_, k) => ({ id: `d${k}`, label: `Niveau ${k}`, x: k * 10, y: k * 10, ...(k > 0 ? { parent: `d${k - 1}` } : {}) })),
    edges: [],
  };
}

/** Libellés hostiles : tout ce qui pourrait sortir d'un attribut ou d'un texte XML. */
export const HOSTILE_LABELS = ['<script>alert(1)</script>', ']]><svg onload="x">', `" onload="alert(1)`, `' onclick='alert(1)`, '&lt;img src=x onerror=alert(1)&gt;', '</text><foreignObject>', 'javascript:alert(1)', '<a href="https://exemple.invalid">x</a>'];

export function hostileMindmap(): DiagramModel {
  return {
    schemaVersion: 1,
    kind: 'mindmap',
    nodes: HOSTILE_LABELS.map((label, k) => ({ id: `h${k}`, label, x: k * 200, y: 0, ...(k > 0 ? { parent: 'h0' } : {}) })),
    edges: [{ from: 'h1', to: 'h2', label: '"><script>alert(2)</script>' }],
  };
}
