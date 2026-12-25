/** Fichier de l'équipe reçu par morceaux (D-538) : écrit au bon endroit, et repris après une coupure. Sous Windows, un fichier ouvert en ajout ne se raccourcit pas. */
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { writePart } from '../../src/backend/modules/team/files/own-disk';

let dossier: string;
beforeEach(() => void (dossier = mkdtempSync(join(tmpdir(), 'pos-morceaux-'))));
afterEach(() => rmSync(dossier, { recursive: true, force: true }));

describe('writePart', () => {
  it('morceaux l’un après l’autre, le premier crée le fichier', async () => {
    const path = join(dossier, 'recu');
    await writePart(path, 0, Buffer.from('AAAA'));
    await writePart(path, 4, Buffer.from('BBBB'));
    await writePart(path, 8, Buffer.from('CC'));
    expect(readFileSync(path, 'utf8')).toBe('AAAABBBBCC');
  });

  it('un morceau écrit à moitié avant une coupure est remplacé, rien ne reste après', async () => {
    const path = join(dossier, 'recu');
    await writePart(path, 0, Buffer.from('AAAA'));
    appendFileSync(path, 'xxxxxxx');
    await writePart(path, 4, Buffer.from('BB'));
    expect(readFileSync(path, 'utf8')).toBe('AAAABB');
    await writePart(path, 0, Buffer.from('Z'));
    expect(readFileSync(path, 'utf8')).toBe('Z');
  });
});
