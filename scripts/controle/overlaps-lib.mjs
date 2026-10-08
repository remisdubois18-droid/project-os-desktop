// Contrôle des chevauchements entre chantiers — fonctions pures (aucun accès au disque ni à git).
//
// Entrées : le registre des responsabilités (docs/chantiers/controle/REGISTRE_RESPONSABILITES.md), les fiches de chantier, le suivi
// (docs/STATUS.md, docs/chantiers/README.md) et, si disponibles, les changements de chaque branche par rapport à
// l'assemblage de coordination (préparés par check-overlaps.mjs).
//
// Ce contrôle détecte des SIGNES de chevauchement : chemins attribués deux fois, responsables multiples, fichiers
// modifiés de deux côtés, fichiers ajoutés en parallèle, noms exportés déclarés deux fois. Il ne prouve pas l'absence
// de doublon : deux implémentations d'une même fonction sous des noms et chemins différents lui échappent. La revue
// indépendante du comportement et du code (PROCEDURE.md) reste obligatoire.

export const VERDICTS = Object.freeze({
  none: 'aucun chevauchement trouvé',
  overlap: 'chevauchement à résoudre',
  incomplete: 'vérification incomplète',
});

/** Gravités : « bloquant » compte pour le verdict ; « à examiner » exige une conclusion de la revue. */
export const SEVERITIES = Object.freeze(['bloquant', 'à examiner', 'information']);

export const CHANTIER_STATES = Object.freeze(['prévu', 'actif', 'à intégrer', 'clos']);
export const FUNCTION_STATES = Object.freeze([
  'non attribué',
  'prévu',
  'en développement',
  'livré sur branche',
  'intégré',
  'vérifié',
  'bloqué',
  'abandonné',
]);
export const KNOWN_STATES = Object.freeze(['à résoudre', 'corrigé sur branche', 'accepté', 'résolu']);

/** Identifiant réservé à l'assemblage de coordination. */
export const COORD = 'COORD';

/* ----------------------------------------------------------------------------------------------- Texte */

/** Forme de comparaison : sans accents, sans casse, espaces réduits. */
export function norm(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Retire la mise en forme Markdown légère d'une cellule (gras, italique, code). */
export function plain(text) {
  return String(text ?? '')
    .replace(/\*\*|__/g, '')
    .replace(/`/g, '')
    .trim();
}

/** Contenus entre accents graves d'un texte Markdown. */
export function codeTokens(text) {
  return [...String(text ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1].trim()).filter(Boolean);
}

const PATH_EXT = /\.(json|md|ts|tsx|mts|cts|mjs|cjs|js|jsx|css|yml|yaml|txt|ps1|sh|html)$/;

/** Un jeton désigne-t-il un chemin ou un motif de chemins du dépôt ? */
export function isPathLike(token) {
  const t = String(token).trim();
  if (!t || /\s/.test(t) || /^[a-z]+:\/\//i.test(t)) return false;
  if (t.includes('/')) return !/^claude\//.test(t) && !/^origin\//.test(t);
  return PATH_EXT.test(t);
}

export const pathTokens = (text) => codeTokens(text).filter(isPathLike);

/**
 * Responsables d'une cellule : `B / coordination` → `['B', 'COORD']`. Une cellule vide, `—` ou `-` = aucun.
 * Les noms longs connus sont ramenés à leur identifiant.
 */
export function splitOwners(text) {
  const t = plain(text);
  if (!t || /^[—–-]+$/.test(t) || norm(t).startsWith('non attribu')) return [];
  return t
    .split(/\s*(?:\/|,|\+|&|;|\bet\b)\s*/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map(ownerId);
}

/** Identifiant d'un responsable : lettre de chantier, `COORD` pour la coordination, sinon le texte tel quel. */
export function ownerId(text) {
  const t = plain(text).trim();
  const n = norm(t);
  if (n === 'coord' || n.startsWith('coordination')) return COORD;
  const letter = /^(?:chantier\s+)?([A-Z])(?:\s*[—–-].*)?$/.exec(t);
  if (letter) return letter[1];
  return t;
}

/**
 * Cas d'usage cités dans un texte : `UC-07, 08 (vues), UC-23 à UC-28` → UC-07, UC-08, UC-23 … UC-28.
 * Retourne une liste triée, sans doublon.
 */
export function parseUcList(text) {
  const s = String(text ?? '');
  const out = new Set();
  const re = /UC-(\d{2})/g;
  let m;
  while ((m = re.exec(s))) {
    const first = Number(m[1]);
    out.add(first);
    const range = /^\s*(?:à|au|a|-|–)\s*UC-(\d{2})/.exec(s.slice(re.lastIndex));
    if (range) {
      for (let n = first; n <= Number(range[1]); n++) out.add(n);
      re.lastIndex += range[0].length;
      continue;
    }
    for (;;) {
      const next = /^\s*(?:\([^)]*\))?\s*,\s*(\d{2})\b(?!\s*[%-])/.exec(s.slice(re.lastIndex));
      if (!next) break;
      out.add(Number(next[1]));
      re.lastIndex += next[0].length;
    }
  }
  return [...out].sort((a, b) => a - b).map((n) => `UC-${String(n).padStart(2, '0')}`);
}

/* ---------------------------------------------------------------------------------------- Markdown */

const isRow = (line) => /^\s*\|.*\|\s*$/.test(line);
const isSeparator = (line) => /^\s*\|(\s*:?-{3,}:?\s*\|)+\s*$/.test(line);

/** Découpe une ligne de tableau sur les `|` hors code ; `\|` reste dans la cellule. */
export function splitRow(line) {
  const s = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  const cells = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && s[i + 1] === '|') {
      cur += '|';
      i++;
      continue;
    }
    if (c === '`') inCode = !inCode;
    if (c === '|' && !inCode) {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += c;
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Tableaux d'un document Markdown : `{ section, headers, rows: [{ cells, line }], line }` ; `cells` est indexé par
 * l'intitulé de colonne tel qu'écrit ; `line` est numérotée à partir de 1.
 */
export function parseMarkdownTables(text) {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  const tables = [];
  let section = '';
  for (let i = 0; i < lines.length; i++) {
    const heading = /^#{1,6}\s+(.*)$/.exec(lines[i]);
    if (heading) {
      section = heading[1].trim();
      continue;
    }
    if (!isRow(lines[i]) || i + 1 >= lines.length || !isSeparator(lines[i + 1])) continue;
    const headers = splitRow(lines[i]);
    const rows = [];
    let j = i + 2;
    for (; j < lines.length && isRow(lines[j]); j++) {
      const values = splitRow(lines[j]);
      const cells = {};
      headers.forEach((h, k) => (cells[h] = values[k] ?? ''));
      rows.push({ cells, line: j + 1 });
    }
    tables.push({ section, headers, rows, line: i + 1 });
    i = j - 1;
  }
  return tables;
}

/** Valeur d'une colonne repérée par le début normalisé de son intitulé (`état` trouve « État du chantier »). */
function cell(table, row, name) {
  const header = table.headers.find((h) => norm(h).startsWith(norm(name)));
  return header === undefined ? '' : (row.cells[header] ?? '');
}

const hasColumns = (table, names) => names.every((n) => table.headers.some((h) => norm(h).startsWith(norm(n))));

/** État normalisé : premier élément du vocabulaire par lequel commence la cellule, sinon le texte normalisé. */
function stateOf(text, vocabulary) {
  const n = norm(plain(text));
  return vocabulary.find((v) => n.startsWith(norm(v))) ?? n;
}

/* ---------------------------------------------------------------------------------------- Registre */

/**
 * Lit le registre. Les tableaux sont reconnus par leurs colonnes :
 * - chantiers : Id, Branche, Fiche, État ;
 * - responsabilités : Id, UC, Fonction, Responsable, État, Fichiers, Preuve ;
 * - chevauchements connus : Id, Objet, Chemins, Responsables, État.
 */
export function parseRegistry(text) {
  const tables = parseMarkdownTables(text);
  const errors = [];
  const chantierTable = tables.find((t) => hasColumns(t, ['id', 'branche', 'fiche', 'etat']));
  const responsibilityTable = tables.find((t) => hasColumns(t, ['id', 'uc', 'fonction', 'responsable', 'etat']));
  const knownTable = tables.find((t) => hasColumns(t, ['id', 'objet', 'chemins', 'responsables', 'etat']));
  if (!chantierTable) errors.push('Tableau des chantiers introuvable (colonnes Id, Branche, Fiche, État).');
  if (!responsibilityTable) errors.push('Tableau des responsabilités introuvable (colonnes Id, UC, Fonction, Responsable, État).');
  if (!knownTable) errors.push('Tableau des chevauchements connus introuvable (colonnes Id, Objet, Chemins, Responsables, État).');

  const chantiers = (chantierTable?.rows ?? []).map((row) => {
    const t = chantierTable;
    const branch = codeTokens(cell(t, row, 'branche'))[0] ?? null;
    const fiche = codeTokens(cell(t, row, 'fiche')).find(isPathLike) ?? null;
    return {
      id: ownerId(cell(t, row, 'id')),
      name: plain(cell(t, row, 'nom')),
      branch,
      fiche,
      state: stateOf(cell(t, row, 'etat'), CHANTIER_STATES),
      line: row.line,
    };
  });

  const responsibilities = (responsibilityTable?.rows ?? []).map((row) => {
    const t = responsibilityTable;
    const filesCell = cell(t, row, 'fichiers');
    return {
      id: plain(cell(t, row, 'id')),
      ucs: parseUcList(cell(t, row, 'uc')),
      fonction: plain(cell(t, row, 'fonction')),
      ownerCell: plain(cell(t, row, 'responsable')),
      owners: splitOwners(cell(t, row, 'responsable')),
      branch: codeTokens(cell(t, row, 'branche'))[0] ?? null,
      state: stateOf(cell(t, row, 'etat'), FUNCTION_STATES),
      paths: pathTokens(filesCell),
      interfaces: codeTokens(filesCell).filter((x) => !isPathLike(x)),
      proof: cell(t, row, 'preuve').trim(),
      line: row.line,
    };
  });

  const known = (knownTable?.rows ?? []).map((row) => {
    const t = knownTable;
    const refs = codeTokens(cell(t, row, 'chemins'));
    const isCode = (x) => /^[A-Z][A-Z0-9_]+$/.test(x);
    return {
      id: plain(cell(t, row, 'id')),
      objet: plain(cell(t, row, 'objet')),
      paths: refs.filter(isPathLike).map(directoryPattern),
      functionIds: refs.filter((x) => !isPathLike(x) && !isCode(x)),
      codes: refs.filter(isCode),
      owners: splitOwners(cell(t, row, 'responsables')),
      state: stateOf(cell(t, row, 'etat'), KNOWN_STATES),
      action: plain(cell(t, row, 'decision')),
      line: row.line,
    };
  });

  return { chantiers, responsibilities, known, errors };
}

/* ------------------------------------------------------------------------------------------- Fiches */

/** Puces d'une portion de document : une puce continue sur les lignes indentées qui la suivent. */
function bullets(lines) {
  const out = [];
  let current = null;
  for (const { text, line } of lines) {
    if (/^\s*[-*]\s+/.test(text)) {
      current = { text: text.replace(/^\s*[-*]\s+/, ''), line };
      out.push(current);
    } else if (current && /^\s{2,}\S/.test(text)) {
      current.text += ` ${text.trim()}`;
    } else {
      current = null;
    }
  }
  return out;
}

/**
 * Lit une fiche de chantier : cas d'usage de la ligne « **UC** », motifs de chemins de la section « Fichiers
 * attribués » (puces seulement : un paragraphe qui cite un fichier n'est pas une attribution). Une puce qui contient
 * « uniquement » est une attribution conditionnelle (ex. `package.json` pour ajouter une dépendance revue).
 */
export function parseFiche(text) {
  const lines = String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((t, i) => ({ text: t, line: i + 1 }));
  const ucBullet = bullets(lines).find((b) => /^\*\*UC\*\*/.test(b.text.trim()));
  const start = lines.findIndex((l) => /^##\s+Fichiers attribués/i.test(l.text));
  const patterns = [];
  if (start >= 0) {
    const end = lines.findIndex((l, i) => i > start && /^##\s+/.test(l.text));
    const section = lines.slice(start + 1, end < 0 ? undefined : end);
    for (const b of bullets(section)) {
      const conditional = /\buniquement\b|\bseulement\b/i.test(b.text);
      for (const p of pathTokens(b.text)) patterns.push({ pattern: directoryPattern(p), line: b.line, conditional });
    }
  }
  return { ucs: ucBullet ? parseUcList(ucBullet.text) : [], hasUcLine: Boolean(ucBullet), hasAttributions: start >= 0, patterns };
}

/* ------------------------------------------------------------------------------------------- Motifs */

const escapeRe = (s) => s.replace(/[.+^${}()|[\]\\]/g, '\\$&');

/** Un dossier cité avec « / » final (`tests/fixtures/imports/`) désigne tout son contenu. */
export const directoryPattern = (p) => (p.endsWith('/') ? `${p}**` : p);

/** Développe les accolades : `a/{b,c}.ts` → `a/b.ts`, `a/c.ts` (sans imbrication). */
export function expandBraces(glob) {
  const m = /\{([^{}]*)\}/.exec(glob);
  if (!m) return [glob];
  const before = glob.slice(0, m.index);
  const after = glob.slice(m.index + m[0].length);
  return m[1].split(',').flatMap((alt) => expandBraces(`${before}${alt}${after}`));
}

/** Expression régulière d'un motif : `**` traverse les dossiers, `*` et `?` non, accolades développées. */
export function globToRegExp(glob) {
  const alternatives = expandBraces(glob).map((g) => {
    let re = '';
    for (let i = 0; i < g.length; i++) {
      const c = g[i];
      if (c === '*' && g[i + 1] === '*') {
        if (g[i + 2] === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i += 1;
        }
      } else if (c === '*') re += '[^/]*';
      else if (c === '?') re += '[^/]';
      else re += escapeRe(c);
    }
    return re;
  });
  return new RegExp(`^(?:${alternatives.join('|')})$`);
}

export const matchesGlob = (path, glob) => globToRegExp(glob).test(path);

/** Chemins témoins d'un motif (jokers vides ou remplis), pour tester un recouvrement. */
function witnesses(glob) {
  return expandBraces(glob).flatMap((g) => [
    g.replace(/\*\*\//g, '').replace(/\*\*/g, 'x').replace(/\*/g, '').replace(/\?/g, 'x'),
    g.replace(/\*\*/g, 'x/y').replace(/\*/g, 'x').replace(/\?/g, 'x'),
  ]);
}

/**
 * Deux motifs peuvent-ils désigner un même fichier ? Contrôle par témoins et par les fichiers connus (`files`).
 * Limite : deux motifs à jokers croisés sans fichier existant commun peuvent échapper au contrôle.
 */
export function globsOverlap(a, b, files = []) {
  if (a === b) return true;
  const ra = globToRegExp(a);
  const rb = globToRegExp(b);
  if (witnesses(a).some((w) => rb.test(w)) || witnesses(b).some((w) => ra.test(w))) return true;
  return files.some((f) => ra.test(f) && rb.test(f));
}

export const ownsPath = (patterns, path) => patterns.some((p) => matchesGlob(path, p.pattern ?? p));

/* ----------------------------------------------------------------------------------------- Constats */

const isDoc = (path) => /^docs\//.test(path) || /\.md$/.test(path);

function finding(code, severity, message, extra = {}) {
  return { code, severity, message, owners: [], paths: [], functionIds: [], ...extra };
}

/**
 * Responsables actifs : chantiers non clos du registre, avec leurs motifs (fiche) ; la coordination n'a pas de
 * motifs (elle possède ce qui n'est attribué à personne).
 */
export function activeOwners(registry, fiches) {
  return registry.chantiers
    .filter((c) => c.state !== 'clos')
    .map((c) => ({ id: c.id, state: c.state, patterns: fiches[c.id]?.patterns ?? [] }));
}

/** Chemins attribués à deux chantiers actifs (fiches). */
export function detectAttributionOverlaps(owners, files = []) {
  const out = [];
  for (let i = 0; i < owners.length; i++) {
    for (let j = i + 1; j < owners.length; j++) {
      const a = owners[i];
      const b = owners[j];
      for (const pa of a.patterns) {
        for (const pb of b.patterns) {
          if (!globsOverlap(pa.pattern, pb.pattern, files)) continue;
          const bothConditional = pa.conditional && pb.conditional;
          out.push(
            finding(
              'ATTRIBUTION_DOUBLE',
              bothConditional ? 'information' : pa.conditional || pb.conditional ? 'à examiner' : 'bloquant',
              bothConditional
                ? `Attribution conditionnelle partagée par ${a.id} et ${b.id} : \`${pa.pattern}\` / \`${pb.pattern}\`.`
                : `Chemin attribué à ${a.id} (\`${pa.pattern}\`) et à ${b.id} (\`${pb.pattern}\`).`,
              { owners: [a.id, b.id], paths: [pa.pattern, pb.pattern] },
            ),
          );
        }
      }
    }
  }
  return out;
}

const FINAL_FUNCTION_STATES = new Set(['intégré', 'vérifié', 'abandonné']);

/** Contrôles du registre : responsable unique et connu, états, cohérence avec les fiches. */
export function checkRegistry(registry, fiches, files = []) {
  const out = [];
  const known = new Map(registry.chantiers.map((c) => [c.id, c]));
  known.set(COORD, known.get(COORD) ?? { id: COORD, state: 'actif', fiche: null });

  for (const c of registry.chantiers) {
    if (!CHANTIER_STATES.includes(c.state)) {
      out.push(finding('REGISTRE_ETAT', 'bloquant', `Chantier ${c.id} : état « ${c.state} » hors vocabulaire (${CHANTIER_STATES.join(', ')}).`, { owners: [c.id] }));
    }
  }
  const seenChantiers = new Map();
  for (const c of registry.chantiers) {
    if (seenChantiers.has(c.id)) out.push(finding('REGISTRE_DOUBLON', 'bloquant', `Chantier ${c.id} déclaré deux fois (lignes ${seenChantiers.get(c.id)} et ${c.line}).`, { owners: [c.id] }));
    seenChantiers.set(c.id, c.line);
  }

  const byId = new Map();
  for (const r of registry.responsibilities) {
    const at = `Responsabilité ${r.id || '(sans identifiant)'} (ligne ${r.line})`;
    if (!r.id) out.push(finding('REGISTRE_ID', 'bloquant', `${at} : identifiant manquant.`));
    if (byId.has(r.id)) {
      const first = byId.get(r.id);
      out.push(finding('RESPONSABILITE_DOUBLE', 'bloquant', `${at} : identifiant déjà utilisé ligne ${first.line} (responsables ${first.ownerCell || '—'} et ${r.ownerCell || '—'}).`, { owners: [...new Set([...first.owners, ...r.owners])], functionIds: [r.id] }));
    } else byId.set(r.id, r);
    if (!FUNCTION_STATES.includes(r.state)) {
      out.push(finding('REGISTRE_ETAT', 'bloquant', `${at} : état « ${r.state} » hors vocabulaire (${FUNCTION_STATES.join(', ')}).`, { owners: r.owners, functionIds: [r.id] }));
    }
    if (r.owners.length > 1) {
      out.push(finding('RESPONSABLE_MULTIPLE', 'bloquant', `${at} : plusieurs responsables (« ${r.ownerCell} ») ; un seul responsable par fonction.`, { owners: r.owners, functionIds: [r.id] }));
    }
    if (r.owners.length === 0 && r.state !== 'non attribué') {
      out.push(finding('RESPONSABLE_MANQUANT', 'bloquant', `${at} : aucun responsable alors que l'état est « ${r.state} ».`, { functionIds: [r.id] }));
    }
    if (r.owners.length > 0 && r.state === 'non attribué') {
      out.push(finding('REGISTRE_ETAT', 'bloquant', `${at} : « non attribué » mais responsable « ${r.ownerCell} ».`, { owners: r.owners, functionIds: [r.id] }));
    }
    for (const o of r.owners) {
      const c = known.get(o);
      if (!c) {
        out.push(finding('RESPONSABLE_INCONNU', 'bloquant', `${at} : responsable « ${o} » absent du tableau des chantiers.`, { owners: [o], functionIds: [r.id] }));
        continue;
      }
      if (c.state === 'clos' && !FINAL_FUNCTION_STATES.has(r.state)) {
        out.push(finding('RESPONSABLE_CLOS', 'bloquant', `${at} : le chantier ${o} est clos mais la fonction est « ${r.state} ».`, { owners: [o], functionIds: [r.id] }));
      }
      const fiche = fiches[o];
      if (fiche?.hasUcLine && r.ucs.length > 0 && !r.ucs.some((uc) => fiche.ucs.includes(uc))) {
        out.push(finding('UC_HORS_FICHE', 'à examiner', `${at} : ${r.ucs.join(', ')} confié à ${o}, absent de la ligne UC de sa fiche.`, { owners: [o], functionIds: [r.id] }));
      }
      if (fiche?.patterns.length) {
        for (const p of r.paths.filter((x) => !fiche.patterns.some((fp) => globsOverlap(fp.pattern, x, files)))) {
          out.push(finding('FICHIER_HORS_ATTRIBUTION', 'à examiner', `${at} : \`${p}\` n'est pas dans les fichiers attribués à ${o}.`, { owners: [o], paths: [p], functionIds: [r.id] }));
        }
      }
    }
    if (r.owners.includes(COORD)) {
      for (const p of r.paths) {
        for (const [id, fiche] of Object.entries(fiches)) {
          if (known.get(id)?.state === 'clos') continue;
          if (fiche.patterns.some((fp) => globsOverlap(fp.pattern, p, files))) {
            out.push(finding('FICHIER_ATTRIBUE_AILLEURS', 'à examiner', `${at} : responsabilité de la coordination sur \`${p}\`, fichier attribué à ${id}.`, { owners: [COORD, id], paths: [p], functionIds: [r.id] }));
          }
        }
      }
    }
  }

  // Un même fichier principal cité par deux fonctions de responsables différents.
  const pathOwners = new Map();
  for (const r of registry.responsibilities) {
    for (const p of r.paths) {
      const list = pathOwners.get(p) ?? [];
      list.push(r);
      pathOwners.set(p, list);
    }
  }
  for (const [p, rows] of pathOwners) {
    const owners = [...new Set(rows.flatMap((r) => r.owners))];
    if (owners.length > 1) {
      out.push(finding('FICHIER_PARTAGE', 'à examiner', `\`${p}\` est cité par ${rows.map((r) => `${r.id} (${r.ownerCell || '—'})`).join(', ')}.`, { owners, paths: [p], functionIds: rows.map((r) => r.id) }));
    }
  }

  // Cas d'usage revendiqué par plusieurs fiches actives sans découpage au registre.
  const claims = new Map();
  for (const c of registry.chantiers.filter((x) => x.state !== 'clos')) {
    for (const uc of fiches[c.id]?.ucs ?? []) claims.set(uc, [...(claims.get(uc) ?? []), c.id]);
  }
  for (const [uc, ids] of claims) {
    if (ids.length < 2) continue;
    const split = ids.every((id) => registry.responsibilities.some((r) => r.ucs.includes(uc) && r.owners.includes(id)));
    if (!split) {
      out.push(finding('UC_PARTAGE', 'à examiner', `${uc} figure dans les fiches de ${ids.join(', ')} sans découpage au registre (une ligne par responsable).`, { owners: ids }));
    }
  }

  // Chevauchements connus : vocabulaire.
  for (const k of registry.known) {
    if (!KNOWN_STATES.includes(k.state)) {
      out.push(finding('REGISTRE_ETAT', 'bloquant', `Chevauchement connu ${k.id} : état « ${k.state} » hors vocabulaire (${KNOWN_STATES.join(', ')}).`, { owners: k.owners }));
    }
  }
  return out;
}

/**
 * Suivi : un responsable de `docs/STATUS.md`, ou un état « intégré » d'un tableau des chantiers (README des chantiers,
 * `docs/coordination/LIVRAISONS.md`…), contredit les fiches, le registre ou les branches.
 * `trackingDocs` : `[{ name, text }]` en plus de `readmeText`.
 */
export function checkTracking({ statusText, readmeText, trackingDocs = [], registry, fiches, ahead = {} }) {
  const out = [];
  const ids = new Set(registry.chantiers.map((c) => c.id));
  if (statusText) {
    const table = parseMarkdownTables(statusText).find((t) => hasColumns(t, ['uc', 'responsable']));
    for (const row of table?.rows ?? []) {
      const uc = parseUcList(cell(table, row, 'uc'))[0];
      if (!uc) continue;
      const owners = splitOwners(cell(table, row, 'responsable'));
      for (const o of owners) {
        if (o !== COORD && registry.chantiers.find((c) => c.id === o)?.state === 'clos') {
          out.push(finding('RESPONSABLE_CLOS_SUIVI', 'information', `STATUS.md ligne ${row.line} : ${uc} a pour responsable ${o}, chantier clos (responsable actuel : voir le registre).`, { owners: [o] }));
        }
        if (o === COORD || !ids.has(o) || !fiches[o]?.hasUcLine) continue;
        const inFiche = fiches[o].ucs.includes(uc);
        const inRegistry = registry.responsibilities.some((r) => r.ucs.includes(uc) && r.owners.includes(o));
        if (!inFiche && !inRegistry) {
          out.push(finding('STATUT_CONTRADICTOIRE', 'à examiner', `STATUS.md ligne ${row.line} : ${uc} attribué à ${o}, absent de la fiche ${o} et du registre.`, { owners: [o] }));
        }
      }
    }
  }
  const docs = [...(readmeText ? [{ name: 'README des chantiers', text: readmeText }] : []), ...trackingDocs.filter((d) => d.text)];
  for (const doc of docs) {
    const table = parseMarkdownTables(doc.text).find((t) => hasColumns(t, ['chantier', 'etat']));
    for (const row of table?.rows ?? []) {
      const id = ownerId(plain(cell(table, row, 'chantier')).split(/\s+[—–-]\s+/)[0]);
      const state = norm(plain(cell(table, row, 'etat')));
      const count = ahead[id] ?? 0;
      if (count > 0 && /\bintegre\b/.test(state) && !/non integre/.test(state)) {
        out.push(finding('STATUT_CONTRADICTOIRE', 'à examiner', `${doc.name} ligne ${row.line} : ${id} indiqué « intégré », mais sa branche porte ${count} commit(s) non intégré(s).`, { owners: [id] }));
      }
    }
  }
  for (const c of registry.chantiers) {
    if (c.state === 'clos' && (ahead[c.id] ?? 0) > 0) {
      out.push(finding('CLOS_NON_INTEGRE', 'à examiner', `Chantier ${c.id} clos au registre, mais ${ahead[c.id]} commit(s) de sa branche ne sont pas intégrés.`, { owners: [c.id] }));
    }
  }
  return out;
}

/* ------------------------------------------------------------------------------------ Branches (git) */

/** Nom réservé à l'assemblage local (`devin/preparation-…`) : jamais une branche de chantier (EC-63). */
export const isLocalAssemblyBranch = (name) => /^devin\/preparation(?:-|$)/.test(String(name ?? '').trim());

/**
 * Chantier auquel se rattache une branche de livraison locale `devin/*`, par convention de nommage (EC-63) :
 * `devin/chantier-<id>-…` ou `devin/<id>-…` pour le chantier `<id>` (`devin/chantier-k-collaboration-…`,
 * `devin/k-retrait-declencheurs`), `devin/ctrl-…` ou `devin/controle-…` pour CTRL, `devin/docs-…`,
 * `devin/coord-…` ou `devin/coordination-…` pour COORD. `ids` : identifiants du registre ; une lettre qui n'est
 * pas un chantier connu ne rattache pas (`devin/z-…` → `null`), pas plus qu'un mot commençant par une lettre de
 * chantier (`devin/multi-…` ≠ M). `null` aussi hors préfixe `devin/` et pour l'assemblage `devin/preparation-*`.
 */
export function localBranchChantier(name, ids) {
  const rest = /^devin\/(.+)$/.exec(String(name ?? '').trim())?.[1];
  if (!rest || isLocalAssemblyBranch(name)) return null;
  const known = new Set(ids.map((i) => String(i).toUpperCase()));
  if (/^(?:ctrl|controle)(?:-|$)/.test(rest) && known.has('CTRL')) return 'CTRL';
  if (/^(?:docs|coord|coordination)(?:-|$)/.test(rest) && known.has(COORD)) return COORD;
  const letter = /^chantier-([a-zA-Z])(?:-|$)/.exec(rest)?.[1] ?? /^([a-zA-Z])(?:-|$)/.exec(rest)?.[1];
  const id = letter?.toUpperCase();
  return id && known.has(id) ? id : null;
}

/**
 * Chemins touchés par une suite de commits, à partir de la sortie de `git log --no-merges --no-renames --format=
 * --name-status a..b` (commits les plus récents d'abord). Un chemin vaut `D` si son dernier changement est une
 * suppression, `A` s'il a été créé dans ces commits, `M` sinon. Un chemin **créé puis supprimé** dans ces mêmes commits
 * (premier changement `A`, dernier `D`, par exemple un fichier renommé avant l'intégration) porte `transient: true` ;
 * `splitTransients` décide ensuite avec la base commune (moment C MC88). Raisonner sur les commits propres à chaque côté
 * (et non sur un diff depuis UNE base commune) évite de compter deux fois un commit présent des deux côtés, par exemple
 * quand la coordination a intégré une partie d'une branche qui continue ensuite (fusions croisées).
 */
export function aggregateNameStatus(logOutput) {
  const seen = new Map();
  for (const line of String(logOutput ?? '').split('\n')) {
    const m = /^([ACDMRTUXB])[0-9]*\t(.+)$/.exec(line.trim());
    if (!m) continue;
    const [, status, path] = m;
    const entry = seen.get(path) ?? { newest: status, oldest: status, added: false };
    // Commits les plus récents d'abord : le dernier changement lu est le plus ancien.
    entry.oldest = status;
    if (status === 'A') entry.added = true;
    seen.set(path, entry);
  }
  return [...seen].map(([path, e]) => {
    const status = e.newest === 'D' ? 'D' : e.added ? 'A' : 'M';
    return e.oldest === 'A' && e.newest === 'D' ? { path, status, transient: true } : { path, status };
  });
}

/**
 * Chemins « transitoires » d'un côté (créés puis supprimés dans sa série, `aggregateNameStatus`) : absents de la base
 * commune, ils n'existent ni avant ni après la série et l'arbre fusionné ne les contient pas ; ils sont mis à part
 * (`transients`, constat d'information `CHEMIN_TRANSITOIRE`, constat de U au moment C MC88). Présents à la base commune
 * (par exemple créés aussi par l'assemblage, puis fusionnés dans la branche avant leur suppression), ils restent des
 * suppressions ordinaires (`D`), comptées par tous les contrôles (MC88-C-1).
 */
export function splitTransients(changed, existsAtBase) {
  const kept = [];
  const transients = [];
  for (const c of changed) {
    if (c.transient && !existsAtBase(c.path)) transients.push(c.path);
    else kept.push({ path: c.path, status: c.status });
  }
  return { changed: kept, transients };
}

/** Premier mot significatif d'un nom de fichier : `expression-editing.ts` → `expression`. */
export function nameStem(path) {
  const base = path.split('/').pop() ?? path;
  const word = base
    .replace(/\.(test|spec)\.[a-z]+$/, '')
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .split(/[-_.]/)[0];
  return word ?? '';
}

const IGNORED_SYMBOLS = new Set(['default', 'Props', 'State', 'meta', 'config', 'styles']);

/**
 * Noms déclarés par `export function|const|let|class|interface|type|enum NOM` dans un source TypeScript.
 * Les réexportations (`export * from`, `export { … }`) ne sont pas des déclarations.
 */
export function exportedNames(source) {
  const out = new Set();
  const re = /^export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+)?(?:abstract\s+)?(?:function\*?|const|let|var|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm;
  for (const m of String(source ?? '').matchAll(re)) out.add(m[1]);
  return out;
}

/**
 * Constats sur les branches, à partir de données préparées :
 * - `owners` : `[{ id, patterns }]` (fiches) ;
 * - `branches` : `[{ id, ref, mergeBase, ahead, changed: [{ status, path }], baseChanged: [{ status, path }],
 *   exports: Map(nom → Set(chemins)) }]` — `changed` = commits propres à la branche, `baseChanged` = commits de
 *   l'assemblage absents de la branche (voir `aggregateNameStatus`) ;
 * - `baseExports` : `Map(nom → Set(chemins))` de l'assemblage.
 */
export function detectBranchOverlaps({ owners, branches, baseExports = new Map() }) {
  const out = [];
  const patternsOf = new Map(owners.map((o) => [o.id, o.patterns]));
  const live = branches.filter((b) => b.ahead > 0);

  for (const b of live) {
    const mine = patternsOf.get(b.id) ?? [];
    const changed = b.changed.map((c) => c.path);
    const where = `${b.id} (${b.ref})`;

    if (mine.length) {
      for (const p of changed.filter((x) => !ownsPath(mine, x))) {
        out.push(finding('HORS_ATTRIBUTION', 'bloquant', `${where} modifie \`${p}\`, hors de ses fichiers attribués.`, { owners: [b.id], paths: [p] }));
      }
      for (const p of (b.transients ?? []).filter((x) => !ownsPath(mine, x))) {
        out.push(
          finding(
            'CHEMIN_TRANSITOIRE',
            'information',
            `${where} a créé puis supprimé \`${p}\` dans la même série, hors de ses fichiers attribués : absent de la base commune et de sa tête, l'arbre fusionné ne le contient pas (historique seulement).`,
            { owners: [b.id], paths: [p] },
          ),
        );
      }
    }

    const baseSet = new Map(b.baseChanged.map((c) => [c.path, c.status]));
    for (const c of b.changed) {
      if (!baseSet.has(c.path)) continue;
      const both = c.status === 'A' && baseSet.get(c.path) === 'A';
      out.push(
        finding(
          both ? 'AJOUT_DOUBLE' : 'MODIF_CONCURRENTE',
          isDoc(c.path) ? 'information' : 'bloquant',
          both
            ? `\`${c.path}\` créé à la fois par ${where} et par l'assemblage depuis ${b.mergeBase.slice(0, 7)}.`
            : `\`${c.path}\` modifié à la fois par ${where} et par l'assemblage depuis ${b.mergeBase.slice(0, 7)}.`,
          { owners: [b.id, COORD], paths: [c.path] },
        ),
      );
    }

    if (mine.length) {
      const touched = new Set(changed);
      for (const c of b.baseChanged) {
        if (touched.has(c.path) || !ownsPath(mine, c.path) || isDoc(c.path)) continue;
        out.push(finding('ATTRIBUE_MODIFIE_AILLEURS', 'à examiner', `\`${c.path}\` (attribué à ${b.id}) modifié par l'assemblage depuis ${b.mergeBase.slice(0, 7)}, pendant le chantier.`, { owners: [b.id, COORD], paths: [c.path] }));
      }
    }

    const addedHere = b.changed.filter((c) => c.status === 'A' && !/(^|\/)index\.[a-z]+$/.test(c.path));
    const addedThere = b.baseChanged.filter((c) => c.status === 'A');
    for (const a of addedHere) {
      const dir = a.path.slice(0, a.path.lastIndexOf('/') + 1);
      const stem = nameStem(a.path);
      if (stem.length < 4) continue;
      for (const o of addedThere) {
        if (o.path === a.path || !o.path.startsWith(dir) || o.path.slice(dir.length).includes('/')) continue;
        if (nameStem(o.path) !== stem) continue;
        out.push(finding('AJOUT_VOISIN', 'à examiner', `Fichiers voisins créés en parallèle : \`${a.path}\` (${b.id}) et \`${o.path}\` (assemblage) — même préfixe « ${stem} ».`, { owners: [b.id, COORD], paths: [a.path, o.path] }));
      }
    }

    // Déclarations dans l'arbre de la branche : celles de l'assemblage dans les fichiers que la branche n'a pas
    // modifiés, plus celles des fichiers modifiés par la branche. Seule une déclaration NOUVELLE est signalée (un
    // doublon déjà présent dans l'assemblage relève de detectBaseDuplicates).
    const touchedPaths = new Set(changed);
    const tree = new Map();
    const declare = (name, path) => tree.set(name, (tree.get(name) ?? new Set()).add(path));
    for (const [name, paths] of baseExports) for (const p of paths) if (!touchedPaths.has(p)) declare(name, p);
    for (const [name, paths] of b.exports ?? new Map()) for (const p of paths) declare(name, p);
    for (const [name, paths] of tree) {
      if (IGNORED_SYMBOLS.has(name) || name.length < 4 || paths.size < 2) continue;
      const fresh = [...(b.exports?.get(name) ?? [])].filter((p) => !baseExports.get(name)?.has(p));
      if (fresh.length === 0) continue;
      const others = [...paths].filter((p) => !fresh.includes(p));
      const list = (ps) => ps.map((p) => `\`${p}\``).join(', ');
      const message = others.length
        ? `\`${name}\` déclaré par ${b.id} dans ${list(fresh)} et aussi dans ${list(others)}.`
        : `\`${name}\` déclaré plusieurs fois par ${b.id} : ${list(fresh)}.`;
      out.push(finding('SYMBOLE_DOUBLE', 'à examiner', message, { owners: [b.id, COORD], paths: [...fresh, ...others] }));
    }
  }

  // Deux branches non intégrées.
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i];
      const b = live[j];
      const bPaths = new Map(b.changed.map((c) => [c.path, c.status]));
      for (const c of a.changed) {
        if (!bPaths.has(c.path)) continue;
        const both = c.status === 'A' && bPaths.get(c.path) === 'A';
        // Deux livraisons d'un même chantier sur des branches distinctes : la référence lève l'ambiguïté (EC-63).
        const sides = a.id === b.id ? `${a.id} (${a.ref}) et ${b.id} (${b.ref})` : `${a.id} et ${b.id}`;
        out.push(finding(both ? 'AJOUT_DOUBLE' : 'MODIF_CONCURRENTE', isDoc(c.path) ? 'information' : 'bloquant', `\`${c.path}\` ${both ? 'créé' : 'modifié'} par ${sides}, tous deux non intégrés.`, { owners: [...new Set([a.id, b.id])], paths: [c.path] }));
      }
      for (const [name, pathsA] of a.exports ?? new Map()) {
        if (IGNORED_SYMBOLS.has(name) || name.length < 4) continue;
        const pathsB = b.exports?.get(name);
        if (!pathsB) continue;
        const distinct = [...pathsB].filter((p) => !pathsA.has(p));
        if (distinct.length) {
          out.push(finding('SYMBOLE_DOUBLE', 'à examiner', `\`${name}\` déclaré par ${a.id} (${[...pathsA].map((p) => `\`${p}\``).join(', ')}) et par ${b.id} (${distinct.map((p) => `\`${p}\``).join(', ')}).`, { owners: [a.id, b.id], paths: [...pathsA, ...distinct] }));
        }
      }
    }
  }
  return out;
}

/** Conflits textuels d'une fusion à blanc de la branche sur l'assemblage (`git merge-tree`). */
export function mergeConflictFindings(branchId, ref, conflicted) {
  return conflicted.map((path) =>
    finding('CONFLIT_FUSION', 'bloquant', `Fusion à blanc de ${branchId} (${ref}) sur l'assemblage : conflit dans \`${path}\`.`, { owners: [branchId, COORD], paths: [path] }),
  );
}

/** Noms exportés déclarés dans plusieurs fichiers de l'assemblage. */
export function detectBaseDuplicates(baseExports) {
  const out = [];
  for (const [name, paths] of baseExports) {
    if (IGNORED_SYMBOLS.has(name) || name.length < 4 || paths.size < 2) continue;
    out.push(finding('SYMBOLE_DOUBLE_ASSEMBLAGE', 'à examiner', `\`${name}\` déclaré dans ${[...paths].map((p) => `\`${p}\``).join(', ')} (assemblage).`, { owners: [COORD], paths: [...paths] }));
  }
  return out;
}

/* ------------------------------------------------------------------------------ Connus, portée, verdict */

/**
 * Rapproche les constats des chevauchements connus du registre :
 * - « accepté » : le constat devient une information ;
 * - « à résoudre », « corrigé sur branche » : le constat reste, marqué connu (un signe encore détecté garde sa gravité) ;
 * - « résolu » : le constat est une régression (bloquant).
 * Chaque chevauchement connu non résolu est rappelé : bloquant s'il est « à résoudre », à examiner s'il est « corrigé
 * sur branche ».
 */
/**
 * Un chevauchement connu couvre-t-il un constat ? Codes de constat cités (s'il y en a), responsables communs, puis
 * fonction citée ou TOUS les chemins du constat couverts par les chemins de l'entrée (un constat qui touche aussi un
 * autre fichier n'est pas absorbé par une entrée voisine).
 */
export function knownCovers(entry, f, files = []) {
  if ((entry.codes ?? []).length > 0 && !entry.codes.includes(f.code)) return false;
  const sameOwners = entry.owners.length === 0 || f.owners.length === 0 || f.owners.some((o) => entry.owners.includes(o));
  if (!sameOwners) return false;
  if (f.functionIds.some((id) => entry.functionIds.includes(id))) return true;
  return f.paths.length > 0 && entry.paths.length > 0 && f.paths.every((fp) => entry.paths.some((kp) => globsOverlap(kp, fp, files)));
}

export function applyKnown(findings, known, files = []) {
  const matched = new Set();
  const out = findings.map((f) => {
    const k = known.find((entry) => knownCovers(entry, f, files));
    if (!k) return f;
    matched.add(k.id);
    if (k.state === 'accepté') return { ...f, severity: 'information', known: k.id };
    if (k.state === 'résolu') return { ...f, severity: 'bloquant', known: k.id, message: `Régression de ${k.id} (marqué résolu) : ${f.message}` };
    return { ...f, known: k.id };
  });
  for (const k of known) {
    if (k.state !== 'à résoudre' && k.state !== 'corrigé sur branche') continue;
    // « corrigé sur branche » : la revue confirme la correction sur la fusion à blanc, la coordination intègre puis
    // passe l'entrée à « résolu ». Ce n'est pas un blocage en soi (un signe encore détecté, lui, reste bloquant).
    const fixed = k.state === 'corrigé sur branche';
    out.push(
      finding(
        'CONNU_NON_RESOLU',
        fixed ? 'à examiner' : 'bloquant',
        `${k.id} — ${k.objet} : ${k.state}${fixed ? ' — correction à confirmer par la revue sur la fusion à blanc, puis « résolu » après intégration vérifiée' : ''}${matched.has(k.id) ? '' : ' (aucun signe automatique : vérification par la revue)'}. ${k.action}`.trim(),
        { owners: k.owners, paths: k.paths, functionIds: k.functionIds, known: k.id },
      ),
    );
  }
  return out;
}

/**
 * Contrôle ciblé sur un chantier : un chevauchement connu non résolu dont les chemins ne sont pas touchés par la
 * branche du chantier ne bloque pas SON intégration (« la partie concernée est bloquée, le reste avance ») ; il reste
 * listé « à examiner ». Sans chemins dans le registre, l'entrée reste bloquante (la revue conclut).
 */
export function relaxUntouched(findings, branch, files = []) {
  // `branch` : une branche, ou toutes les branches du chantier (livraisons locales multiples, EC-63).
  const list = Array.isArray(branch) ? branch : branch ? [branch] : [];
  if (list.length === 0) return findings;
  const touched = list.flatMap((b) => b.changed.map((c) => c.path));
  const label = list.length > 1 ? `les branches de ${list[0].id}` : `la branche de ${list[0].id}`;
  return findings.map((f) => {
    if (f.code !== 'CONNU_NON_RESOLU' || f.paths.length === 0) return f;
    const hit = f.paths.some((kp) => touched.some((p) => globsOverlap(kp, p, files)));
    return hit ? f : { ...f, severity: 'à examiner', message: `${f.message} — chemins non touchés par ${label} : n'en bloque pas l'intégration.` };
  });
}

/** Constats qui concernent un chantier (ou tous, sans portée). Les défauts de structure du registre restent. */
export function inScope(findings, scope) {
  if (!scope) return findings;
  return findings.filter((f) => f.owners.includes(scope) || f.code.startsWith('REGISTRE_'));
}

export function computeVerdict(findings, incomplete = []) {
  if (incomplete.length > 0) return VERDICTS.incomplete;
  if (findings.some((f) => f.severity === 'bloquant')) return VERDICTS.overlap;
  return VERDICTS.none;
}

export const exitCodeOf = (verdict) => (verdict === VERDICTS.none ? 0 : verdict === VERDICTS.overlap ? 1 : 2);

/** Rapport Markdown lisible, trié par gravité. */
export function renderReport({ verdict, findings, incomplete = [], notes = [], meta = {} }) {
  const lines = ['# Contrôle des chevauchements', ''];
  for (const [k, v] of Object.entries(meta)) lines.push(`- ${k} : ${v}`);
  if (Object.keys(meta).length) lines.push('');
  const groups = [
    ['Bloquants nouveaux', findings.filter((f) => f.severity === 'bloquant' && !f.known)],
    ['Bloquants déjà connus (registre)', findings.filter((f) => f.severity === 'bloquant' && f.known)],
    ['À examiner par la revue', findings.filter((f) => f.severity === 'à examiner')],
    ['Informations', findings.filter((f) => f.severity === 'information')],
  ];
  for (const [title, list] of groups) {
    lines.push(`## ${title} (${list.length})`, '');
    if (list.length === 0) lines.push('Aucun.', '');
    else {
      for (const f of list) lines.push(`- [${f.code}${f.known ? ` · ${f.known}` : ''}] ${f.message}`);
      lines.push('');
    }
  }
  if (incomplete.length) {
    lines.push('## Vérifications non exécutées', '');
    for (const i of incomplete) lines.push(`- ${i}`);
    lines.push('');
  }
  if (notes.length) {
    lines.push('## Notes', '');
    for (const n of notes) lines.push(`- ${n}`);
    lines.push('');
  }
  lines.push(
    '## Limites',
    '',
    "- Signes seulement : deux implémentations d'une même fonction sous des noms et des chemins différents ne sont pas détectées ; la revue du comportement et du code reste obligatoire (PROCEDURE.md).",
    '- Les fiches sont lues sur la branche du chantier si elle les a modifiées, sinon dans l’arbre de travail.',
    '',
    `**Verdict : ${verdict}**`,
    '',
  );
  return lines.join('\n');
}
