/**
 * Dossier d'un projet exporté (mandat D-288, tranche s36a1, ligne S36-a ; UC-03, UC-22, UC-27, UC-37) : code pur du format
 * `project-os/project-dossier` v1, documenté dans `docs/formats/DOSSIER.md`.
 *
 * Ce fichier ne lit ni n'écrit rien : il nomme les entrées de l'archive, écrit `index.html`, `LISEZMOI.txt` et les lignes de
 * `journal.csv` à partir de ce que le module de sauvegarde a collecté (`backend/modules/backup/project-dossier.ts`). Il emploie
 * les aides existantes (CH-12) : `escapeXml` (textes et attributs), `PRINT_CSP` (aucun script, aucune ressource extérieure),
 * `visaLine` (phrase d'un visa : un visa inscrit n'est jamais présenté comme posé par le relecteur), `toCsv` (échappement des
 * cellules, formules neutralisées), `journalEventText` (libellés de l'écran Journal), `notCarriedLines` (phrases de « ce qui n'est
 * pas repris »), `isSafeArchivePath`, `avoidReservedName`, `portableFileName`, `stripAccents`, `formatSize`, `formatDateFr`.
 * Deux redites assumées, faute d'aide exportée du noyau : `fmt` (valeur d'un changement, comme le Journal) et les mots du statut
 * d'un projet ; elles sont signalées sur place.
 *
 * Décisions du propriétaire : D-302 (chiffré par défaut, en clair au choix après un avertissement), D-303 (tout le projet,
 * partage compris ; ni son, ni transcriptions, ni notes privées : aucune table propre au poste).
 *
 * Tranche s36a2 (suite de S36-a) : pièces jointes des cartes et des réunions (noms d'entrée, index), colonnes retenues
 * (`DOSSIER_WITHHELD_COLUMNS` : le lien d'accès d'une réunion), lecture de `dossier.json` et contrôle des pièces d'un dossier
 * relu (`readDossierManifest`, `checkDossierPieces`, `dossierCheckText`).
 */
import type { Change, ProjectStatus } from '../contracts/entities';
import { avoidReservedName, isSafeArchivePath, portableFileName, windowsReservedSegment } from '../domain/archive-paths';
import { toCsv } from '../domain/csv';
import { notCarriedLines } from '../domain/sharing-text';
import { formatSize, plural, stripAccents } from '../domain/text';
import { PosError } from '../contracts/errors';
import { formatDateFr } from '../domain/dates';
import { CIRCUIT_STATE_LABELS, visaLine, visaStandingText, type CircuitState, type VisaStanding, type VisaVerdict } from '../doc-reviews';
import { dayOfInstant } from '../domain/obligations';
import { DIAGRAM_FILE_EXTENSION } from '../diagrams/model';
import { PRINT_CSP } from '../documents/print-html';
import { escapeXml } from '../documents/xml';
import { journalEventText } from '../journal/action-labels';
import { dossierElementsHtml, type DossierElements } from './dossier-elements';
import { dossierTrackingHtml, type DossierTracking } from './dossier-tracking';

export const DOSSIER_FORMAT = 'project-os/project-dossier';
export const DOSSIER_FORMAT_VERSION = 1;
/** Extension du dossier chiffré (enveloppe POSENC, genre `dossier`). */
export const DOSSIER_EXTENSION = 'posdossier';
/** Extension du dossier en clair : une archive ZIP standard. */
export const DOSSIER_PLAIN_EXTENSION = 'zip';
/** Noms réservés aux fichiers chiffrés : refusés pour un dossier en clair, qui paraîtrait protégé. */
export const ENCRYPTED_FILE_EXTENSIONS: readonly string[] = ['.posdossier', '.posexport', '.posbackup'];

/** Entrées fixes de l'archive. */
export const DOSSIER_ENTRIES = {
  readme: 'LISEZMOI.txt',
  index: 'index.html',
  data: 'dossier.json',
  journal: 'journal.csv',
} as const;
/** Dossier des pièces dans l'archive. */
export const DOSSIER_DOCUMENTS_DIR = 'documents';
/** Longueur maximale d'un nom d'entrée (chemins courts : extraction dans un dossier profond sous Windows). */
export const DOSSIER_ENTRY_MAX = 80;
/** Longueur maximale du dossier d'un document dans l'archive (tiré de sa référence). */
const FOLDER_MAX = 40;

/** Étapes de la progression, dans l'ordre. */
export const DOSSIER_PHASES = {
  data: 'Données du projet',
  pieces: 'Pièces des documents',
  journal: 'Journal',
  index: 'Index',
} as const;

/** Phrase de l'avertissement de la forme en clair (écran, guide, LISEZMOI). */
export const DOSSIER_PLAIN_WARNING = 'Toute personne qui obtient le fichier lit toute l’archive, documents compris.';

/* ------------------------------------------------------------------ noms */

/** Vrai si le nom de fichier porte une extension réservée aux fichiers chiffrés (`.posdossier`, `.posexport`, `.posbackup`). */
export function hasEncryptedExtension(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return ENCRYPTED_FILE_EXTENSIONS.some((x) => lower.endsWith(x));
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Nom proposé : `AAAAMMJJ-<projet>-dossier.posdossier` (chiffré) ou `.zip` (en clair), sans caractère interdit sous Windows. */
export function dossierFileName(date: Date, projectName: string, encrypted: boolean): string {
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  // Règle unique des noms de fichiers portables (`portableFileName`) ; 60 signes au plus pour le nom du projet.
  const safe = portableFileName(projectName, 'projet', 60);
  return `${day}-${safe}-dossier.${encrypted ? DOSSIER_EXTENSION : DOSSIER_PLAIN_EXTENSION}`;
}

/** Partie ASCII d'un texte : accents retirés, tout autre signe remplacé par un tiret, bornée. */
function asciiPart(text: string, max: number): string {
  return stripAccents(text)
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/, '');
}

/** Extension d'une pièce, en minuscules ASCII (`.docx`), ou rien. */
export function pieceExtension(fileName: string): string {
  const m = /\.([A-Za-z0-9]{1,10})$/.exec(fileName);
  return m ? `.${m[1]!.toLowerCase()}` : '';
}

/**
 * Dossier de chaque document dans l'archive, d'après sa référence (`DOC-2`) : ASCII court, sans nom réservé de Windows ; deux
 * documents de même référence (ou de références qui se confondent sous Windows, sans tenir compte de la casse) sont distingués
 * par un suffixe (`DOC-2-2`). L'ordre de la liste fixe les suffixes. Le nom d'origine reste dans l'index et le JSON.
 */
export function documentFolders(documents: readonly { id: string; reference: string | null }[]): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<string>();
  for (const d of documents) {
    const base = avoidReservedName(asciiPart(d.reference ?? '', FOLDER_MAX) || 'document');
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base}-${n}`;
    used.add(name.toLowerCase());
    out.set(d.id, name);
  }
  return out;
}

/** Nom d'entrée d'une version : `documents/DOC-2/v1.docx`. */
export function pieceEntryName(folder: string, version: number, fileName: string): string {
  return `${DOSSIER_DOCUMENTS_DIR}/${folder}/v${version}${pieceExtension(fileName)}`;
}

/** Contrôle d'un nom d'entrée : sûr (règle commune des archives), ASCII, sans nom réservé de Windows, de longueur bornée. */
export function isDossierEntryName(name: string): boolean {
  return isSafeArchivePath(name, DOSSIER_ENTRY_MAX) && /^[\x20-\x7e]+$/.test(name) && windowsReservedSegment(name) === null;
}

/* ------------------------------------------------------------------ pièces */

/**
 * État d'une pièce dans le dossier :
 * - `copied` : copiée, empreinte égale à celle de la version enregistrée ;
 * - `altered-copied` : même taille mais autre empreinte, vue à l'écriture : copiée, ne vaut pas preuve ;
 * - `altered` : autre taille que la version enregistrée : non copiée ;
 * - `missing` : introuvable : non copiée ;
 * - `awaited` : son fichier n'est pas arrivé de l'équipe (D-538), il n'est donc pas perdu ici : non copiée ;
 * - `unverified` : lecture impossible (accès refusé, dossier injoignable) ou lien en chemin, jamais suivi : non copiée.
 */
export type DossierPieceState = 'copied' | 'altered-copied' | 'altered' | 'missing' | 'awaited' | 'unverified';

export const PIECE_STATE_LABELS: Readonly<Record<DossierPieceState, string>> = {
  copied: 'conforme, empreinte vérifiée',
  'altered-copied': 'autre contenu que la version enregistrée, ne vaut pas preuve',
  altered: 'autre contenu, non copiée',
  missing: 'introuvable, non copiée',
  awaited: 'pas arrivée sur cet ordinateur, non copiée',
  unverified: 'non vérifiée, non copiée',
};

/** Vrai si la pièce est dans l'archive. */
export const pieceCopied = (state: DossierPieceState): boolean => state === 'copied' || state === 'altered-copied';

/** Vrai si la pièce est à signaler dans « Pièces manquantes ou différentes ». */
export const pieceProblem = (state: DossierPieceState): boolean => state !== 'copied';

/* ------------------------------------------------------------------ données de l'index */

export type DossierVersionSource = 'generated' | 'imported' | 'external';
export const VERSION_SOURCE_LABELS: Readonly<Record<DossierVersionSource, string>> = {
  generated: 'générée',
  imported: 'importée',
  external: 'rédigée',
};

export interface DossierVersion {
  version: number;
  createdAt: string;
  createdBy: string;
  source: string;
  note: string | null;
  fileName: string;
  size: number;
  sha256: string;
  /** Nom d'entrée prévu dans l'archive ; présent dans l'archive seulement si la pièce est copiée. */
  entry: string;
  /** Schéma : nom d'entrée de son dessin (D-658) ; absent si la pièce n'est pas un schéma lisible. */
  drawing?: string;
  state: DossierPieceState;
}

export interface DossierReviewer {
  name: string;
  verdict: VisaVerdict | null;
  inscribed: boolean;
  /** Projet partagé avec une équipe (D-535). */
  shared?: boolean;
  source: string | null;
  /** Personne qui a posé ou inscrit le visa. */
  byName: string | null;
  /** Instant ISO du visa. */
  givenAt: string | null;
  /** Mandat D-288, j4b (D-301) : date déclarée d'un visa reçu. */
  receivedOn?: string | null;
  /** Mandat D-288, j4b (D-298) : rôle tenu au moment du visa. */
  givenAs?: VisaStanding | null;
}

export interface DossierCircuit {
  version: number;
  state: CircuitState;
  openedAt: string;
  reviewers: DossierReviewer[];
}

export interface DossierDocument {
  reference: string | null;
  title: string;
  typeLabel: string | null;
  stateLabel: string | null;
  archived: boolean;
  deleted: boolean;
  /** Dossier où le document est rangé (« Marchés › Lot 2 ») ; absent ou `null` : aucun. */
  folder?: string | null;
  templateName: string | null;
  versions: DossierVersion[];
  circuits: DossierCircuit[];
}

export interface DossierNotCarriedLine {
  label: string;
  /** `null` : la phrase porte le nombre, ou aucun nombre juste n'est connu. */
  count: number | null;
}

export interface DossierIndexInput {
  generatedAt: string;
  generatedBy: string;
  appVersion: string;
  encrypted: boolean;
  project: {
    name: string;
    code: string | null;
    methodName: string | null;
    methodKey: string;
    methodVersion: string;
    status: string;
    createdAt: string;
    /** Prêt ou don en cours (« prêté à Marie jusqu’au 31/12/2026 »), ou `null`. */
    relay: string | null;
  };
  /** Éléments et réunions du projet ; absent : parties non écrites. */
  elements?: DossierElements;
  /** Points d'avancement, analyses, communications et sondages (D-657) ; absent : parties non écrites. */
  tracking?: DossierTracking;
  documents: DossierDocument[];
  /** Pièces jointes des cartes et des réunions (s36a2) ; absent : aucune. */
  attachments?: DossierAttachment[];
  events: number;
  notCarried: DossierNotCarriedLine[];
}

/* ------------------------------------------------------------------ textes */

/**
 * Mots du statut d'un projet : redite assumée de `renderer/features/history/journal-labels.ts` (hors du noyau) et de
 * `core/documents/portfolio-print.ts` (privée) ; aucune aide exportée du noyau ne les porte.
 */
const PROJECT_STATUS_LABELS: Readonly<Record<ProjectStatus, string>> = { active: 'Actif', closed: 'Clôturé', archived: 'Archivé' };

/** Date et heure UTC d'un instant ISO : « 09/12/2026 14:05 (UTC) ». */
export function instantText(iso: string): string {
  const day = formatDateFr(iso.slice(0, 10));
  if (!day) return iso;
  const time = /^\d{4}-\d{2}-\d{2}T(\d{2}:\d{2})/.exec(iso)?.[1];
  return time ? `${day} ${time} (UTC)` : day;
}

/** Date d'un visa telle que l'index la donne à `visaLine` : jour UTC, dit comme tel (« 03/12/2026 (UTC) »), comme les autres heures de l'index. */
export const visaDate = (iso: string | null): string => (iso ? `${formatDateFr(iso.slice(0, 10)) || iso} (UTC)` : 'date inconnue');

/** Phrase d'un relecteur dans l'index : la ligne de visa (`visaLine`), ou « visa attendu ». */
export function reviewerLine(r: DossierReviewer): string {
  if (r.verdict === null) return `${r.name} : visa attendu`;
  const line = visaLine({ name: r.name, verdict: r.verdict, inscribed: r.inscribed, source: r.source, byName: r.byName ?? 'une personne', date: visaDate(r.givenAt), shared: r.shared });
  // Rôle au moment du visa et date déclarée (mandat D-288, j4b ; passage de la coordination) : jour d'inscription par le jour
  // LOCAL, même règle que l'encart des visas.
  const more = visaStandingText({ givenAs: r.givenAs ?? null, todayLabels: [], receivedOn: r.receivedOn ?? null, inscribedOn: dayOfInstant(r.givenAt) });
  return more ? `${line} — ${more}` : line;
}

/** Situation d'un projet prêté, donné ou emprunté (texte de l'index). */
export function relayText(r: { role: 'gave' | 'holds'; kind: 'lend' | 'transfer' | 'takeover'; counterpartName: string | null; until: string | null }): string {
  const who = r.counterpartName ?? 'une personne';
  const until = r.until ? ` jusqu’au ${formatDateFr(r.until) || r.until}` : '';
  if (r.kind === 'takeover') return r.role === 'gave' ? `repris par ${who}` : `repris à ${who}`;
  if (r.kind === 'lend') return r.role === 'gave' ? `prêté à ${who}${until}` : `emprunté à ${who}${until}`;
  return r.role === 'gave' ? `donné à ${who}` : `reçu de ${who}`;
}

const e = escapeXml;
const STYLE = `
body { font-family: system-ui, "Segoe UI", sans-serif; margin: 24px; color: #1a1a1a; background: #fff; line-height: 1.45; }
h1 { font-size: 1.5em; } h2 { font-size: 1.2em; margin-top: 1.6em; border-bottom: 1px solid #ccc; } h3 { font-size: 1.05em; margin-top: 1.2em; }
table { border-collapse: collapse; width: 100%; font-size: 0.9em; } th, td { border: 1px solid #bbb; padding: 4px 6px; text-align: left; vertical-align: top; }
td { white-space: pre-line; } .texte { white-space: pre-wrap; } th { background: #f0f0f0; } code { font-family: Consolas, monospace; word-break: break-all; } .warn { color: #8a1c00; } dt { font-weight: 600; } dd { margin: 0 0 6px 0; }
`;

/** `index.html` : page lisible sans Project OS, sans script, politique de contenu stricte, liens relatifs vers les entrées. */
export function dossierIndexHtml(input: DossierIndexInput): string {
  const p = input.project;
  const out: string[] = [];
  out.push('<!DOCTYPE html>');
  out.push('<html lang="fr"><head><meta charset="utf-8">');
  out.push(`<meta http-equiv="Content-Security-Policy" content="${e(PRINT_CSP)}">`);
  out.push('<meta name="referrer" content="no-referrer">');
  out.push(`<title>${e(`Archive du projet « ${p.name} »`)}</title>`);
  out.push(`<style>${STYLE}</style></head><body>`);
  out.push(`<h1>${e(`Archive du projet « ${p.name} »`)}</h1>`);
  out.push(
    `<p>${e(`Exportée de Project OS (version ${input.appVersion}) le ${instantText(input.generatedAt)} par ${input.generatedBy}, ${input.encrypted ? 'sous forme chiffrée par un mot de passe' : 'en clair'}.`)}</p>`,
  );
  out.push(`<p>${e('Cette archive est nominative : elle nomme les personnes du projet et contient les pièces des documents. À remettre seulement à une personne qui a le droit de les lire.')}</p>`);
  out.push(`<p><a href="${DOSSIER_ENTRIES.readme}">${e('Lire LISEZMOI.txt')}</a> · <a href="${DOSSIER_ENTRIES.data}">${e('Données du projet (dossier.json)')}</a></p>`);

  out.push('<h2 id="projet">Projet</h2><dl>');
  const fact = (k: string, v: string) => out.push(`<dt>${e(k)}</dt><dd>${e(v)}</dd>`);
  fact('Nom', p.name);
  if (p.code) fact('Code', p.code);
  fact('Méthode', `${p.methodName ?? 'méthode sans nom'}, version ${p.methodVersion}`);
  fact('Statut', PROJECT_STATUS_LABELS[p.status as ProjectStatus] ?? 'statut inconnu');
  fact('Créé le', instantText(p.createdAt));
  if (p.relay) fact('Situation', p.relay);
  out.push('</dl>');

  if (input.elements) out.push(dossierElementsHtml(input.elements));
  if (input.tracking) out.push(dossierTrackingHtml(input.tracking));

  out.push('<h2 id="documents">Documents</h2>');
  if (input.documents.length === 0) out.push(`<p>${e('Aucun document dans ce projet.')}</p>`);
  for (const d of input.documents) {
    out.push(`<h3>${e(d.reference ? `${d.reference} — ${d.title}` : d.title)}</h3>`);
    const facts = [
      d.typeLabel ? `Type : ${d.typeLabel}` : null,
      d.stateLabel ? `État : ${d.stateLabel}` : null,
      d.archived ? 'Archivé' : null,
      d.deleted ? 'Supprimé du projet' : null,
      d.folder ? `Dossier : ${d.folder}` : null,
      d.templateName ? `Modèle : ${d.templateName} (le modèle lui-même n’est pas dans cette archive)` : null,
    ].filter((x): x is string => x !== null);
    if (facts.length > 0) out.push(`<p>${e(facts.join(' · '))}</p>`);
    if (d.versions.length === 0) {
      out.push(`<p>${e('Aucune version enregistrée.')}</p>`);
    } else {
      out.push('<table><thead><tr>');
      for (const h of ['Version', 'Date', 'Auteur', 'Source', 'Note', 'Fichier d’origine', 'Taille', 'Empreinte SHA-256', 'Pièce']) out.push(`<th scope="col">${e(h)}</th>`);
      out.push('</tr></thead><tbody>');
      for (const v of d.versions) {
        // Un état à signaler est dit par ses mots, en gras, pas seulement par la couleur.
        const label = pieceProblem(v.state) ? `<strong class="warn">${e(`À vérifier, ${PIECE_STATE_LABELS[v.state]}`)}</strong>` : e(PIECE_STATE_LABELS[v.state]);
        // Un schéma ne s'ouvre pas hors de Project OS : son dessin est à côté (D-658) ; sinon, c'est dit.
        const reader = pieceExtension(v.fileName) === DIAGRAM_FILE_EXTENSION ? ` ${e('(schéma : s’ouvre avec Project OS)')}` : '';
        const drawing = v.drawing ? `<a href="${e(v.drawing)}">Voir le dessin</a><br>` : '';
        const piece = pieceCopied(v.state) ? `${drawing}<a href="${e(v.entry)}">Ouvrir la pièce</a>${reader}<br>${label}` : label;
        out.push(
          `<tr><td>${e(`Version ${v.version}`)}</td><td>${e(instantText(v.createdAt))}</td><td>${e(v.createdBy)}</td><td>${e(VERSION_SOURCE_LABELS[v.source as DossierVersionSource] ?? 'autre')}</td><td>${e(v.note ?? '')}</td><td>${e(v.fileName)}</td><td>${e(formatSize(v.size))}</td><td><code>${e(v.sha256)}</code></td><td>${piece}</td></tr>`,
        );
      }
      out.push('</tbody></table>');
    }
    if (d.circuits.length > 0) {
      out.push(`<h4>${e('Circuits de visa')}</h4><ul>`);
      for (const c of d.circuits) {
        out.push(`<li>${e(`Version ${c.version} — ${CIRCUIT_STATE_LABELS[c.state]}, ouvert le ${instantText(c.openedAt)}`)}<ul>`);
        for (const r of c.reviewers) out.push(`<li>${e(reviewerLine(r))}</li>`);
        out.push('</ul></li>');
      }
      out.push('</ul>');
    }
  }

  const attachments = input.attachments ?? [];
  const attachmentsHtml = dossierAttachmentsHtml(attachments);
  if (attachmentsHtml) out.push(attachmentsHtml);

  out.push('<h2 id="journal">Journal</h2>');
  out.push(`<p>${e(`${input.events} ${input.events > 1 ? 'événements' : 'événement'} du projet, dans l’ordre : `)}<a href="${DOSSIER_ENTRIES.journal}">${e('ouvrir journal.csv')}</a>${e(' (tableur).')}</p>`);

  out.push('<h2 id="hors-dossier">Ce qui n’est pas dans cette archive</h2>');
  out.push('<table><thead><tr><th scope="col">Élément</th><th scope="col">Nombre</th></tr></thead><tbody>');
  for (const l of input.notCarried) out.push(`<tr><td>${e(l.label)}</td><td>${l.count ?? ''}</td></tr>`);
  out.push('</tbody></table>');

  out.push('<h2 id="pieces-problemes">Pièces manquantes ou différentes</h2>');
  const problems = input.documents.flatMap((d) => d.versions.filter((v) => pieceProblem(v.state)).map((v) => ({ d, v })));
  const attachmentProblems = attachments.filter((a) => pieceProblem(a.state));
  if (problems.length === 0 && attachmentProblems.length === 0) {
    out.push(`<p>${e('Aucune : chaque pièce a l’empreinte de sa version enregistrée.')}</p>`);
  } else {
    out.push('<ul>');
    for (const { d, v } of problems) out.push(`<li>${e(`${d.reference ? `${d.reference} — ` : ''}${d.title}, version ${v.version}, ${PIECE_STATE_LABELS[v.state]}`)}</li>`);
    for (const a of attachmentProblems) out.push(`<li>${e(`${a.item}, pièce jointe « ${a.fileName} », ${PIECE_STATE_LABELS[a.state]}`)}</li>`);
    out.push('</ul>');
  }

  out.push('<h2 id="verifier">Vérifier une pièce</h2>');
  out.push(
    `<p>${e('Sous Windows, dans une invite de commandes ouverte dans le dossier extrait : certutil -hashfile "documents\\…\\v1.docx" SHA256. Le résultat doit être l’empreinte SHA-256 donnée ci-dessus pour cette version.')}</p>`,
  );
  out.push('</body></html>');
  return out.join('\n');
}

/** `LISEZMOI.txt` : ce qu'est le dossier, comment l'ouvrir et le vérifier, ce qu'il ne contient pas (fins de ligne Windows). */
export function dossierReadme(input: DossierIndexInput): string {
  const lines = [
    `Archive du projet « ${input.project.name} » — Project OS`,
    '',
    `Exportée le ${instantText(input.generatedAt)} par ${input.generatedBy} (Project OS version ${input.appVersion}).`,
    '',
    'Contenu',
    '- index.html : index lisible dans un navigateur, sans connexion : projet, éléments par type (actions, risques, décisions…), réunions et comptes rendus, points d’avancement, analyses, communications, sondages, déroulés heure par heure, documents avec toutes leurs versions et leur empreinte, visas, journal.',
    '- Les pièces sont copiées telles qu’enregistrées : une pièce HTML, SVG ou un programme s’ouvre comme un fichier ordinaire, hors de l’index.',
    '- documents/ : une pièce pour chaque version de chaque document ; le nom d’origine de chaque fichier est donné par l’index.',
    `- Un schéma ou un tableau blanc (${DIAGRAM_FILE_EXTENSION}) s’ouvre avec Project OS ; son dessin, à côté (.svg), s’ouvre dans un navigateur.`,
    '- cartes/ et reunions/ : les pièces jointes des cartes et des réunions, s’il y en a.',
    '- journal.csv : journal du projet, à ouvrir dans un tableur.',
    '- dossier.json : toutes les données du projet (format « project-os/project-dossier » version 1).',
    '',
    'Ouvrir',
    '- Sous Windows : clic droit sur l’archive, « Extraire tout », puis ouvrir index.html.',
    '',
    'Vérifier une pièce',
    '- Avec Project OS, sur un autre poste : « Ouvrir une archive de projet… » déchiffre l’archive et contrôle toutes les pièces.',
    '- certutil -hashfile <pièce> SHA256, puis comparer avec l’empreinte de l’index.',
    '- Une pièce marquée « autre contenu que la version enregistrée » ne vaut pas preuve.',
    '',
    'Ce qui n’est pas dans cette archive',
    ...input.notCarried.map((l) => (l.count === null ? `- ${l.label}` : `- ${l.label} : ${l.count}`)),
    '',
    'Cette archive est nominative : elle nomme les personnes du projet et contient les pièces des documents.',
    ...(input.encrypted ? [] : [DOSSIER_PLAIN_WARNING]),
    '',
  ];
  return lines.join('\r\n');
}

/* ------------------------------------------------------------------ journal */

/** Événement collecté du projet (même forme que la table `events`, citations neutralisées par la collecte). */
export interface DossierEvent {
  at: string;
  actorName: string | null;
  entityKind: string;
  entityId: string;
  action: string;
  changes: Change[];
  data: unknown;
}

/** Colonnes de `journal.csv` (ordre documenté dans `docs/formats/DOSSIER.md`). */
export const DOSSIER_JOURNAL_HEADER = ['N°', 'Date (UTC)', 'Auteur', 'Genre', 'Élément', 'Action', 'Changements', 'Données', 'Identifiant de l’élément', 'Code de l’action'];

/**
 * Valeur d'un changement, comme le CSV du Journal (`fmt` de `backend/modules/backup/audit.ts`). Redite assumée : la fonction du
 * Journal est privée et hors du noyau ; aucune aide du noyau ne la porte. À reprendre si elle est exportée dans le noyau.
 */
const fmt = (v: unknown): string => (v === null || v === undefined ? '(vide)' : typeof v === 'string' ? v : JSON.stringify(v));

/**
 * `journal.csv` : BOM UTF-8, en-tête puis une ligne par événement collecté, dans l'ordre, avec les libellés de l'écran Journal
 * (`journalEventText`, genre par `kindLabel`). Produit depuis les événements **collectés**, jamais depuis le CSV brut du Journal :
 * une citation neutralisée par la collecte ne réapparaît pas.
 */
export function dossierJournalCsv(events: readonly DossierEvent[], kindLabel: (kind: string) => string, subject: (ev: DossierEvent) => string = () => ''): string {
  const rows = events.map((ev, i) => [
    i + 1,
    ev.at,
    ev.actorName ?? '',
    kindLabel(ev.entityKind),
    subject(ev),
    journalEventText(ev),
    ev.changes.map((c) => `${c.field} : ${fmt(c.before)} → ${fmt(c.after)}`).join(' ; '),
    ev.data === null || ev.data === undefined ? '' : JSON.stringify(ev.data),
    ev.entityId,
    ev.action,
  ]);
  return toCsv(DOSSIER_JOURNAL_HEADER, rows);
}

/* ------------------------------------------------------------------ ce qui n'est pas repris */

/**
 * Lignes de « Ce qui n'est pas dans ce dossier » d'après les décomptes de la collecte (`collectProject`, clés `station:<table>`,
 * `meeting_minutes_drafts`, `links`, tables exclues) et ceux du dossier (`meeting_access_links`, `document_templates`). Les lignes fixes sont toujours données, même à zéro ; les autres seulement si elles comptent.
 */
export function dossierNotCarriedLines(counts: Readonly<Record<string, number>>): DossierNotCarriedLine[] {
  const used = new Set<string>();
  const take = (...keys: string[]) => keys.reduce((n, k) => (used.add(k), n + (counts[k] ?? 0)), 0);
  const lines: DossierNotCarriedLine[] = [
    { label: 'Enregistrements audio des réunions (propres au poste)', count: take('station:recordings', 'station:recording_captures') },
    { label: 'Transcriptions et extraits parlés (propres au poste)', count: take('station:recording_transcripts', 'station:recording_extractions', 'station:recording_excerpts') },
    { label: 'Brouillons de compte rendu qui reprennent du texte parlé', count: take('meeting_minutes_drafts') },
    { label: 'Messagerie du projet', count: take('connector_mail_accounts', 'connector_mail_proposals', 'connector_mail_sends', 'connector_mail_files') },
    // s36a2 : les pièces jointes des cartes et des réunions sont copiées ; le lien d'accès d'une réunion ne l'est jamais.
    { label: 'Liens d’accès des réunions (ils peuvent porter un code)', count: take(WITHHELD_NOT_CARRIED_KEY) },
    { label: 'Modèles de documents (portée de l’Espace de travail ; seul leur nom est cité)', count: take('document_templates') },
    { label: 'Liens vers d’autres projets', count: take('links') },
  ];
  // Anciennes clés de s36a1 (pièces jointes non copiées) : les fichiers sont désormais copiés, aucune phrase.
  take('card_files', 'meeting_attachments');
  const other = Object.keys(counts)
    .filter((k) => !used.has(k) && (counts[k] ?? 0) > 0)
    .sort();
  // Autres clés : les phrases de « ce qui n'est pas repris » du fichier du projet (`notCarriedLines`), jamais un nom de table ni une
  // phrase répétée ; le nombre est dans la phrase. Une table non classée est comptée par `collectProject` en entier (pas pour ce
  // projet) : une phrase générique, sans nombre.
  const known = other.filter((x) => !x.startsWith('unclassified:')).map((k) => [k, counts[k]!] as const);
  for (const label of notCarriedLines(Object.fromEntries(known))) lines.push({ label, count: null });
  if (other.some((x) => x.startsWith('unclassified:'))) {
    lines.push({ label: 'Des données que cette version du logiciel ne sait pas rattacher à un projet ne sont pas reprises.', count: null });
  }
  return lines;
}

/* ------------------------------------------------------------------ s36a2 : pièces jointes */

/** Genre d'une pièce jointe : celle d'une carte (`card_files`) ou d'une réunion (`meeting_attachments`). */
export type DossierAttachmentKind = 'card' | 'meeting';
/** Dossier des pièces jointes dans l'archive, selon leur genre. */
export const DOSSIER_ATTACHMENT_DIRS: Readonly<Record<DossierAttachmentKind, string>> = { card: 'cartes', meeting: 'reunions' };
export const ATTACHMENT_KIND_LABELS: Readonly<Record<DossierAttachmentKind, string>> = { card: 'Carte', meeting: 'Réunion' };

/**
 * Nom d'entrée d'une pièce jointe : `cartes/A-3/pj1.pdf` ou `reunions/R-2/pj1.pdf`. `folder` vient de la référence de la carte
 * ou de la réunion (`documentFolders`, même règle que les documents) ; `n` est le rang de la pièce jointe dans son élément.
 */
export function attachmentEntryName(kind: DossierAttachmentKind, folder: string, n: number, fileName: string): string {
  return `${DOSSIER_ATTACHMENT_DIRS[kind]}/${folder}/pj${n}${pieceExtension(fileName)}`;
}

/** Pièce jointe dans l'index : même état qu'une version (taille d'abord, empreinte, « autre contenu » marqué, introuvable dit). */
export interface DossierAttachment {
  kind: DossierAttachmentKind;
  /** Référence et titre de la carte ou de la réunion (« A-3 Préparer les cartons »). */
  item: string;
  fileName: string;
  addedAt: string;
  addedBy: string;
  size: number;
  sha256: string;
  entry: string;
  state: DossierPieceState;
}

/** Section « Pièces jointes des cartes et des réunions » de l'index (vide : rien n'est écrit). */
export function dossierAttachmentsHtml(attachments: readonly DossierAttachment[]): string {
  if (attachments.length === 0) return '';
  const out: string[] = ['<h2 id="pieces-jointes">Pièces jointes des cartes et des réunions</h2>', '<table><thead><tr>'];
  for (const h of ['Élément', 'Genre', 'Fichier d’origine', 'Ajoutée le', 'Par', 'Taille', 'Empreinte SHA-256', 'Pièce']) out.push(`<th scope="col">${e(h)}</th>`);
  out.push('</tr></thead><tbody>');
  for (const a of attachments) {
    const label = pieceProblem(a.state) ? `<strong class="warn">${e(`À vérifier, ${PIECE_STATE_LABELS[a.state]}`)}</strong>` : e(PIECE_STATE_LABELS[a.state]);
    const piece = pieceCopied(a.state) ? `<a href="${e(a.entry)}">Ouvrir la pièce</a><br>${label}` : label;
    out.push(
      `<tr><td>${e(a.item)}</td><td>${e(ATTACHMENT_KIND_LABELS[a.kind])}</td><td>${e(a.fileName)}</td><td>${e(instantText(a.addedAt))}</td><td>${e(a.addedBy)}</td><td>${e(formatSize(a.size))}</td><td><code>${e(a.sha256)}</code></td><td>${piece}</td></tr>`,
    );
  }
  out.push('</tbody></table>');
  return out.join('\n');
}

/* ------------------------------------------------------------------ s36a2 : colonnes retenues */

/**
 * Colonnes **jamais** reprises dans un dossier (ni `dossier.json`, ni l'index), par table. Le lien d'accès d'une réunion peut
 * porter un code (règle croisée du cadrage des réunions, tranche r3-avant, qui ajoute la colonne). Mandat D-288, anon-v2 (R1) :
 * la liste cachée des intervenants du texte parlé (`speakers`, gardée pour l'export anonymisé) ne sert à rien au lecteur du
 * dossier (D-308) ; elle est retenue pour les versions publiées et, par prudence, pour un brouillon (un brouillon repris au
 * dossier ne la porte pas : elle n'est gardée que pour un brouillon protégé comme texte parlé, qui ne voyage pas). Une colonne
 * absente de la base est ignorée, sans erreur.
 */
export const DOSSIER_WITHHELD_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  meeting_details: ['access_link'],
  meeting_minutes: ['speakers'],
  meeting_minutes_drafts: ['speakers'],
};
/**
 * Clé de `notCarried` : nombre de liens d'accès retenus (valeurs non vides de `meeting_details.access_link`) ; la liste des
 * intervenants, aussi retenue, n'est pas comptée.
 */
export const WITHHELD_NOT_CARRIED_KEY = 'meeting_access_links';

/**
 * Retire des tables collectées les colonnes retenues (`withheld`, par défaut `DOSSIER_WITHHELD_COLUMNS`) et leurs valeurs. Rend
 * les tables (une table sans colonne retenue est rendue telle quelle) et le nombre de valeurs non vides retirées.
 */
export function withholdColumns<T extends { name: string; columns: readonly string[]; rows: readonly (readonly unknown[])[] }>(
  tables: readonly T[],
  withheld: Readonly<Record<string, readonly string[]>> = DOSSIER_WITHHELD_COLUMNS,
): { tables: T[]; withheld: number } {
  let count = 0;
  const out = tables.map((t) => {
    const drop = new Set((withheld[t.name] ?? []).map((c) => t.columns.indexOf(c)).filter((i) => i >= 0));
    if (drop.size === 0) return t;
    for (const r of t.rows) for (const i of drop) if (r[i] !== null && r[i] !== undefined && r[i] !== '') count++;
    const keep = (_: unknown, i: number) => !drop.has(i);
    return { ...t, columns: t.columns.filter(keep), rows: t.rows.map((r) => r.filter(keep)) };
  });
  return { tables: out, withheld: count };
}

/* ------------------------------------------------------------------ s36a2 : relecture */

/** Étapes de la relecture d'un dossier, dans l'ordre. */
export const DOSSIER_CHECK_PHASES = {
  open: 'Ouverture de l’archive',
  pieces: 'Vérification des pièces',
  write: 'Écriture de la copie',
} as const;

/** Refus « ce n'est pas un dossier de projet » (fichier d'un autre genre). */
export const NOT_A_DOSSIER = 'Ce fichier n’est pas une archive de projet exportée par Project OS : rien n’a été lu.';
const damaged = (detail: string) => new PosError('VALIDATION', 'L’archive de ce projet est endommagée ou non conforme (données de l’archive illisibles) : rien n’a été écrit.', { detail });

/** Pièce attendue dans l'archive, d'après `dossier.json`. */
export interface DossierExpectedPiece {
  entry: string;
  sha256: string;
  size: number;
  /** Ce que la pièce est, pour la personne : « Version 2 de « Cahier.docx » », « Pièce jointe « Plan.pdf » (R-1) ». */
  label: string;
}

/** En-tête et pièces d'un dossier relu. */
export interface DossierManifest {
  formatVersion: number;
  generatedAt: string;
  generatedBy: string;
  appVersion: string;
  project: { name: string; code: string | null };
  /** Pièces écrites dans l'archive à l'export (versions et pièces jointes copiées). */
  expected: DossierExpectedPiece[];
  /** Pièces déjà absentes de l'archive à l'export (introuvables, autre taille, non vérifiées) : dites par l'index. */
  notCopied: number;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const SHA256 = /^[0-9a-f]{64}$/;
const FIXED_ENTRIES = new Set<string>(Object.values(DOSSIER_ENTRIES));

/**
 * Lit `dossier.json` (déjà analysé) : format `project-os/project-dossier`, version connue, pièces avec une empreinte SHA-256 et un
 * nom d'entrée conforme (`isDossierEntryName`, jamais une entrée fixe). Accepte un dossier de s36a1 (sans `attachments`). Rien
 * d'autre n'est cru : les tables ne sont pas lues ici.
 */
export function readDossierManifest(data: unknown): DossierManifest {
  if (!isRecord(data) || data.format !== DOSSIER_FORMAT) throw new PosError('VALIDATION', NOT_A_DOSSIER);
  if (typeof data.formatVersion !== 'number' || !Number.isInteger(data.formatVersion) || data.formatVersion < 1) throw damaged('formatVersion');
  if (data.formatVersion > DOSSIER_FORMAT_VERSION) {
    throw new PosError('VALIDATION', 'Cette archive a été exportée par une version plus récente de Project OS : mettez le logiciel à jour pour la vérifier. Rien n’a été écrit.', { formatVersion: data.formatVersion });
  }
  const project = isRecord(data.project) ? data.project : {};
  const by = isRecord(data.generatedBy) ? data.generatedBy : {};
  const expected: DossierExpectedPiece[] = [];
  const seen = new Set<string>();
  let notCopied = 0;
  // `pieces` est exigé (version 1) ; `attachments` est absent d'un dossier de s36a1.
  if (!Array.isArray(data.pieces)) throw damaged('liste des pièces absente');
  const take = (list: unknown, label: (p: Record<string, unknown>) => string) => {
    if (list === undefined) return;
    if (!Array.isArray(list)) throw damaged('liste des pièces');
    for (const p of list) {
      if (!isRecord(p) || typeof p.sha256 !== 'string' || !SHA256.test(p.sha256) || typeof p.size !== 'number' || p.size < 0) throw damaged('pièce');
      if (p.entry === null) {
        notCopied++;
        continue;
      }
      if (typeof p.entry !== 'string' || !isDossierEntryName(p.entry) || FIXED_ENTRIES.has(p.entry) || seen.has(p.entry.toLowerCase())) throw damaged('nom d’entrée');
      seen.add(p.entry.toLowerCase());
      // Empreinte du contenu écrit dans l'archive (s36a2, `archiveSha256`) ; à défaut (dossier de s36a1), celle de la version.
      const archived = p.archiveSha256 === undefined ? p.sha256 : p.archiveSha256;
      if (typeof archived !== 'string' || !SHA256.test(archived)) throw damaged('empreinte');
      expected.push({ entry: p.entry, sha256: archived, size: p.size, label: label(p) });
    }
  };
  const name = (p: Record<string, unknown>) => (typeof p.fileName === 'string' ? p.fileName : 'fichier sans nom');
  take(data.pieces, (p) => `Version ${typeof p.version === 'number' ? p.version : '?'} de « ${name(p)} »`);
  // D-658 : dessin d'un schéma, à côté de sa pièce ; absent d'une archive plus ancienne.
  take(data.drawings, (p) => `Dessin de « ${name(p)} »${typeof p.version === 'number' ? `, version ${p.version}` : ''}`);
  take(data.attachments, (p) => `Pièce jointe « ${name(p)} »${typeof p.itemRef === 'string' && p.itemRef ? ` (${p.itemRef})` : ''}`);
  return {
    formatVersion: data.formatVersion,
    generatedAt: typeof data.generatedAt === 'string' ? data.generatedAt : '',
    generatedBy: typeof by.name === 'string' ? by.name : 'personne inconnue',
    appVersion: typeof data.appVersion === 'string' ? data.appVersion : '',
    project: { name: typeof project.name === 'string' ? project.name : 'projet sans nom', code: typeof project.code === 'string' ? project.code : null },
    expected,
    notCopied,
  };
}

/** État d'une pièce relue : `conforming` empreinte égale ; `altered` autre empreinte ou entrée illisible ; `missing` absente. */
export type DossierCheckState = 'conforming' | 'altered' | 'missing';
export interface DossierCheckCounts {
  conforming: number;
  altered: number;
  missing: number;
}

/**
 * Contrôle de chaque pièce attendue contre l'empreinte de `dossier.json`. `found` : entrée présente → empreinte SHA-256 lue de son
 * contenu, ou `null` si son contenu n'a pas pu être lu (somme de contrôle, taille) ; une entrée absente de `found` est manquante.
 */
export function checkDossierPieces(expected: readonly DossierExpectedPiece[], found: ReadonlyMap<string, string | null>): { lines: (DossierExpectedPiece & { state: DossierCheckState })[]; counts: DossierCheckCounts } {
  const counts: DossierCheckCounts = { conforming: 0, altered: 0, missing: 0 };
  const lines = expected.map((p) => {
    const state: DossierCheckState = !found.has(p.entry) ? 'missing' : found.get(p.entry) === p.sha256 ? 'conforming' : 'altered';
    counts[state]++;
    return { ...p, state };
  });
  return { lines, counts };
}

/** Entrées de l'archive qui ne sont ni fixes ni attendues : comptées, jamais extraites. */
export function unexpectedDossierEntries(names: readonly string[], manifest: DossierManifest): string[] {
  const expected = new Set(manifest.expected.map((p) => p.entry));
  return names.filter((n) => !FIXED_ENTRIES.has(n) && !expected.has(n));
}

/** Phrase du résultat : « 3 pièces conformes, 1 altérée, 0 manquante ». */
export function dossierCheckText(c: DossierCheckCounts): string {
  return `${plural(c.conforming, 'pièce conforme', 'pièces conformes')}, ${plural(c.altered, 'altérée', 'altérées')}, ${plural(c.missing, 'manquante', 'manquantes')}`;
}

/**
 * Bornes d'une relecture, avant toute écriture (relance 1, R1) : total déclaré (entrées fixes et pièces) au plus `max` (borne des
 * sauvegardes) ; place libre suffisante pour la copie (`free` : `null` si le système ne la donne pas, la copie est alors tentée ;
 * `needed` : 0 sans copie ; `margin` : marge de la restauration). Rend la phrase du refus, ou `null`. La borne de `dossier.json`
 * est celle de la lecture des petites entrées (`readSmall`), traduite par l'appelant.
 */
export function dossierSizeRefusal(s: { declared: number; max: number; free: number | null; needed: number; margin: number }): string | null {
  if (s.declared > s.max) return `Cette archive déclare ${formatSize(s.declared)}, au-delà de la taille maximale admise (${formatSize(s.max)}) : rien n’a été lu ni écrit.`;
  if (s.needed > 0 && s.free !== null && s.free < s.needed + s.margin) {
    return `Espace disque insuffisant pour la copie de l’archive : il faut ${formatSize(s.needed + s.margin)}, il reste ${formatSize(s.free)}. Rien n’a été écrit.`;
  }
  return null;
}

/** Refus d'un `dossier.json` au-delà de la borne de lecture (`readSmall`) : « trop volumineuses », pas « endommagé ». */
export const DOSSIER_DATA_TOO_BIG = 'Les données de cette archive sont trop volumineuses pour être lues : rien n’a été lu ni écrit.';
