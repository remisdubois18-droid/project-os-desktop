/**
 * Lecture d'un fichier Visio (`.vsdx`) pour en faire un schéma (D-725). Fichier **non fiable** : paquet borné et XML borné par les lectures
 * communes (`package.ts`) ; les parties se cherchent par leur nom dans le paquet déjà lu, jamais sur le disque ni sur le réseau ; rien n'est écrit.
 */
import { basename, extname, posix } from 'node:path';
import type { ApiResult } from '../../../core/contracts/api';
import { PosError } from '../../../core/contracts/errors';
import { childrenNamed, diagramFromVisio, localName, VISIO_MAX_PAGES, visioMaster, type VisioDiagram, type VisioMaster } from '../../../core/diagrams';
import { attr, elements, rootElement, type XmlElement } from '../../../core/documents/xml';
import { invalidPackage, parsePart, readEntries } from './package';

const invalid = invalidPackage('un diagramme Visio (.vsdx)');
const NOTHING = 'Ce fichier Visio ne contient aucune forme avec du texte à reprendre.';

/** Attribut `r:id`, quel que soit son préfixe. */
const relationId = (e: XmlElement): string | undefined => {
  const rel = elements(e).find((c) => localName(c) === 'Rel');
  return rel && (attr(rel, 'r:id') ?? rel.attrs.find((a) => a.name.endsWith(':id'))?.raw);
};

export function readVisioFile(sourcePath: string, wanted?: number): ApiResult<'documents.readVisioFile'> {
  try {
    return readPages(sourcePath, wanted);
  } catch (e) {
    // Numéro de signe qui n'existe pas (« &#x110000; ») : fichier abîmé ou fabriqué, jamais une erreur interne.
    if (e instanceof RangeError) throw invalid(e.message);
    throw e;
  }
}

function readPages(sourcePath: string, wanted?: number): ApiResult<'documents.readVisioFile'> {
  const extension = extname(sourcePath).toLowerCase();
  if (extension === '.vsd') throw new PosError('VALIDATION', 'Ce fichier est dans l’ancien format de Visio (.vsd). Ouvrez-le dans Visio, enregistrez-le en .vsdx, puis recommencez.');
  if (extension !== '.vsdx') throw new PosError('VALIDATION', 'Choisissez un fichier Visio (.vsdx).');
  const parts = new Map(readEntries(sourcePath, invalid, ['[Content_Types].xml', 'visio/pages/pages.xml']).map((e) => [e.name, e]));
  const root = (name: string): XmlElement | undefined => {
    const entry = parts.get(name);
    return entry && rootElement(parsePart(entry, invalid));
  };
  /** Cibles d'une partie, par identifiant : des noms de parties du paquet ; une cible extérieure n'y désigne rien. */
  const targets = (folder: string, name: string): Map<string, string> => {
    const out = new Map<string, string>();
    const rels = root(`${folder}/_rels/${name}.rels`);
    for (const r of rels ? childrenNamed(rels, 'Relationship') : []) {
      const [id, target] = [attr(r, 'Id'), attr(r, 'Target')];
      if (id !== undefined && target !== undefined && attr(r, 'TargetMode') !== 'External') out.set(id, target.startsWith('/') ? target.slice(1) : posix.join(folder, target));
    }
    return out;
  };

  const masters = new Map<string, VisioMaster>();
  // Chaque partie n'est analysée qu'une fois : un fichier fabriqué peut citer la même partout.
  const drawn = new Set<string>();
  const masterList = root('visio/masters/masters.xml');
  if (masterList) {
    const files = targets('visio/masters', 'masters.xml');
    for (const m of childrenNamed(masterList, 'Master')) {
      const id = attr(m, 'ID');
      if (id === undefined || masters.has(id)) continue;
      const file = files.get(relationId(m) ?? '') ?? '';
      const name = attr(m, 'NameU') ?? attr(m, 'Name') ?? '';
      if (drawn.has(file)) masters.set(id, visioMaster(name, undefined));
      else {
        drawn.add(file);
        masters.set(id, visioMaster(name, root(file)));
      }
    }
  }

  const files = targets('visio/pages', 'pages.xml');
  // Une page de fond (cadre, cartouche) n'est pas un schéma.
  const list = childrenNamed(root('visio/pages/pages.xml')!, 'Page').filter((p) => attr(p, 'Background') !== '1');
  if (list.length > VISIO_MAX_PAGES) throw new PosError('VALIDATION', `Ce fichier Visio contient plus de ${VISIO_MAX_PAGES} pages. Partagez-le en plusieurs fichiers, puis recommencez.`);
  const read = new Set<string>();
  const none: VisioDiagram = { model: null, shapes: 0, links: 0, losses: [] };
  const pages = list.map((p, k): { name: string; drawing: VisioDiagram; problem?: PosError } => {
    const name =
      (attr(p, 'Name') ?? '')
        .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g, ' ')
        .trim()
        .slice(0, 200) || `Page ${k + 1}`;
    const file = files.get(relationId(p) ?? '') ?? '';
    // Deux pages qui désignent la même partie : fichier fabriqué, elle n'est lue qu'une fois.
    const content = read.has(file) ? undefined : root(file);
    read.add(file);
    if (!content) return { name, drawing: none };
    try {
      return { name, drawing: diagramFromVisio({ content, sheet: childrenNamed(p, 'PageSheet')[0], masters }) };
    } catch (e) {
      // Une page trop grande n'empêche pas de reprendre les autres.
      if (e instanceof PosError) return { name, drawing: none, problem: e };
      throw e;
    }
  });
  const page = wanted ?? pages.findIndex((p) => p.drawing.model !== null);
  const chosen = pages[page]?.drawing;
  const problem = wanted === undefined ? pages.find((p) => p.problem)?.problem : pages[page]?.problem;
  if (!chosen?.model && problem) throw problem;
  if (!chosen?.model) throw new PosError('VALIDATION', wanted === undefined ? NOTHING : 'Cette page Visio ne contient aucune forme avec du texte à reprendre.');
  return { fileName: basename(sourcePath), pages: pages.map(({ name, drawing, problem: refused }) => ({ name, shapes: drawing.shapes, links: drawing.links, ...(refused ? { problem: refused.message } : {}) })), page, content: chosen.model, losses: chosen.losses };
}
