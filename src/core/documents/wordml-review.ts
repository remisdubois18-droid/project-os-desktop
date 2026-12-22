/** WordprocessingML : commentaires, révisions, en-têtes et pieds de page d'un document (D-288). Logique pure. */
import { PosError } from '../contracts/errors';
import { attr, decodeXml, elements, innerText, rootElement, walk, type XmlDocument, type XmlElement } from './xml';
import { NATIVE_REVIEW_LIMITS, type NativeComment, type NativeRevision, type NativeRunningPiece } from '../contracts/api/documents';
import { paragraphsOf } from './wordml-inspect';
import { paragraphTextWithControls } from './wordml-render';
import type { NativeBody } from './wordml-native';

/* ------------------------------------------------------------------ Annotations, en-têtes et pieds (D-288, tranche Doc-I, ajout) */

/** Éléments de révision suivie (WordprocessingML) et leur sorte ; tout autre `…Change` est une mise en forme modifiée. */
const REVISION_KINDS: Record<string, NativeRevision['kind']> = {
  'w:ins': 'insertion',
  'w:del': 'deletion',
  'w:moveFrom': 'moveFrom',
  'w:moveTo': 'moveTo',
  'w:cellIns': 'insertion',
  'w:cellDel': 'deletion',
  'w:cellMerge': 'format',
  'w:numberingChange': 'format',
};
const revisionKind = (name: string): NativeRevision['kind'] | undefined => (Object.hasOwn(REVISION_KINDS, name) ? REVISION_KINDS[name] : /^w:[A-Za-z]+Change$/.test(name) ? 'format' : undefined);

/** Vrai si l'élément porte une révision suivie, à n'importe quelle profondeur. */
export function hasRevision(e: XmlElement): boolean {
  let found = false;
  walk(e, (x) => {
    if (found) return false;
    if (revisionKind(x.name)) found = true;
    return found ? false : undefined;
  });
  return found;
}

const clip = (s: string, max: number) => (s.length > max ? `${s.slice(0, max)}…` : s);
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/**
 * Décode au plus `want` caractères d'un texte brut, en n'en examinant que les `look` premiers caractères bruts (comptés par l'appelant).
 * Une entité coupée en fin de préfixe est retirée, jamais décodée à moitié ; une entité plus longue que le préfixe (zéros en tête) rend
 * donc `''` : l'appelant a déjà compté les caractères examinés, rien n'est relu sans compte.
 */
function decodePrefix(raw: string, want: number, look: number): string {
  if (want <= 0 || look <= 0) return '';
  let head = raw.length > look ? raw.slice(0, look) : raw;
  const amp = head.lastIndexOf('&');
  if (head !== raw && amp > head.lastIndexOf(';')) head = head.slice(0, amp);
  const text = decodeXml(head);
  return text.length > want ? text.slice(0, want) : text;
}

/**
 * Relance 4 (R1) : texte d'un `w:t` (ou `w:delText`) décodé sur au plus `want` caractères, par la même règle que `plainText` : enfants et
 * caractères bruts examinés comptés (`want × 10` chacun). `cut` : il reste du texte non lu (l'appelant le dit par « … ») ; `work` :
 * travail fait (enfants et caractères bruts examinés). Sortie identique à `innerText` quand le texte tient dans `want`.
 */
export function boundedElementText(t: XmlElement, want: number): { text: string; cut: boolean; work: number } {
  let s = '';
  let nodes = want * 10;
  let raw = want * 10;
  let work = 0;
  let cut = false;
  for (const n of t.children) {
    if (s.length >= want || nodes <= 0 || raw <= 0) {
      cut = true;
      break;
    }
    nodes--;
    work++;
    if (n.type === 'text') {
      const look = Math.min(n.raw.length, (want - s.length) * 10, raw);
      raw -= look;
      work += look;
      if (look < n.raw.length) cut = true;
      s += decodePrefix(n.raw, want - s.length, look);
    } else if (n.type === 'raw' && n.raw.startsWith('<![CDATA[')) {
      const body = n.raw.slice(9, -3);
      const look = Math.min(body.length, want - s.length, raw);
      raw -= look;
      work += look;
      if (look < body.length) cut = true;
      s += body.slice(0, look);
    }
  }
  if (s.length > want) {
    s = s.slice(0, want);
    cut = true;
  }
  return { text: s, cut, work };
}

/**
 * Texte d'un élément : `w:t` (et `w:delText` si demandé), tabulations en espace, paragraphes séparés par une espace. Bornes (relances 1,
 * 2 et 3) : chaque nœud parcouru, enfants d'un `w:t` compris, compte dans un budget de `max × 10` nœuds ; chaque caractère brut examiné
 * compte dans un budget de `max × 10` caractères ; arrêt dès `max` caractères lus ou l'un des budgets épuisé. Coût borné par appel,
 * quelle que soit la taille de l'élément ; l'appelant mémorise le résultat par cible (`readDocxReview`).
 */
function plainText(e: XmlElement, deleted: boolean, max: number = NATIVE_REVIEW_LIMITS.text + 1, stats?: { work: number }): string {
  let s = '';
  // Relance 4 (R3) : travail fait (nœuds parcourus, caractères bruts examinés), compté pour l'essai seulement.
  const count = (n: number) => {
    if (stats) stats.work += n;
  };
  let budget = max * 10;
  let raw = max * 10;
  const spent = () => s.length >= max || budget < 0 || raw <= 0;
  const take = (t: XmlElement) => {
    for (const n of t.children) {
      if (s.length >= max || --budget < 0 || raw <= 0) return;
      count(1);
      if (n.type === 'text') {
        const look = Math.min(n.raw.length, (max - s.length) * 10, raw);
        raw -= look;
        count(look);
        s += decodePrefix(n.raw, max - s.length, look);
      } else if (n.type === 'raw' && n.raw.startsWith('<![CDATA[')) {
        const look = Math.min(n.raw.length, max - s.length + 12, raw);
        raw -= look;
        s += n.raw.slice(9, Math.min(n.raw.length - 3, 9 + max - s.length));
      }
    }
  };
  const visit = (x: XmlElement) => {
    for (const c of x.children) {
      if (spent() || --budget < 0) return;
      count(1);
      if (c.type !== 'element') continue;
      if (c.name === 'w:t' || (deleted && c.name === 'w:delText')) take(c);
      else if (c.name === 'w:tab') s += ' ';
      else if (c.name === 'w:instrText' || (!deleted && c.name === 'w:delText')) continue;
      else {
        visit(c);
        if (c.name === 'w:p' || c.name === 'w:tc') s += ' ';
      }
    }
  };
  visit(e);
  return s.length > max ? s.slice(0, max) : s;
}

/** Commentaires, révisions et nombre de ceux qui dépassent `NATIVE_REVIEW_LIMITS.items`. */
export interface DocxReview {
  comments: NativeComment[];
  revisions: NativeRevision[];
  omitted: { comments: number; revisions: number };
  /** Relance 3 : nombre de lectures du texte d'une cible (une cible lue une fois : la mémoire est une économie). Pour les essais. */
  textReads: number;
  /** Relance 4 (R3) : travail fait (nœuds parcourus et caractères bruts examinés par les lectures de texte). Pour les essais. */
  work: number;
}

/**
 * Commentaires de relecture (`comments` : partie `word/comments.xml`, ou `null`) et révisions suivies du corps, rattachés au rang
 * du bloc (`body.blocks`) qui les porte. Passage visé : texte entre `commentRangeStart` et `commentRangeEnd` (texte supprimé
 * compris, il reste visible dans Word) ; commentaire sans plage : passage vide, bloc du renvoi. Ordre : celui du document ; un
 * commentaire non rattaché au corps vient à la fin (bloc `null`). Fonction pure, bornée ; rien n'est écrit.
 */
export function readDocxReview(body: NativeBody, comments: XmlDocument | null): DocxReview {
  const revisions: NativeRevision[] = [];
  let omittedRevisions = 0;
  const firstBlock = new Map<string, number>();
  // Relances 2 à 4 : texte mémorisé par cible. C'est une économie, pas une borne : chaque lecture est bornée par `plainText` (relance 3) ;
  // la mémoire évite seulement de relire une cible visée par des milliers de révisions (2 000 `w:pPrChange` sur un paragraphe).
  let textReads = 0;
  const stats = { work: 0 };
  const memo = [new Map<XmlElement, string>(), new Map<XmlElement, string>()] as const;
  const textOf = (target: XmlElement, deleted: boolean): string => {
    const m = memo[deleted ? 1 : 0];
    let t = m.get(target);
    if (t === undefined) {
      textReads++;
      t = oneLine(plainText(target, deleted, undefined, stats));
      m.set(target, t);
    }
    return t;
  };
  // Relance 1 (R1, C1) : un seul tampon du texte du corps ; chaque plage n'en retient que ses rangs de début et de fin (coût linéaire,
  // quel que soit le nombre de plages ouvertes). Le passage est découpé à la fin, pour les seuls commentaires listés.
  const chunks: string[] = [];
  let length = 0;
  const rangeStart = new Map<string, number>();
  const rangeEnd = new Map<string, number>();
  // Relance 2 : le texte n'est retenu (et décodé) que pendant qu'une plage est ouverte ; les rangs sont pris dans ce seul tampon.
  let opened = 0;
  const append = (t: string) => {
    chunks.push(t);
    length += t.length;
  };
  const visit = (e: XmlElement, parent: XmlElement | null, grand: XmlElement | null, block: number | null) => {
    const kind = revisionKind(e.name);
    if (kind) {
      if (revisions.length >= NATIVE_REVIEW_LIMITS.items) omittedRevisions++;
      else {
        // Marque (propriétés d'un paragraphe, d'une ligne, d'une cellule) : le texte est celui de ce qu'elle marque, sauf la marque
        // de paragraphe insérée ou supprimée, sans texte propre. Mise en forme modifiée : texte de l'élément remis en forme.
        const mark = parent !== null && /Pr$/.test(parent.name);
        const target = kind === 'format' ? grand : mark && (parent!.name === 'w:trPr' || parent!.name === 'w:tcPr') ? grand : mark ? null : e;
        const text = target ? textOf(target, kind === 'deletion' || kind === 'moveFrom') : '';
        const date = attr(e, 'w:date');
        revisions.push({ kind, author: clip(attr(e, 'w:author') ?? '', NATIVE_REVIEW_LIMITS.name), date: date === undefined ? null : clip(date, NATIVE_REVIEW_LIMITS.name), text: clip(text, NATIVE_REVIEW_LIMITS.text), block });
      }
    }
    if (e.name === 'w:commentRangeStart' || e.name === 'w:commentReference') {
      const id = attr(e, 'w:id') ?? '';
      if (!firstBlock.has(id) && block !== null) firstBlock.set(id, block);
      if (e.name === 'w:commentRangeStart' && !rangeStart.has(id)) {
        rangeStart.set(id, length);
        opened++;
      }
    } else if (e.name === 'w:commentRangeEnd') {
      const id = attr(e, 'w:id') ?? '';
      if (rangeStart.has(id) && !rangeEnd.has(id)) {
        rangeEnd.set(id, length);
        opened--;
      }
    }
    else if (opened > 0 && (e.name === 'w:t' || e.name === 'w:delText')) {
      // Relance 4 (R1) : préfixe borné (un passage n'en garde que `passage × 4` caractères) ; « … » si le texte a été coupé.
      const read = boundedElementText(e, NATIVE_REVIEW_LIMITS.passage * 4);
      stats.work += read.work;
      append(read.cut ? `${read.text}…` : read.text);
    }
    else if (opened > 0 && e.name === 'w:tab') append(' ');
    // Contenu de remplacement (`mc:Fallback`) : même zone de texte écrite une seconde fois par Word ; lu une seule fois.
    for (const c of elements(e)) if (c.name !== 'mc:Fallback') visit(c, e, parent, block);
    if (opened > 0 && e.name === 'w:p') append(' ');
  };
  body.blocks.forEach((b, i) => {
    for (const n of b.nodes) if (n.type === 'element') visit(n, null, null, i);
  });
  for (const n of body.tail) if (n.type === 'element') visit(n, null, null, null);
  const bodyText = chunks.join('');
  const passageOf = (id: string) => {
    const from = rangeStart.get(id);
    if (from === undefined) return '';
    const to = Math.min(rangeEnd.get(id) ?? bodyText.length, from + NATIVE_REVIEW_LIMITS.passage * 4);
    return bodyText.slice(from, to);
  };

  const listed: NativeComment[] = [];
  let omittedComments = 0;
  if (comments) {
    const root = rootElement(comments);
    if (root.name === 'w:comments') {
      const all = elements(root, 'w:comment').map((c, order) => ({ c, order, id: attr(c, 'w:id') ?? '' }));
      const rank = (x: { id: string; order: number }) => firstBlock.get(x.id) ?? Number.MAX_SAFE_INTEGER;
      all.sort((a, b) => rank(a) - rank(b) || a.order - b.order);
      for (const { c, id } of all) {
        if (listed.length >= NATIVE_REVIEW_LIMITS.items) {
          omittedComments++;
          continue;
        }
        const text = paragraphsOf(c)
          .map((p) => paragraphTextWithControls(p).trim())
          .filter((t) => t !== '')
          .join('\n');
        const date = attr(c, 'w:date');
        listed.push({
          id: clip(id, NATIVE_REVIEW_LIMITS.name),
          author: clip(attr(c, 'w:author') ?? '', NATIVE_REVIEW_LIMITS.name),
          date: date === undefined ? null : clip(date, NATIVE_REVIEW_LIMITS.name),
          text: clip(text, NATIVE_REVIEW_LIMITS.text),
          passage: clip(oneLine(passageOf(id)), NATIVE_REVIEW_LIMITS.passage),
          block: firstBlock.get(id) ?? null,
        });
      }
    }
  }
  return { comments: listed, revisions, omitted: { comments: omittedComments, revisions: omittedRevisions }, textReads, work: stats.work };
}

/**
 * Identifiants de relation (`r:id`) de l'en-tête et du pied « par défaut » de la dernière section (propriétés de section du corps).
 * Les en-têtes « première page » et « pages paires » ne sont pas lus (limite dite).
 */
export function runningReferences(body: NativeBody): { header: string | null; footer: string | null } {
  const sect = [...body.tail].reverse().find((n): n is XmlElement => n.type === 'element' && n.name === 'w:sectPr');
  const pick = (name: string) => {
    if (!sect) return null;
    const ref = elements(sect, name).find((x) => (attr(x, 'w:type') ?? 'default') === 'default');
    return ref ? (attr(ref, 'r:id') ?? null) : null;
  };
  return { header: pick('w:headerReference'), footer: pick('w:footerReference') };
}

/** Vrai si une partie (en-tête, pied) porte une révision suivie : son texte imprimé ne serait pas fidèle (révision non acceptée). */
export function partHasRevision(doc: XmlDocument): boolean {
  return hasRevision(rootElement(doc));
}

/**
 * Bornes d'un en-tête ou d'un pied lu, égales à celles de l'impression (`PRINT_RUNNING_LIMITS`) : au-delà, texte coupé avec « … » (la
 * dernière ligne lue porte « … » s'il en reste) ; champs imbriqués au-delà de `fieldDepth` : partie refusée (`VALIDATION`).
 */
export const RUNNING_LIMITS = { lines: 5, chars: 200, fieldDepth: 32 } as const;

/**
 * Relance 2 (R2, A1) : poids d'un texte d'en-tête ou de pied, tel que l'impression le compte (une tabulation y devient quatre espaces ;
 * caractères en unités UTF-16, jamais moins que les points de code comptés par `cssString`). Règle unique, lecture et impression.
 */
export function runningTextWeight(t: string): number {
  let w = t.length;
  for (const ch of t) if (ch === '\t') w += 3;
  return w;
}

/** Préfixe de `t` de poids au plus `room` (`runningTextWeight`). */
function runningPrefix(t: string, room: number): string {
  let w = 0;
  let i = 0;
  for (; i < t.length; i++) {
    const c = t[i] === '\t' ? 4 : 1;
    if (w + c > room) break;
    w += c;
  }
  return t.slice(0, i);
}

/** Champ PAGE → numéro de la page ; NUMPAGES ou SECTIONPAGES → nombre de pages ; autre champ : son résultat en cache. */
function fieldPiece(instr: string): NativeRunningPiece | null {
  const code = instr.trim().split(/\s+/)[0]?.toUpperCase() ?? '';
  return code === 'PAGE' ? { kind: 'page' } : code === 'NUMPAGES' || code === 'SECTIONPAGES' ? { kind: 'pages' } : null;
}

/**
 * Lignes d'un en-tête ou d'un pied de page (`w:hdr`, `w:ftr`) : une par paragraphe non vide (tableaux compris), texte des valeurs
 * rendues (contrôles de contenu), champs de numéro de page lus comme tels (résultat en cache ignoré), autres champs par leur
 * résultat ; texte supprimé en révision, images et objets ignorés. Fonction pure, bornée en taille (`RUNNING_LIMITS`) et en coût
 * (relance 4 : chaque `w:t` décodé sur un préfixe borné, `boundedElementText`).
 */
export function readRunningText(doc: XmlDocument): NativeRunningPiece[][] {
  const root = rootElement(doc);
  if (root.name !== 'w:hdr' && root.name !== 'w:ftr') return [];
  const lines: NativeRunningPiece[][] = [];
  let more = false;
  for (const p of paragraphsOf(root)) {
    const line: NativeRunningPiece[] = [];
    // Caractères de la ligne : texte, plus un par numéro de page (une suite de champs reste bornée).
    let chars = 0;
    const text = (t: string, cut = false) => {
      if ((t === '' && !cut) || chars >= RUNNING_LIMITS.chars) return;
      const room = RUNNING_LIMITS.chars - chars;
      // Coupe dite par « … », comptée dans la borne (tabulation pour quatre) : la ligne tient dans `RUNNING_LIMITS.chars`, l'impression
      // ne la recoupe pas.
      const kept = cut || runningTextWeight(t) > room ? `${runningPrefix(t, room - 1)}…` : t;
      chars += runningTextWeight(kept);
      const last = line[line.length - 1];
      if (last && last.kind === 'text') last.text += kept;
      else line.push({ kind: 'text', text: kept });
    };
    const piece = (x: NativeRunningPiece) => {
      if (chars >= RUNNING_LIMITS.chars) return;
      chars += 1;
      line.push(x);
    };
    // Champs complexes : pile (instruction lue, résultat montré ou remplacé par un numéro). Relance 1 (R1, C3) : `hiding` compte les
    // champs qui cachent leur contenu (instruction en cours, ou numéro de page à la place du résultat), tenu à jour à chaque marque ;
    // profondeur bornée.
    const fields: { instr: string; phase: 'instr' | 'result'; piece: NativeRunningPiece | null }[] = [];
    let hiding = 0;
    const close = (f: (typeof fields)[number]) => {
      f.phase = 'result';
      f.piece = fieldPiece(f.instr);
      if (f.piece === null) hiding--;
      else if (hiding === 1) piece(f.piece);
    };
    const visit = (e: XmlElement) => {
      for (const c of elements(e)) {
        if (c.name === 'mc:Fallback' || c.name === 'w:pPr' || c.name === 'w:rPr' || c.name === 'w:sdtPr' || c.name === 'w:del' || c.name === 'w:moveFrom' || c.name === 'w:drawing' || c.name === 'w:pict' || c.name === 'w:object') continue;
        if (c.name === 'w:fldSimple') {
          const simple = fieldPiece(attr(c, 'w:instr') ?? '');
          if (simple) {
            if (hiding === 0) piece(simple);
          } else visit(c);
        } else if (c.name === 'w:fldChar') {
          const type = attr(c, 'w:fldCharType');
          if (type === 'begin') {
            if (fields.length >= RUNNING_LIMITS.fieldDepth) throw new PosError('VALIDATION', `champs imbriqués sur plus de ${RUNNING_LIMITS.fieldDepth} niveaux (fichier anormal ou fabriqué)`);
            fields.push({ instr: '', phase: 'instr', piece: null });
            hiding++;
          } else if (type === 'separate' || type === 'end') {
            const f = fields[fields.length - 1];
            if (f && f.phase === 'instr') close(f);
            if (type === 'end' && f) {
              fields.pop();
              if (f.piece !== null) hiding--;
            }
          }
        } else if (c.name === 'w:instrText') {
          const f = fields[fields.length - 1];
          if (f && f.phase === 'instr' && f.instr.length < 1000) f.instr += innerText(c);
        } else if (c.name === 'w:t') {
          if (hiding === 0 && chars < RUNNING_LIMITS.chars) {
            // Relance 4 (R1) : préfixe borné (de quoi remplir la ligne, plus un pour savoir s'il faut couper) ; « … » si coupé.
            const read = boundedElementText(c, RUNNING_LIMITS.chars - chars + 1);
            text(read.text, read.cut);
          }
        } else if (c.name === 'w:br' || c.name === 'w:cr') {
          if (hiding === 0) text(' ');
        } else if (c.name === 'w:tab' || c.name === 'w:ptab') {
          if (hiding === 0) text('\t');
        } else if (c.name === 'w:p' || c.name === 'w:tbl') continue;
        else visit(c);
      }
    };
    visit(p);
    if (!line.some((x) => x.kind !== 'text' || x.text.trim() !== '')) continue;
    if (lines.length >= RUNNING_LIMITS.lines) {
      more = true;
      break;
    }
    lines.push(line);
  }
  // Lignes au-delà de la borne : la dernière ligne lue le dit par « … » (jamais une coupe muette).
  // Relance 2 (R2, A2) : la place du repère « … » (deux caractères) est réservée dans la borne de la ligne.
  const last = lines[lines.length - 1];
  if (more && last) {
    const weight = () => last.reduce((n, x) => n + (x.kind === 'text' ? runningTextWeight(x.text) : 1), 0);
    while (last.length > 0 && weight() + 2 > RUNNING_LIMITS.chars) {
      const end = last[last.length - 1]!;
      const over = weight() + 2 - RUNNING_LIMITS.chars;
      if (end.kind === 'text' && runningTextWeight(end.text) > over) end.text = runningPrefix(end.text, runningTextWeight(end.text) - over);
      else last.pop();
    }
    const end = last[last.length - 1];
    if (end && end.kind === 'text') end.text = `${end.text} …`;
    else last.push({ kind: 'text', text: ' …' });
  }
  return lines;
}
