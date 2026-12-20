/**
 * Audit du 16/12/2026, lot C2 (D-377) — fonctions pures et garde d'ouverture.
 *
 * - SEC-N18 : liste de types ouverts directement ; `shell.openPath` refuse tout autre type avant tout appel au système.
 * - SEC-N17 : marque « venu d'Internet » (flux `Zone.Identifier`) lue et posée par un double du disque qui imite Windows
 *   (aucun flux secondaire sous Linux) ; contenu actif qui va hors du poste. Avis de l'écran : tests/unit-web/sec-n17-avis-ouverture.test.ts.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const openPath = vi.hoisted(() => vi.fn(async (_p: string) => ''));
vi.mock('electron', () => ({ clipboard: {}, ClipboardItem: class {}, dialog: {}, shell: { openPath, showItemInFolder: vi.fn() } }));

import { canOpenDirectly, DIRECT_OPEN_EXTENSIONS, NOT_OPENABLE_REFUSAL, PROGRAM_EXTENSIONS, PROGRAM_OPEN_REFUSAL } from '../../src/core/documents/program-files';
import { SecretClipboard } from '../../src/main/secret-clipboard';
import { createShellHandlers } from '../../src/main/shell-handlers';
import { parseZoneId, readZoneId, writeZoneMark, type ZoneMarkIo } from '../../src/backend/util/zone-mark';
import { activeContentOf, reachesOutside } from '../../src/backend/modules/documents/origin-mark';

const workspace = mkdtempSync(join(tmpdir(), 'pos-sec-n18-'));
mkdirSync(join(workspace, 'files'), { recursive: true });
const file = (name: string) => {
  const path = join(workspace, 'files', name);
  writeFileSync(path, 'x');
  return path;
};
const clipboard = new SecretClipboard({ readText: () => '', writeText: () => undefined, clear: () => undefined }, { setTimeout: () => 0, clearTimeout: () => undefined });
const handlers = () => createShellHandlers(() => null, () => workspace, clipboard);
beforeEach(() => openPath.mockClear());

/** Types relevés par l'audit (SEC-N18) : ils lancent du code, installent un logiciel ou se connectent au dehors. */
const AUDIT_TYPES = ['.chm', '.xll', '.msix', '.appinstaller', '.settingcontent-ms', '.diagcab', '.py', '.pyw', '.rdp', '.library-ms', '.search-ms', '.theme', '.jnlp', '.iso', '.vhd', '.wsc', '.sct', '.xlam', '.accde', '.html', '.svg'];

describe('SEC-N18 : liste de types ouverts directement', () => {
  it('aucun type de programme dans la liste autorisée, aucun doublon', () => {
    for (const e of PROGRAM_EXTENSIONS) expect(DIRECT_OPEN_EXTENSIONS).not.toContain(e);
    expect(new Set(DIRECT_OPEN_EXTENSIONS).size).toBe(DIRECT_OPEN_EXTENSIONS.length);
  });
  it.each(AUDIT_TYPES)('%s n’est jamais ouvert directement', (ext) => {
    expect(canOpenDirectly(`piece${ext}`)).toBe(false);
    expect(canOpenDirectly(`PIECE${ext.toUpperCase()}`)).toBe(false);
  });
  it.each(['a.pdf', 'a.docx', 'A.DOCX', 'a.xlsx', 'a.pptx', 'a.odt', 'a.png', 'a.jpg', 'a.txt', 'a.csv', 'a.mpp', 'a.one', 'a.zip', 'a.mp3', 'facture.exe.pdf', 'C:\\x\\a.doc', 'a.pdf.'])('%s s’ouvre comme avant', (name) => {
    expect(canOpenDirectly(name)).toBe(true);
  });
  it.each(['a.pdf.exe', 'a.pdf:Zone.Identifier', 'a.pdf::$DATA', 'a:b.chm', 'LISEZMOI', 'a.docx.py', ''])('%s est refusé (nom piégé ou sans type)', (name) => {
    expect(canOpenDirectly(name)).toBe(false);
  });
  it.each(['a.py', 'a.html', 'a.7z', 'a.svg'])('shell.openPath refuse %s (FORBIDDEN) sans appeler le système, et dit comment le retrouver', async (name) => {
    await expect(handlers()['shell.openPath']!({ path: file(name) } as never)).rejects.toMatchObject({ code: 'FORBIDDEN', message: NOT_OPENABLE_REFUSAL });
    expect(NOT_OPENABLE_REFUSAL).toMatch(/Afficher dans le dossier/);
    expect(openPath).not.toHaveBeenCalled();
  });
  it('un programme garde son refus d’origine', async () => {
    await expect(handlers()['shell.openPath']!({ path: file('a.exe') } as never)).rejects.toMatchObject({ code: 'FORBIDDEN', message: PROGRAM_OPEN_REFUSAL });
  });
  // FIC-01 (audit du 18/12/2026) : ces types lancent du code ou montent un disque : rangés avec les programmes.
  it.each(['a.chm', 'a.xll', 'a.msix', 'a.rdp', 'a.iso', 'a.xlam'])('shell.openPath refuse %s comme un programme', async (name) => {
    await expect(handlers()['shell.openPath']!({ path: file(name) } as never)).rejects.toMatchObject({ code: 'FORBIDDEN', message: PROGRAM_OPEN_REFUSAL });
    expect(openPath).not.toHaveBeenCalled();
  });
  it.each(['a.pdf', 'a.docx', 'a.png'])('shell.openPath ouvre %s comme avant', async (name) => {
    await handlers()['shell.openPath']!({ path: file(name) } as never);
    expect(openPath).toHaveBeenCalledTimes(1);
  });
});

/** Double du disque qui imite Windows : flux secondaires gardés à part, attribut lecture seule qui refuse l'écriture. */
function fakeWindows(platform: NodeJS.Platform = 'win32') {
  const streams = new Map<string, string>();
  const modes = new Map<string, number>();
  const io: ZoneMarkIo = {
    platform,
    read: (p) => {
      const v = streams.get(p);
      if (v === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return v;
    },
    write: (p, text) => {
      const owner = p.slice(0, p.lastIndexOf(':Zone.Identifier'));
      if (((modes.get(owner) ?? 0o644) & 0o200) === 0) throw Object.assign(new Error('EPERM'), { code: 'EPERM' });
      streams.set(p, text);
    },
    mode: (p) => 0o100000 | (modes.get(p) ?? 0o644),
    chmod: (p, m) => void modes.set(p, m),
  };
  return { io, streams, modes };
}

describe('SEC-N17 : marque « venu d’Internet »', () => {
  it('zone lue dans le texte du flux, adresse d’origine jamais gardée', () => {
    expect(parseZoneId('[ZoneTransfer]\r\nZoneId=3\r\nReferrerUrl=https://exemple.org/\r\nHostUrl=https://exemple.org/f.docx\r\n')).toBe(3);
    expect(parseZoneId('[ZoneTransfer]\nZoneId = 4\n')).toBe(4);
    expect(parseZoneId('[ZoneTransfer]\nZoneId=9\n')).toBeNull();
    expect(parseZoneId('')).toBeNull();
  });
  it('hors de Windows : rien n’est lu ni écrit', () => {
    const { io, streams } = fakeWindows('linux');
    streams.set('/f.docx:Zone.Identifier', 'ZoneId=3');
    expect(readZoneId('/f.docx', io)).toBeNull();
    expect(writeZoneMark('/f.docx', 3, io)).toBe(false);
  });
  it('Windows : marque relevée sur l’original, posée sur la copie ; une zone plus grande déjà là est gardée', () => {
    const { io, streams } = fakeWindows();
    streams.set('C:\\Téléchargements\\f.docx:Zone.Identifier', '[ZoneTransfer]\r\nZoneId=3\r\nHostUrl=https://exemple.org/f.docx\r\n');
    expect(readZoneId('C:\\Téléchargements\\f.docx', io)).toBe(3);
    expect(readZoneId('C:\\Téléchargements\\autre.docx', io)).toBeNull();
    expect(writeZoneMark('C:\\espace\\copie.docx', 3, io)).toBe(true);
    expect(streams.get('C:\\espace\\copie.docx:Zone.Identifier')).toBe('[ZoneTransfer]\r\nZoneId=3\r\n');
    streams.set('C:\\espace\\b.docx:Zone.Identifier', 'ZoneId=4');
    expect(writeZoneMark('C:\\espace\\b.docx', 3, io)).toBe(true);
    expect(streams.get('C:\\espace\\b.docx:Zone.Identifier')).toBe('ZoneId=4');
  });
  it('version figée en lecture seule : rendue inscriptible le temps de l’écriture, puis remise en lecture seule', () => {
    const { io, streams, modes } = fakeWindows();
    modes.set('C:\\espace\\v1.docx', 0o444);
    expect(writeZoneMark('C:\\espace\\v1.docx', 3, io)).toBe(true);
    expect(streams.get('C:\\espace\\v1.docx:Zone.Identifier')).toMatch(/ZoneId=3/);
    expect(modes.get('C:\\espace\\v1.docx')).toBe(0o444);
  });
  it('zone invalide : rien n’est écrit', () => {
    const { io, streams } = fakeWindows();
    expect(writeZoneMark('C:\\a.docx', 7, io)).toBe(false);
    expect(streams.size).toBe(0);
  });
});

describe('SEC-N07 et SEC-N17 : contenu actif', () => {
  it('accès hors du poste repéré ; des macros seules ne le sont pas', () => {
    expect(reachesOutside(['Ressource externe chargée à l’ouverture (modèle attaché : \\\\serveur\\m.dotm).'])).toBe(true);
    expect(reachesOutside(['Liaison DDE (xl/externalLinks/externalLink1.xml : cmd|x) : mise à jour depuis un autre programme.'])).toBe(true);
    expect(reachesOutside(['Partie illisible (word/document.xml : erreur) : son contenu actif n’est pas vérifiable.'])).toBe(true);
    expect(reachesOutside(['Macros (word/vbaProject.bin) : du code que l’application qui ouvre le fichier peut exécuter.'])).toBe(false);
    expect(reachesOutside([])).toBe(false);
  });
});

describe('SEC-N07 : contenu réel inspecté, pas seulement le nom (relecture)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pos-sec-n07-'));
  const rtf = (name: string, body: string) => {
    const p = join(dir, name);
    writeFileSync(p, `{\\rtf1\\ansi ${body} Texte.}`, 'latin1');
    return p;
  };
  it('RTF à objet lié mis à jour à l’ouverture : accès hors du poste', () => {
    const p = rtf('lie.rtf', '{\\object\\objautlink\\objupdate{\\*\\objclass Word.Document.8}{\\*\\objdata 00}}');
    expect(reachesOutside(activeContentOf(p))).toBe(true);
  });
  it('RTF à modèle attaché sur un partage réseau : accès hors du poste', () => {
    const p = rtf('modele.rtf', '{\\*\\template \\\\\\\\serveur\\\\partage\\\\m.dotm}');
    expect(activeContentOf(p).join('\n')).toMatch(/modèle attaché/);
    expect(reachesOutside(activeContentOf(p))).toBe(true);
  });
  it('RTF piégé renommé en .doc : inspecté d’après son contenu', () => {
    const p = rtf('deguise.doc', '{\\object\\objautlink\\objupdate{\\*\\objdata 00}}');
    expect(reachesOutside(activeContentOf(p))).toBe(true);
  });
  it('vrai ancien format binaire : pas d’inspection (limite écrite), aucun refus', () => {
    const p = join(dir, 'ancien.doc');
    writeFileSync(p, Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]));
    expect(activeContentOf(p)).toEqual([]);
  });
  it('paquet .zip renommé en .xls qu’aucun lecteur ne comprend : non vérifiable, donc refusé', () => {
    const p = join(dir, 'paquet.xls');
    writeFileSync(p, Buffer.from('PK\u0003\u0004 pas un vrai paquet', 'latin1'));
    expect(reachesOutside(activeContentOf(p))).toBe(true);
  });
});
