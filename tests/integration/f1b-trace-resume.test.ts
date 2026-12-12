/**
 * F1B étape 6 (leçon 1 de l'audit 47, UC-37) — résumé d'événement : la reconnaissance et le retrait écrivent un événement propre au
 * poste dont `data.summary` est un texte fixe (ni nom, ni repère). Le nom et le repère ne sont que dans `changes`. Le Journal et son
 * export ne les montrent jamais dans `data`. Écrit dans la même passe que
 * le code (le rouge n'a pas été constaté séparément).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import { call, headerOf, ownFingerprint, signKit, type SignKit } from './f1b-montage';

const PW = 'mot-de-passe-de-test';
let kit: SignKit;
let secretName = 'Paul-Nom-Secret-Durand';

beforeAll(async () => {
  kit = await signKit();
  const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
  const path = join(kit.reserved, dep.fileName);
  const b = kit.marie.app;
  await call(b, 'projectfile.recognize', { filePath: path, name: secretName });
  await call(b, 'projectfile.retire', { fingerprint: ownFingerprint(kit.paul)! });
  await call(b, 'projectfile.recognize', { filePath: path, name: secretName });
  void headerOf;
}, 240_000);
afterAll(() => kit?.env.cleanup());

const short = (): string => ownFingerprint(kit.paul)!.slice(0, 12).toUpperCase();

describe('F1B — résumé fixe des événements de reconnaissance', () => {
  it('l’événement stocké a un résumé fixe sans nom ni repère, et pas de projet', () => {
    const rows = kit.marie.app.requireSession().db.all<any>("SELECT * FROM events WHERE entity_kind = 'project_signer_out' ORDER BY seq");
    expect(rows.map((r) => r.action)).toEqual(['signer_recognized', 'signer_retired', 'signer_recognized']);
    for (const r of rows) {
      expect(r.project_id).toBeNull();
      const data = JSON.parse(r.data);
      expect(Object.keys(data)).toEqual(['summary']);
      expect(JSON.stringify(data)).not.toContain(secretName);
      expect(JSON.stringify(data)).not.toContain(short());
    }
  });
});

describe('F1B — Journal et export', () => {
  it('le Journal du propriétaire et son export (même anonymisé) ne montrent jamais un nom reconnu dans `data`', async () => {
    const dest = join(kit.env.root, 'journal.csv');
    await call(kit.marie.app, 'backup.auditExportCsv', { destination: dest, password: PW });
    const csv = (await decryptPayload(dest, { password: PW })).plain.toString('utf8');
    const lines = csv.split(/\r\n/).filter((l) => l.includes('signer_') || l.includes('Personne reconnue') || l.includes('reconnue'));
    expect(lines.length).toBeGreaterThan(0);
    // Le résumé affiché est le texte fixe ; le nom que le propriétaire a lui-même confirmé n'est que dans la colonne des changements
    // de SON propre Journal (comportement réel consigné) — jamais dans `data`.
    expect(lines.some((l) => l.includes('Une personne a été reconnue sur ce poste'))).toBe(true);
    for (const l of lines) expect(l.match(/\{[^{}]*"summary"[^{}]*\}/g)?.join('') ?? '').not.toContain(secretName);
    const out = join(kit.env.root, 'export.json');
    await call(kit.marie.app, 'backup.exportData', { destination: out, plain: true, privacy: { anonymizeOthers: true } });
    const text = readFileSync(out, 'utf8');
    // Comportement réel consigné (demande 7 de la fiche) : `project_signers.label` est une donnée du poste, emportée par l'export même anonymisé.
    expect(text.includes(secretName)).toBe(true);
    expect(text).not.toContain('pkcs8');
    expect(text).not.toContain('signing-key');
  });
});
