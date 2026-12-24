/**
 * BAO-9, étape 2 — fabrication **unique** de la pièce jointe « compte rendu publié » (`connectors/minutes-piece.ts`),
 * commune à la messagerie du projet (SMTP) et à Microsoft 365 : version publiée seulement, fichier lu dans le seul
 * dossier de travail créé ici, limite de taille commune, dossier effacé dans tous les cas. Ports simulés (aucun espace).
 *
 * Garde de source : une seule fabrication, une seule limite, une seule liste de types ; le chemin SMTP remet le message
 * avec la pièce quand elle est là (`mail-wire.ts`).
 */
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { M365_ATTACHMENT_MAX_BYTES, M365_MINUTES_FORMATS } from '../../src/core/contracts/api/connectors';
import { MINUTES_CONTENT_TYPES, minutesPiece, type MinutesPiecePorts } from '../../src/backend/modules/connectors/minutes-piece';
import { buildMessage, buildMessageWithAttachment, messageOf, type OutgoingMail } from '../../src/backend/modules/connectors/mail-wire';

const workFolders = () => readdirSync(tmpdir()).filter((f) => f.startsWith('pos-m365-cr-'));

/** Ports simulés : `versions` publiées ; `write` écrit le fichier (ou rend un chemin choisi). */
function ports(versions: number[], write: (targetPath: string) => { path: string } | null, seen: { dirs: string[]; exports: number } = { dirs: [], exports: 0 }): MinutesPiecePorts {
  return {
    meeting: async () => ({ minutesVersions: versions.map((version) => ({ version })) }) as never,
    exportMinutes: async (p) => {
      seen.exports++;
      seen.dirs.push(join(p.targetPath, '..'));
      const written = write(p.targetPath);
      return { fileName: `CR-R-1-v${p.version}.${p.format}`, written } as never;
    },
  };
}
const writes = (content: Buffer | string) => (targetPath: string) => {
  writeFileSync(targetPath, content);
  return { path: targetPath };
};

describe('BAO-9 étape 2 — pièce « compte rendu publié », fabrication commune', () => {
  it('rend le fichier exporté, ce que l’aperçu en dit, et efface le dossier de travail', async () => {
    const seen = { dirs: [] as string[], exports: 0 };
    const piece = await minutesPiece(ports([1, 3], writes('contenu du compte rendu'), seen), 'm1', { version: 1, format: 'html' });
    expect(piece.content.toString('utf8')).toBe('contenu du compte rendu');
    expect(piece.info).toEqual({ fileName: 'CR-R-1-v1.html', format: 'html', version: 1, latestVersion: 3, size: 23, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(seen.exports).toBe(1);
    expect(seen.dirs[0]).toMatch(/pos-m365-cr-/);
    expect(existsSync(seen.dirs[0]!)).toBe(false);
    expect(workFolders()).toEqual([]);
  });

  it('refuse sans réunion, sans version publiée, ou pour une version non publiée — sans rien exporter', async () => {
    const seen = { dirs: [] as string[], exports: 0 };
    await expect(minutesPiece(ports([1], writes('x'), seen), undefined, { version: 1, format: 'docx' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/celui d’une réunion.*Rien n’a été envoyé/) });
    await expect(minutesPiece(ports([], writes('x'), seen), 'm1', { version: 1, format: 'docx' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/Publiez le compte rendu/) });
    await expect(minutesPiece(ports([1], writes('x'), seen), 'm1', { version: 2, format: 'docx' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/version 2.*n’est pas publiée/) });
    expect(seen.exports).toBe(0);
    expect(workFolders()).toEqual([]);
  });

  it('refuse un fichier au-delà de la limite commune, accepte la limite exacte ; dossier effacé dans les deux cas', async () => {
    const seen = { dirs: [] as string[], exports: 0 };
    await expect(minutesPiece(ports([1], writes(Buffer.alloc(M365_ATTACHMENT_MAX_BYTES + 1)), seen), 'm1', { version: 1, format: 'docx' })).rejects.toMatchObject({ code: 'VALIDATION', message: expect.stringMatching(/au-delà de 2 Mo.*Rien n’a été envoyé/) });
    expect(existsSync(seen.dirs[0]!)).toBe(false);
    const ok = await minutesPiece(ports([1], writes(Buffer.alloc(M365_ATTACHMENT_MAX_BYTES)), seen), 'm1', { version: 1, format: 'docx' });
    expect(ok.info.size).toBe(M365_ATTACHMENT_MAX_BYTES);
    expect(existsSync(seen.dirs[1]!)).toBe(false);
    expect(workFolders()).toEqual([]);
  });

  it('ne lit jamais un fichier hors du dossier de travail créé ici, ni un export sans fichier ; dossier effacé', async () => {
    const apart = mkdtempSync(join(tmpdir(), 'bao9-hors-dossier-'));
    const outside = join(apart, 'secret.txt');
    writeFileSync(outside, 'secret hors dossier');
    const seen = { dirs: [] as string[], exports: 0 };
    try {
      const refused = { code: 'CONFLICT', message: expect.stringMatching(/n’a pas pu être préparé.*Rien n’a été envoyé/) };
      await expect(minutesPiece(ports([1], () => ({ path: outside }), seen), 'm1', { version: 1, format: 'docx' })).rejects.toMatchObject(refused);
      await expect(minutesPiece(ports([1], () => null, seen), 'm1', { version: 1, format: 'docx' })).rejects.toMatchObject(refused);
      expect(readFileSync(outside, 'utf8')).toBe('secret hors dossier');
    } finally {
      rmSync(apart, { recursive: true, force: true });
    }
    expect(seen.dirs.every((d) => !existsSync(d))).toBe(true);
    expect(workFolders()).toEqual([]);
  });

  it('erreur de l’export (droits, disque) : elle remonte telle quelle, dossier effacé', async () => {
    const seen = { dirs: [] as string[], exports: 0 };
    const failing = ports([1], () => {
      throw Object.assign(new Error('refus des droits'), { code: 'FORBIDDEN' });
    }, seen);
    await expect(minutesPiece(failing, 'm1', { version: 1, format: 'docx' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(existsSync(seen.dirs[0]!)).toBe(false);
    expect(workFolders()).toEqual([]);
  });

  it('une seule liste de types : un type de contenu par format du contrat, pas un de plus', () => {
    expect(Object.keys(MINUTES_CONTENT_TYPES).sort()).toEqual([...M365_MINUTES_FORMATS].sort());
  });
});

describe('BAO-9 étape 2 — une seule fabrication, gardée dans les sources', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');
  const piece = read('src/backend/modules/connectors/minutes-piece.ts');
  const microsoft = read('src/backend/modules/connectors/microsoft/service.ts');
  const mailService = read('src/backend/modules/connectors/mail-service.ts');
  const wire = read('src/backend/modules/connectors/mail-wire.ts');
  const index = read('src/backend/modules/connectors/index.ts');
  // D-588 : le service de messagerie est créé ici.
  const mailHandlers = read('src/backend/modules/connectors/mail/handlers.ts');

  it('le dossier de travail, la limite et les types ne sont écrits que dans `minutes-piece.ts`', () => {
    expect(piece).toContain("temporaryFolder('pos-m365-cr-')");
    expect(piece).toMatch(/finally \{\s*rmSync\(dir, \{ recursive: true, force: true \}\);/);
    for (const other of [microsoft, mailService]) {
      expect(other).not.toMatch(/mkdtempSync|temporaryFolder/);
      expect(other).not.toContain('pos-m365-cr-');
      expect(other).not.toContain('M365_ATTACHMENT_MAX_BYTES');
      expect(other).not.toMatch(/wordprocessingml/);
      expect(other).toMatch(/import \{[^}]*\bminutesPiece\b[^}]*\} from '\.\.?\/(\.\.\/)?minutes-piece'/);
    }
  });

  it('les deux voies appellent la même aide et la même fabrique du message', () => {
    expect(microsoft).toMatch(/minutesPiece\(this\.ports, /);
    expect(mailService).toMatch(/minutesPiece\(this\.ports, /);
    expect(microsoft).toContain('buildMessageWithAttachment(');
    // US-021 (D-353) : la messagerie passe par `messageOf` (texte seul, pièce ou invitation), qui appelle la même fabrique.
    expect(mailService).toContain('messageOf(mail)');
    // Les ports de lecture de la messagerie sont ceux de Microsoft 365 (appels imbriqués, droits du compte compris).
    expect(mailHandlers).toMatch(/import \{[^}]*\bports\b[^}]*\} from '\.\.\/microsoft\/handlers'/);
    for (const source of [index, mailHandlers]) expect(source).not.toMatch(/ctx\.app\.call\('meetings\./);
  });

  it('SMTP remet le message avec la pièce quand elle est là : même fabrique que l’aperçu', () => {
    const mail: OutgoingMail = { from: 'projet@exemple.test', to: ['alice@exemple.test'], subject: 'Objet', body: 'Texte', date: '2026-11-20T10:00:00.000Z', messageId: '<abc@exemple.test>' };
    const attachment = { fileName: 'CR-R-1-v1.html', contentType: MINUTES_CONTENT_TYPES.html, content: Buffer.from('<p>CR</p>') };
    const withPiece: OutgoingMail = { ...mail, attachment, boundary: '=_ProjectOS_0123456789abcdef' };
    expect(buildMessageWithAttachment(withPiece, attachment, withPiece.boundary!)).toMatch(/multipart\/mixed/);
    expect(buildMessage(mail)).not.toMatch(/multipart/);
    // Session SMTP : la pièce choisit la fabrique ; une pièce sans frontière est une erreur, jamais un texte seul.
    expect(() => buildMessageWithAttachment(mail, attachment, '')).toThrow(/Frontière du message invalide/);
    // US-021 (D-353) : une seule règle de choix (`messageOf`), à l'aperçu comme dans la session SMTP.
    expect(wire).toContain('const data = messageOf(m)');
    expect(wire).toContain("return m.attachment ? buildMessageWithAttachment(m, m.attachment, m.boundary ?? '') : buildMessage(m);");
    expect(messageOf(withPiece)).toBe(buildMessageWithAttachment(withPiece, attachment, withPiece.boundary!));
    expect(messageOf(mail)).toBe(buildMessage(mail));
    expect(() => messageOf({ ...withPiece, calendar: 'BEGIN:VCALENDAR\r\nMETHOD:REQUEST\r\nEND:VCALENDAR\r\n' })).toThrow(/ne porte pas de pièce jointe/);
  });
});
