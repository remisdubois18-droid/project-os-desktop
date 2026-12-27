/**
 * Écrivain de présentation minimal (BAO-7, étape 4 ; Question 3 de la fiche, proposition appliquée en attendant) : un paquet
 * PowerPoint neutre **généré par le produit**, sans modèle importé. Diapositives de titre, de texte à puces et de tableau ;
 * polices du système (Arial) ; aucun lien externe, aucune macro, aucune métadonnée (`docProps` absent), aucun
 * repère FMT-PPTX (la présentation n'est pas remplie depuis un modèle : rien à relire). Logique pure.
 * Tranche deck-doc-g (D-288, vague 9) : un caractère de repère venu d'une donnée (valeur collée depuis une présentation
 * repérée) est retiré de tout texte écrit (`clip`) ; sinon l'éditeur Doc-G verrouillerait ce paragraphe (« valeur repérée »),
 * alors qu'un diaporama produit par Project OS se corrige comme un fichier reçu simple. Ces caractères sont invisibles :
 * rien ne change à l'écran ni dans PowerPoint.
 *
 * Briques du mandat D-288, tranche B-2 (L2bis-B3, B4 à B6, B8 à B10) :
 * - `kpi` : une valeur, son unité, **sa date de mesure** (jamais sans date : « date de mesure à compléter » si elle manque) et
 *   sa source ;
 * - `image` : graphique, frise, photo ou schéma, en PNG ou JPEG **ré-encodé par la fenêtre** (règle unique du tableau blanc,
 *   `inspectWhiteboardImage` au stade `stored` : type jugé par les octets, dimensions bornées, aucune métadonnée), écrit en
 *   `p:pic` et partie `ppt/media/` ; une image refusée arrête tout (rien n'est produit) ;
 * - `decision` : décisions reliées à leur objet (référence, intitulé, statut, date, décideur), relues par l'appelant au
 *   moment de l'export ;
 * - `notes` (toute diapositive) : notes d'orateur en partie `notesSlide` (avec masque des notes et son thème), lues par
 *   `slideNotes` comme celles d'un PPTX reçu ; jamais sur la diapositive (D-42).
 * Un diaporama sans notes ni image garde le paquet d'avant (mêmes parties, mêmes textes), sauf la forme du titre des diapositives,
 * le masque et la mise en page, changés par la tranche b3-notes (espace réservé « titre », ci-dessous).
 *
 * Tranche b3-notes (D-288, vague 10) :
 * - le titre de chaque diapositive est un **espace réservé « titre »** (`p:ph type="title"`), déclaré par le masque et par la
 *   mise en page (« Titre seul ») : PowerPoint, le mode plan, le vérificateur d'accessibilité et l'éditeur Doc-G le reconnaissent
 *   comme titre (seul changement d'un diaporama sans option, voulu par la consigne) ;
 * - `milestones` : frise des jalons (L2bis-B5) dessinée **en formes natives** (ligne, losanges, textes), modifiable et lue par un
 *   lecteur d'écran comme du texte ; jalon atteint : losange plein, prévu : losange vide, l'état est aussi écrit ; au plus
 *   `DECK_MILESTONES_PER_SLIDE` jalons par diapositive, la suite sur la suivante.
 *
 * Paquet : types de contenu, relations, `ppt/presentation.xml`, un masque, une mise en page « Titre seul » (`titleOnly`), `ppt/theme/theme1.xml`
 * (référencé par le masque et la présentation : sans thème, PowerPoint refuse le fichier), une partie par diapositive. Les
 * textes passent par `escapeXml` (caractères interdits retirés, `&`, `<`, `>`, `"` échappés). Une liste trop longue pour
 * une diapositive continue sur la suivante (« (suite) »).
 */
import { PosError } from '../contracts/errors';
import { inspectWhiteboardImage, WHITEBOARD_IMAGE_LIMITS } from '../diagrams/whiteboard-image';
import { formatDateFr } from '../domain/dates';
import { stripMarkers } from '../documents/pptx-divergence';
import { INK_DARK, inkOn } from '../documents/ink';
import { escapeXml } from '../documents/xml';

/** Décision reliée à son objet (L2bis-B9) : valeurs relues au moment de l'export, jamais saisies à part. */
export interface DeckDecision {
  /** Identifiant de l'objet du projet (lien gardé pour un diaporama enregistré). */
  id: string;
  ref: string;
  label: string;
  /** Statut du flux de l'objet ; `null` : inconnu. */
  status: string | null;
  /** Date utile de l'objet (date de décision ou échéance), AAAA-MM-JJ ; `null` : absente. */
  date: string | null;
  decider: string | null;
}

/** Notes d'orateur (L2bis-B10) : facultatives sur toute diapositive ; une ligne par paragraphe. */
interface Notes {
  notes?: string | undefined;
}

export type DeckSlide = Notes &
  (
    | { kind: 'title'; title: string; subtitle?: string | undefined }
    /** `picture` (D-676) : image à droite du texte. */
    | { kind: 'bullets'; title: string; items: readonly string[]; empty?: string | undefined; picture?: DeckPicture | undefined }
    | { kind: 'table'; title: string; columns: readonly string[]; rows: readonly (readonly string[])[]; empty?: string | undefined }
    /** KPI daté (L2bis-B3) : `measuredOn` AAAA-MM-JJ, `null` si inconnue (dit sur la diapositive). */
    | { kind: 'kpi'; title: string; value: string; unit?: string | undefined; detail?: string | undefined; measuredOn: string | null; source: string }
    /** Chiffre clé d'un modèle (D-623) : la valeur est une donnée à remplir, sa date vient du projet. */
    | { kind: 'figure'; title: string; value: string; detail?: string | undefined }
    /** Image (L2bis-B4, B5, B6, B8) : octets PNG ou JPEG ré-encodés ; `alt` : texte de remplacement (lecteur d'écran). */
    | { kind: 'image'; title: string; /** Absente : à choisir plus tard (modèle, D-676). */ image?: Uint8Array | undefined; alt: string; caption?: string | undefined }
    /**
     * Décisions reliées (L2bis-B9). `more` : ligne visible écrite après la dernière décision quand l'appelant a borné la liste
     * (« … », puis ce texte), une seule fois, sur la dernière diapositive de la suite.
     */
    | { kind: 'decision'; title: string; decisions: readonly DeckDecision[]; empty?: string | undefined; more?: string | undefined }
    /**
     * Frise des jalons (L2bis-B5), dans l'ordre chronologique. `note` : ligne écrite sous la frise (jalons sans date, liste
     * bornée), sur la dernière diapositive de la suite ; `empty` : phrase dite s'il n'y a aucun jalon.
     */
    | { kind: 'milestones'; title: string; milestones: readonly DeckMilestone[]; empty?: string | undefined; note?: string | undefined }
  );

/** Image posée sur une diapositive ou logo : octets PNG ou JPEG ré-encodés, texte de remplacement. */
export interface DeckPicture {
  image: Uint8Array;
  alt: string;
}

/** Jalon d'une frise : référence, intitulé, date (AAAA-MM-JJ), atteint ou prévu. */
export interface DeckMilestone {
  ref: string;
  label: string;
  date: string;
  reached: boolean;
}

export interface DeckPart {
  name: string;
  text: string;
}

/** Partie binaire du paquet (image). */
export interface DeckMediaPart {
  name: string;
  bytes: Uint8Array;
}

/** Puces par diapositive, lignes de tableau par diapositive : au-delà, la suite passe sur une diapositive suivante. */
export const DECK_BULLETS_PER_SLIDE = 10;
export const DECK_ROWS_PER_SLIDE = 10;
/** Jalons par diapositive de frise : au-delà, la suite passe sur une diapositive suivante. */
export const DECK_MILESTONES_PER_SLIDE = 8;
/** États écrits d'un jalon de la frise (la forme du losange le montre aussi). */
export const DECK_MILESTONE_STATES = { reached: 'Atteint', planned: 'Prévu' } as const;
/** Nombre maximal de diapositives d'un paquet (borne de sûreté, très au-delà d'un dossier de comité). */
export const DECK_MAX_SLIDES = 200;
/** Longueur maximale d'un texte de diapositive (coupé au-delà, avec « … »). */
export const DECK_TEXT_MAX = 1000;
/** Paragraphes de notes d'orateur au plus par diapositive (au-delà : « … »). */
export const DECK_NOTES_LINES_MAX = 60;
/** Images au plus dans un diaporama : borne du tableau blanc, reprise (une seule règle). */
export const DECK_IMAGES_MAX = WHITEBOARD_IMAGE_LIMITS.images;
/** Colonnes d'une diapositive « décision ». */
export const DECK_DECISION_COLUMNS = ['Réf.', 'Intitulé', 'Statut', 'Date', 'Décideur'] as const;
/** Ce qui manque à une décision ou à un KPI : dit, jamais inventé. */
const MISSING = 'à compléter';

const NS_A = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_P = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const NS_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const CT = 'application/vnd.openxmlformats-officedocument';
/** Aspect d'un modèle composé dans Project OS (D-623) : titres, trait et en-têtes de tableau prennent la couleur principale du thème. */
export interface DeckLook {
  /** Six chiffres hexadécimaux. */
  accent: string;
  /** Logo (D-676) : en grand sur les pages de titre, en bas à gauche des autres, par le masque : PowerPoint l'y change une seule fois. */
  logo?: DeckPicture | undefined;
  /** D-692, charte de l'espace. Seconde couleur du thème, celle des traits. */
  second?: string | undefined;
  /** Polices du thème : titres, puis texte. */
  fonts?: { title: string; text: string } | undefined;
  /** Texte au bas de chaque diapositive, sauf les pages de titre ; dans le masque. */
  footer?: string | undefined;
}
type Ink = 'accent1' | 'accent2' | 'lt1' | 'dk2';
/** Encre d'un texte posé sur la couleur principale. */
const inkOnAccent = (look: DeckLook): Ink => (inkOn(look.accent) === INK_DARK ? 'dk2' : 'lt1');

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const FONT = 'Arial';
/** Diapositive 16:9 (EMU). */
const W = 12192000;
const H = 6858000;
const MARGIN = 457200;

/** Repères FMT-PPTX (entiers ou abîmés) retirés par la règle unique (`stripMarkers`) : jamais écrits par l'écrivain du produit. */
const clip = (t: string) => {
  const one = stripMarkers(t).replace(/\s+/g, ' ').trim();
  return one.length > DECK_TEXT_MAX ? `${one.slice(0, DECK_TEXT_MAX - 1)}…` : one;
};
const fillOf = (ink: Ink) => `<a:solidFill><a:schemeClr val="${ink}"/></a:solidFill>`;
const rPr = (size: number, bold = false, ink?: Ink) => `<a:rPr lang="fr-FR" sz="${size}"${bold ? ' b="1"' : ''} dirty="0">${ink ? fillOf(ink) : ''}<a:latin typeface="${FONT}"/><a:cs typeface="${FONT}"/></a:rPr>`;
const run = (text: string, size: number, bold = false, ink?: Ink) => `<a:r>${rPr(size, bold, ink)}<a:t>${escapeXml(clip(text))}</a:t></a:r>`;
const para = (text: string, size: number, opts: { bold?: boolean; bullet?: boolean; ink?: Ink | undefined } = {}) =>
  `<a:p>${opts.bullet ? `<a:pPr marL="342900" indent="-342900"><a:buFont typeface="${FONT}"/><a:buChar char="•"/></a:pPr>` : ''}${run(text, size, opts.bold, opts.ink)}</a:p>`;

function textBox(id: number, name: string, x: number, y: number, cx: number, cy: number, paragraphs: string): string {
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square" rtlCol="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paragraphs}</p:txBody></p:sp>`
  );
}

const line = (side: string) => `<a:${side} w="6350"><a:solidFill><a:srgbClr val="808080"/></a:solidFill></a:${side}>`;
const BORDERS = ['lnL', 'lnR', 'lnT', 'lnB'].map(line).join('');

function table(id: number, columns: readonly string[], rows: readonly (readonly string[])[], y: number, look?: DeckLook): string {
  const n = Math.max(1, columns.length);
  const width = W - 2 * MARGIN;
  const col = Math.floor(width / n);
  const rowH = 370840;
  const cell = (t: string, bold: boolean) => `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${para(t, 1400, { bold, ink: look && bold ? inkOnAccent(look) : undefined })}</a:txBody><a:tcPr>${BORDERS}${look && bold ? fillOf('accent1') : ''}</a:tcPr></a:tc>`;
  const tr = (cells: readonly string[], bold: boolean) => `<a:tr h="${rowH}">${Array.from({ length: n }, (_, i) => cell(cells[i] ?? '', bold)).join('')}</a:tr>`;
  return (
    `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Tableau"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>` +
    `<p:xfrm><a:off x="${MARGIN}" y="${y}"/><a:ext cx="${col * n}" cy="${rowH * (rows.length + 1)}"/></p:xfrm>` +
    `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1"/>` +
    `<a:tblGrid>${Array.from({ length: n }, () => `<a:gridCol w="${col}"/>`).join('')}</a:tblGrid>` +
    tr(columns, true) +
    rows.map((r) => tr(r, false)).join('') +
    `</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`
  );
}

const GROUP = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>`;
/** Numéro de la diapositive, tenu à jour par PowerPoint. */
const pageNumber = (n: number) =>
  textBox(10, 'Numéro de la diapositive', W - MARGIN - 914400, H - 411480, 914400, 320040, `<a:p><a:pPr algn="r"/><a:fld id="{5B0B2A5E-7C1D-4E0B-9C57-6F1D0E3A2B11}" type="slidenum">${rPr(1200)}<a:t>${n}</a:t></a:fld></a:p>`);
/** Pied de page, entre le logo et le numéro. */
const footerBox = (text: string) => textBox(12, 'Pied de page', 2926080, H - 411480, W - 2 * 2926080, 320040, para(text, 1000).replace('<a:p>', '<a:p><a:pPr algn="ctr"/>'));
/** `alone` : la diapositive ne montre ni le logo ni le pied du masque. */
const slideXml = (shapes: string, alone = false) =>
  `${HEAD}<p:sld xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"${alone ? ' showMasterSp="0"' : ''}><p:cSld><p:spTree>${GROUP}${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;

const TITLE_Y = 365760;
const TITLE_H = 914400;
const BODY_Y = TITLE_Y + TITLE_H + 91440;
const BODY_H = H - BODY_Y - MARGIN;
/**
 * Titre d'une diapositive : espace réservé « titre » (tranche b3-notes), à la place et dans la mise en forme de l'ancienne zone de
 * texte (position, police, taille et graisse écrites sur la diapositive : rien ne dépend du masque pour l'apparence).
 */
function titleShape(x: number, y: number, cx: number, cy: number, paragraph: string): string {
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Titre"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>` +
    `<p:txBody><a:bodyPr wrap="square" rtlCol="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paragraph}</p:txBody></p:sp>`
  );
}
/** Trait de couleur sous un titre (`DeckLook`). */
const rule = (y: number, cx: number, look: DeckLook) =>
  `<p:sp><p:nvSpPr><p:cNvPr id="9" name="Trait"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${MARGIN}" y="${y}"/><a:ext cx="${cx}" cy="45720"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fillOf(look.second ? 'accent2' : 'accent1')}<a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
const heading = (title: string, look?: DeckLook) => titleShape(MARGIN, TITLE_Y, W - 2 * MARGIN, TITLE_H, para(title, 2800, { bold: true, ink: look ? 'accent1' : undefined })) + (look ? rule(TITLE_Y + TITLE_H - 45720, W - 2 * MARGIN, look) : '');

/** Date de mesure dite sur la tuile : « Arrêté au JJ/MM/AAAA », ou ce qui manque. */
export function kpiDateLine(measuredOn: string | null): string {
  const fr = formatDateFr(measuredOn);
  return fr ? `Arrêté au ${fr}` : `Date de mesure : ${MISSING}`;
}

/** Ligne d'une décision dans le tableau (colonnes `DECK_DECISION_COLUMNS`). */
export function decisionRow(d: DeckDecision): string[] {
  return [d.ref, d.label, d.status?.trim() ? d.status : MISSING, formatDateFr(d.date) || MISSING, d.decider?.trim() ? d.decider : MISSING];
}

const CAPTION_H = 548640;
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const bodyBox = (withCaption: boolean): Box => ({ x: MARGIN, y: BODY_Y, w: W - 2 * MARGIN, h: BODY_H - (withCaption ? CAPTION_H : 0) });
/** Texte et image côte à côte : le texte prend la place à gauche. */
const TEXT_W = Math.floor((W - 2 * MARGIN) * 0.56);
const SIDE: Box = { x: MARGIN + TEXT_W + 228600, y: BODY_Y + 91440, w: W - 2 * MARGIN - TEXT_W - 228600, h: BODY_H - 91440 };
const LOGO_SMALL: Box = { x: MARGIN, y: H - 434340, w: 2286000, h: 365760 };
const LOGO_LARGE: Box = { x: MARGIN, y: MARGIN, w: 4572000, h: 1143000 };

/** Image placée dans une zone, proportions gardées, centrée ; `left` : contre le bord gauche. */
function picture(id: number, relId: string, img: { width: number; height: number }, alt: string, box: Box, name = 'Image', left = false): string {
  const scale = Math.min(box.w / img.width, box.h / img.height);
  const cx = Math.max(1, Math.floor(img.width * scale));
  const cy = Math.max(1, Math.floor(img.height * scale));
  const x = box.x + (left ? 0 : Math.floor((box.w - cx) / 2));
  const y = box.y + Math.floor((box.h - cy) / 2);
  return (
    `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${name}" descr="${escapeXml(clip(alt))}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>` +
    `<p:blipFill><a:blip r:embed="${relId}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>` +
    `<p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`
  );
}

/** Image d'une diapositive, contrôlée : relation et dimensions. */
interface PlacedImage {
  relId: string;
  width: number;
  height: number;
}

function slideShapes(s: DeckSlide, img: PlacedImage | null, look?: DeckLook): string {
  switch (s.kind) {
    case 'title':
      return (
        titleShape(MARGIN, Math.floor(H / 3), W - 2 * MARGIN, 1371600, para(s.title, 4000, { bold: true, ink: look ? 'accent1' : undefined })) +
        (look ? rule(Math.floor(H / 3) + 1394460, 1828800, look) : '') +
        (s.subtitle ? textBox(3, 'Sous-titre', MARGIN, Math.floor(H / 3) + 1463040, W - 2 * MARGIN, 914400, para(s.subtitle, 2000)) : '')
      );
    case 'bullets':
      return heading(s.title, look) + (img && s.picture ? picture(4, img.relId, img, s.picture.alt, SIDE) : '') + textBox(3, 'Texte', MARGIN, BODY_Y, img ? TEXT_W : W - 2 * MARGIN, BODY_H, s.items.length ? s.items.map((i) => para(i, look && s.items.length <= 6 ? 2400 : 1800, { bullet: true })).join('') : para(s.empty ?? '', 1800));
    case 'table':
      return heading(s.title, look) + (s.rows.length ? table(3, s.columns, s.rows, BODY_Y, look) : textBox(3, 'Texte', MARGIN, BODY_Y, W - 2 * MARGIN, BODY_H, para(s.empty ?? '', 1800)));
    case 'decision': {
      const rows = [...s.decisions.map(decisionRow), ...(s.more?.trim() ? [['…', s.more, '', '', '']] : [])];
      return heading(s.title, look) + (rows.length ? table(3, DECK_DECISION_COLUMNS, rows, BODY_Y) : textBox(3, 'Texte', MARGIN, BODY_Y, W - 2 * MARGIN, BODY_H, para(s.empty ?? '', 1800)));
    }
    case 'kpi': {
      const value = s.value.trim() ? s.value : MISSING;
      const unit = s.unit?.trim() ? ` ${s.unit.trim()}` : '';
      const lines = [para(`${value}${unit}`, 6000, { bold: true }), ...(s.detail?.trim() ? [para(s.detail, 2000)] : []), para(kpiDateLine(s.measuredOn), 2000, { bold: true }), para(`Source : ${s.source.trim() || MISSING}`, 1400)];
      return heading(s.title, look) + textBox(3, 'Indicateur', MARGIN, BODY_Y, W - 2 * MARGIN, BODY_H, lines.join(''));
    }
    case 'figure':
      return heading(s.title, look) + textBox(3, 'Chiffre clé', MARGIN, BODY_Y, W - 2 * MARGIN, BODY_H, para(s.value, 6000, { bold: true, ink: look ? 'accent1' : undefined }) + (s.detail?.trim() ? para(s.detail, 2000) : ''));
    case 'milestones':
      return heading(s.title, look) + frise(s);
    case 'image': {
      const caption = s.caption?.trim() ? s.caption : '';
      return (
        heading(s.title, look) +
        (img ? picture(3, img.relId, img, s.alt, bodyBox(!!caption)) : '') +
        (caption ? textBox(4, 'Légende', MARGIN, BODY_Y + BODY_H - CAPTION_H, W - 2 * MARGIN, CAPTION_H, para(caption, 1400)) : '')
      );
    }
  }
}

/**
 * Frise des jalons en formes natives : une ligne horizontale, un losange par jalon à intervalles égaux (ordre chronologique, la
 * date est écrite : l'écart réel entre deux dates n'est pas dessiné), date au-dessus, référence et intitulé puis état en dessous.
 */
function frise(s: { milestones: readonly DeckMilestone[]; empty?: string | undefined; note?: string | undefined }): string {
  if (s.milestones.length === 0) return textBox(3, 'Texte', MARGIN, BODY_Y, W - 2 * MARGIN, BODY_H, para(s.empty ?? '', 1800));
  const lineY = BODY_Y + Math.floor(BODY_H / 3);
  const n = s.milestones.length;
  const slot = Math.floor((W - 2 * MARGIN) / n);
  const d = 228600;
  const shapes: string[] = [
    `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="3" name="Ligne de la frise"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr><a:xfrm><a:off x="${MARGIN}" y="${lineY}"/><a:ext cx="${W - 2 * MARGIN}" cy="0"/></a:xfrm><a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="19050"><a:solidFill><a:srgbClr val="808080"/></a:solidFill></a:ln></p:spPr></p:cxnSp>`,
  ];
  let id = 4;
  s.milestones.forEach((m, i) => {
    const cx = MARGIN + slot * i + Math.floor(slot / 2);
    const fill = m.reached ? '<a:solidFill><a:schemeClr val="accent1"/></a:solidFill>' : '<a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill>';
    const state = m.reached ? DECK_MILESTONE_STATES.reached : DECK_MILESTONE_STATES.planned;
    shapes.push(
      `<p:sp><p:nvSpPr><p:cNvPr id="${id++}" name="Jalon ${i + 1}" descr="${escapeXml(clip(`${state} : ${m.ref ? `${m.ref} — ` : ''}${m.label}, ${formatDateFr(m.date)}`))}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>` +
        `<p:spPr><a:xfrm><a:off x="${cx - d / 2}" y="${lineY - d / 2}"/><a:ext cx="${d}" cy="${d}"/></a:xfrm><a:prstGeom prst="diamond"><a:avLst/></a:prstGeom>${fill}<a:ln w="19050"><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></a:ln></p:spPr></p:sp>`,
      textBox(id++, `Date du jalon ${i + 1}`, cx - Math.floor(slot / 2), lineY - d - 411480, slot, 365760, para(formatDateFr(m.date), 1400, { bold: true }).replace('<a:p>', '<a:p><a:pPr algn="ctr"/>')),
      textBox(
        id++,
        `Texte du jalon ${i + 1}`,
        cx - Math.floor(slot / 2),
        lineY + d,
        slot,
        BODY_H - (lineY + d - BODY_Y) - 365760,
        [para(`${m.ref ? `${m.ref} — ` : ''}${m.label}`, 1200), para(state, 1100)].map((p) => p.replace('<a:p>', '<a:p><a:pPr algn="ctr"/>')).join(''),
      ),
    );
  });
  if (s.note?.trim()) shapes.push(textBox(id, 'Note de la frise', MARGIN, BODY_Y + BODY_H - 365760, W - 2 * MARGIN, 365760, para(s.note, 1200)));
  return shapes.join('');
}

/** Une liste longue est partagée en diapositives successives (« (suite) ») ; jamais une diapositive qui déborde. */
export function paginateDeck(slides: readonly DeckSlide[]): DeckSlide[] {
  const out: DeckSlide[] = [];
  for (const s of slides) {
    if (s.kind === 'bullets' && s.items.length > DECK_BULLETS_PER_SLIDE) {
      for (let i = 0; i < s.items.length; i += DECK_BULLETS_PER_SLIDE) out.push({ ...s, title: i === 0 ? s.title : `${s.title} (suite)`, items: s.items.slice(i, i + DECK_BULLETS_PER_SLIDE) });
    } else if (s.kind === 'table' && s.rows.length > DECK_ROWS_PER_SLIDE) {
      for (let i = 0; i < s.rows.length; i += DECK_ROWS_PER_SLIDE) out.push({ ...s, title: i === 0 ? s.title : `${s.title} (suite)`, rows: s.rows.slice(i, i + DECK_ROWS_PER_SLIDE) });
    } else if (s.kind === 'decision' && s.decisions.length > DECK_ROWS_PER_SLIDE) {
      // La ligne « … » de la borne (`more`) n'est écrite qu'après la dernière décision.
      for (let i = 0; i < s.decisions.length; i += DECK_ROWS_PER_SLIDE) {
        const last = i + DECK_ROWS_PER_SLIDE >= s.decisions.length;
        out.push({ ...s, title: i === 0 ? s.title : `${s.title} (suite)`, decisions: s.decisions.slice(i, i + DECK_ROWS_PER_SLIDE), more: last ? s.more : undefined });
      }
    } else if (s.kind === 'milestones' && s.milestones.length > DECK_MILESTONES_PER_SLIDE) {
      for (let i = 0; i < s.milestones.length; i += DECK_MILESTONES_PER_SLIDE) {
        const last = i + DECK_MILESTONES_PER_SLIDE >= s.milestones.length;
        out.push({ ...s, title: i === 0 ? s.title : `${s.title} (suite)`, milestones: s.milestones.slice(i, i + DECK_MILESTONES_PER_SLIDE), note: last ? s.note : undefined });
      }
    } else out.push(s);
  }
  return out.slice(0, DECK_MAX_SLIDES);
}

const rels = (items: { id: string; type: string; target: string }[]) =>
  `${HEAD}<Relationships xmlns="${NS_REL}">${items.map((r) => `<Relationship Id="${r.id}" Type="${REL}/${r.type}" Target="${r.target}"/>`).join('')}</Relationships>`;

const scheme = (name: string, val: string) => `<a:${name}><a:srgbClr val="${val}"/></a:${name}>`;
const THEME =
  `${HEAD}<a:theme xmlns:a="${NS_A}" name="Neutre"><a:themeElements>` +
  `<a:clrScheme name="Neutre"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>${scheme('dk2', '1C2330')}${scheme('lt2', 'F0F2F5')}` +
  `${scheme('accent1', '2B5797')}${scheme('accent2', 'C2620A')}${scheme('accent3', '17703A')}${scheme('accent4', '7A4FC4')}${scheme('accent5', 'B42318')}${scheme('accent6', '4A5465')}` +
  `${scheme('hlink', '2B5797')}${scheme('folHlink', '7A4FC4')}</a:clrScheme>` +
  `<a:fontScheme name="Neutre"><a:majorFont><a:latin typeface="${FONT}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${FONT}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme>` +
  `<a:fmtScheme name="Neutre"><a:fillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:fillStyleLst>` +
  `<a:lnStyleLst>${[6350, 12700, 19050].map((w) => `<a:ln w="${w}"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>`).join('')}</a:lnStyleLst>` +
  `<a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst>` +
  `<a:bgFillStyleLst>${'<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>'.repeat(3)}</a:bgFillStyleLst></a:fmtScheme>` +
  `</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;

/** Thème aux couleurs et aux polices de cet aspect. */
function themeXml(look: DeckLook | undefined): string {
  if (!look) return THEME;
  const colored = THEME.replace(/2B5797|C2620A/g, (c) => (c === '2B5797' ? look.accent : (look.second ?? c)));
  const { fonts } = look;
  if (!fonts) return colored;
  return colored.replace(/<a:(major|minor)Font><a:latin typeface="[^"]*"/g, (_, kind: string) => `<a:${kind}Font><a:latin typeface="${escapeXml(kind === 'major' ? fonts.title : fonts.text)}"`);
}
/** Les textes prennent les polices du thème, celle des titres pour un titre : PowerPoint les change alors toutes d'un geste. */
function withThemeFonts(xml: string, look: DeckLook | undefined): string {
  if (!look?.fonts) return xml;
  return xml
    .split(/(?=<p:(?:sp|graphicFrame|grpSp)>)/)
    .map((shape) => shape.replace(new RegExp(`<a:(latin|cs) typeface="${FONT}"`, 'g'), (_, script: string) => `<a:${script} typeface="+${shape.includes('<p:ph type="title"/>') ? 'mj' : 'mn'}-${script === 'latin' ? 'lt' : 'cs'}"`))
    .join('');
}

const CLR_MAP = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
/** Espace réservé « titre » du masque et de la mise en page (tranche b3-notes) : même place que le titre des diapositives. */
const TITLE_PLACEHOLDER =
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Titre"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>` +
  `<p:spPr><a:xfrm><a:off x="${MARGIN}" y="${TITLE_Y}"/><a:ext cx="${W - 2 * MARGIN}" cy="${TITLE_H}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
  `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="fr-FR"/></a:p></p:txBody></p:sp>`;
/** `shapes` : ce que le masque montre sur toutes les diapositives (logo). */
const masterXml = (shapes = '') => `${HEAD}<p:sldMaster xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:cSld><p:spTree>${GROUP}${TITLE_PLACEHOLDER}${shapes}</p:spTree></p:cSld>${CLR_MAP}<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
const LAYOUT = `${HEAD}<p:sldLayout xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}" type="titleOnly" preserve="1"><p:cSld name="Titre seul"><p:spTree>${GROUP}${TITLE_PLACEHOLDER}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

/** Masque des notes (L2bis-B10) : emplacements de la vignette et du corps, mêmes couleurs que le masque des diapositives. */
const NOTES_MASTER =
  `${HEAD}<p:notesMaster xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:cSld><p:spTree>${GROUP}` +
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Image de la diapositive"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr>` +
  `<p:spPr><a:xfrm><a:off x="685800" y="1143000"/><a:ext cx="5486400" cy="3086100"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr></p:sp>` +
  `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" sz="quarter" idx="3"/></p:nvPr></p:nvSpPr>` +
  `<p:spPr><a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>` +
  `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="fr-FR"/></a:p></p:txBody></p:sp>` +
  `</p:spTree></p:cSld>${CLR_MAP}</p:notesMaster>`;

/** Paragraphe trop long pour une ligne : coupé entre deux mots, jamais dans un champ `{{…}}`, sans rien perdre. */
function shortLines(line: string): string[] {
  const out: string[] = [];
  let rest = line;
  while (rest.length > DECK_TEXT_MAX) {
    const head = rest.slice(0, DECK_TEXT_MAX);
    const open = head.lastIndexOf('{{');
    const limit = open > head.lastIndexOf('}}') && open > 0 ? open : DECK_TEXT_MAX;
    const space = rest.lastIndexOf(' ', limit);
    const at = space > 0 ? space : limit;
    out.push(rest.slice(0, at).trim());
    rest = rest.slice(at).trim();
  }
  return [...out, rest];
}

/** Lignes des notes : une par paragraphe, chacune ramenée à une ligne et bornée ; au plus `DECK_NOTES_LINES_MAX`. */
function notesLines(notes: string): string[] {
  const lines = notes
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l !== '')
    .flatMap(shortLines);
  return lines.length > DECK_NOTES_LINES_MAX ? [...lines.slice(0, DECK_NOTES_LINES_MAX - 1), '…'] : lines;
}

const notesXml = (lines: readonly string[]) =>
  `${HEAD}<p:notes xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:cSld><p:spTree>${GROUP}` +
  `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Image de la diapositive"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg" idx="2"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp>` +
  `<p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="3"/></p:nvPr></p:nvSpPr><p:spPr/>` +
  `<p:txBody><a:bodyPr/><a:lstStyle/>${lines.map((l) => para(l, 1200)).join('')}</p:txBody></p:sp>` +
  `</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`;

/** Image contrôlée par la règle du tableau blanc (stade `stored` : ré-encodée, sans métadonnée), ou refus en français. */
function checkedImage(s: { title: string; image: Uint8Array }, where = 'de la diapositive'): { mime: 'image/png' | 'image/jpeg'; width: number; height: number } {
  const verdict = inspectWhiteboardImage(s.image, 'stored');
  if (!verdict.ok) throw new PosError('VALIDATION', `Image ${where} « ${clip(s.title)} » refusée : ${verdict.problem} Rien n’a été produit.`, { reason: 'deck_image' });
  return verdict;
}

/**
 * Parties du paquet PowerPoint (`.pptx`) des diapositives données (paginées), types de contenu en tête ; images en parties
 * binaires (`ppt/media/`). Une image refusée, ou plus de `DECK_IMAGES_MAX` images : refus, aucune partie rendue.
 */
export function buildDeckParts(input: readonly DeckSlide[], look?: DeckLook): (DeckPart | DeckMediaPart)[] {
  const theme = themeXml(look);
  const dress = (xml: string) => withThemeFonts(xml, look);
  const slides = paginateDeck(input.length ? input : [{ kind: 'title', title: '' }]);
  const slideNames = slides.map((_, i) => `ppt/slides/slide${i + 1}.xml`);
  // Images : contrôlées avant toute écriture ; une partie média par diapositive « image ».
  const shown = slides.map((s) => (s.kind === 'image' ? s.image : s.kind === 'bullets' ? s.picture?.image : undefined));
  const imageCount = shown.filter(Boolean).length;
  if (imageCount > DECK_IMAGES_MAX) throw new PosError('VALIDATION', `Ce diaporama compte ${imageCount} images : ${DECK_IMAGES_MAX} au plus. Rien n’a été produit.`, { reason: 'deck_image' });
  type Media = ReturnType<typeof checkedImage> & { ext: 'png' | 'jpeg'; part: string; bytes: Uint8Array };
  const mediaOf = (title: string, bytes: Uint8Array, name: string, where?: string): Media => {
    const info = checkedImage({ title, image: bytes }, where);
    const ext = info.mime === 'image/png' ? 'png' : 'jpeg';
    return { ...info, ext, part: `ppt/media/${name}.${ext}`, bytes };
  };
  const media = slides.map((s, i) => {
    const bytes = shown[i];
    if (!bytes) return null;
    // Même image sur deux diapositives : ses octets ne s'écrivent qu'une fois.
    const first = shown.indexOf(bytes);
    return mediaOf(s.title, bytes, `image${first + 1}`);
  });
  const logo = look?.logo ? mediaOf(look.logo.alt || 'Logo', look.logo.image, 'logo', 'du logo') : null;
  const notes = slides.map((s) => (s.notes ? notesLines(s.notes) : []));
  const withNotes = notes.some((n) => n.length > 0);
  const exts = [...new Set([...media, logo].flatMap((m) => (m ? [m.ext] : [])))].sort();
  const contentTypes =
    `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
    exts.map((e) => `<Default Extension="${e}" ContentType="image/${e}"/>`).join('') +
    `<Override PartName="/ppt/presentation.xml" ContentType="${CT}.presentationml.presentation.main+xml"/>` +
    `<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="${CT}.presentationml.slideMaster+xml"/>` +
    `<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="${CT}.presentationml.slideLayout+xml"/>` +
    `<Override PartName="/ppt/theme/theme1.xml" ContentType="${CT}.theme+xml"/>` +
    (withNotes
      ? `<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="${CT}.presentationml.notesMaster+xml"/><Override PartName="/ppt/theme/theme2.xml" ContentType="${CT}.theme+xml"/>`
      : '') +
    slideNames.map((s) => `<Override PartName="/${s}" ContentType="${CT}.presentationml.slide+xml"/>`).join('') +
    notes.map((n, i) => (n.length ? `<Override PartName="/ppt/notesSlides/notesSlide${i + 1}.xml" ContentType="${CT}.presentationml.notesSlide+xml"/>` : '')).join('') +
    `</Types>`;
  // Relations de la présentation : masque (rId1), thème (rId2), diapositives (rId3…), puis le masque des notes s'il y a des notes.
  const notesMasterRel = `rId${slides.length + 3}`;
  const presentation =
    `${HEAD}<p:presentation xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}" saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
    (withNotes ? `<p:notesMasterIdLst><p:notesMasterId r:id="${notesMasterRel}"/></p:notesMasterIdLst>` : '') +
    `<p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst>` +
    `<p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle/></p:presentation>`;
  const parts: (DeckPart | DeckMediaPart)[] = [
    { name: '[Content_Types].xml', text: contentTypes },
    { name: '_rels/.rels', text: rels([{ id: 'rId1', type: 'officeDocument', target: 'ppt/presentation.xml' }]) },
    { name: 'ppt/presentation.xml', text: presentation },
    {
      name: 'ppt/_rels/presentation.xml.rels',
      text: rels([
        { id: 'rId1', type: 'slideMaster', target: 'slideMasters/slideMaster1.xml' },
        { id: 'rId2', type: 'theme', target: 'theme/theme1.xml' },
        ...slides.map((_, i) => ({ id: `rId${i + 3}`, type: 'slide', target: `slides/slide${i + 1}.xml` })),
        ...(withNotes ? [{ id: notesMasterRel, type: 'notesMaster', target: 'notesMasters/notesMaster1.xml' }] : []),
      ]),
    },
    { name: 'ppt/slideMasters/slideMaster1.xml', text: dress(masterXml((logo ? picture(3, 'rId3', logo, look!.logo!.alt, LOGO_SMALL, 'Logo', true) : '') + (look?.footer ? footerBox(look.footer) : ''))) },
    {
      name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels',
      text: rels([
        { id: 'rId1', type: 'slideLayout', target: '../slideLayouts/slideLayout1.xml' },
        { id: 'rId2', type: 'theme', target: '../theme/theme1.xml' },
        ...(logo ? [{ id: 'rId3', type: 'image', target: `../media/${logo.part.slice('ppt/media/'.length)}` }] : []),
      ]),
    },
    ...(logo ? [{ name: logo.part, bytes: logo.bytes }] : []),
    { name: 'ppt/slideLayouts/slideLayout1.xml', text: LAYOUT },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', text: rels([{ id: 'rId1', type: 'slideMaster', target: '../slideMasters/slideMaster1.xml' }]) },
    { name: 'ppt/theme/theme1.xml', text: theme },
    ...(withNotes
      ? [
          { name: 'ppt/notesMasters/notesMaster1.xml', text: NOTES_MASTER },
          { name: 'ppt/notesMasters/_rels/notesMaster1.xml.rels', text: rels([{ id: 'rId1', type: 'theme', target: '../theme/theme2.xml' }]) },
          { name: 'ppt/theme/theme2.xml', text: theme },
        ]
      : []),
  ];
  slides.forEach((s, i) => {
    const m = media[i];
    const slideRels = [{ id: 'rId1', type: 'slideLayout', target: '../slideLayouts/slideLayout1.xml' }];
    const placed = m ? { relId: 'rId2', width: m.width, height: m.height } : null;
    if (m) slideRels.push({ id: 'rId2', type: 'image', target: `../media/${m.part.slice('ppt/media/'.length)}` });
    // Page de titre : le logo y est grand, à la place de celui du masque.
    const titled = logo && s.kind === 'title' ? `rId${slideRels.length + 1}` : null;
    if (logo && titled) slideRels.push({ id: titled, type: 'image', target: `../media/${logo.part.slice('ppt/media/'.length)}` });
    if (notes[i]!.length) slideRels.push({ id: `rId${slideRels.length + 1}`, type: 'notesSlide', target: `../notesSlides/notesSlide${i + 1}.xml` });
    parts.push({ name: slideNames[i]!, text: dress(slideXml(slideShapes(s, placed, look) + (logo && titled ? picture(11, titled, logo, look!.logo!.alt, LOGO_LARGE, 'Logo', true) : '') + (look && s.kind !== 'title' ? pageNumber(i + 1) : ''), titled !== null || (s.kind === 'title' && look?.footer !== undefined))) }, { name: `ppt/slides/_rels/slide${i + 1}.xml.rels`, text: rels(slideRels) });
    if (notes[i]!.length) {
      parts.push(
        { name: `ppt/notesSlides/notesSlide${i + 1}.xml`, text: dress(notesXml(notes[i]!)) },
        {
          name: `ppt/notesSlides/_rels/notesSlide${i + 1}.xml.rels`,
          text: rels([
            { id: 'rId1', type: 'notesMaster', target: '../notesMasters/notesMaster1.xml' },
            { id: 'rId2', type: 'slide', target: `../slides/slide${i + 1}.xml` },
          ]),
        },
      );
    }
    if (m && !parts.some((x) => x.name === m.part)) parts.push({ name: m.part, bytes: m.bytes });
  });
  return parts;
}

/**
 * Parties texte du paquet (diaporama sans image) : celles de `buildDeckParts`. Un diaporama qui contient une image passe par
 * `buildDeckParts` (parties binaires) : ici, refus plutôt qu'une image écrite comme du texte.
 */
export function buildDeck(input: readonly DeckSlide[]): DeckPart[] {
  if (input.some((s) => s.kind === 'image' || (s.kind === 'bullets' && s.picture))) throw new PosError('VALIDATION', 'Ce diaporama contient des images : il s’écrit avec ses parties binaires (buildDeckParts).');
  return buildDeckParts(input).filter((p): p is DeckPart => 'text' in p);
}
