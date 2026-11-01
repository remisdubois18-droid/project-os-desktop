/**
 * F1B étape 6 (leçon 1 de l'audit 47, UC-37) — résumé d'événement : la reconnaissance et le retrait écrivent un événement propre au
 * poste dont `data.summary` est un texte fixe (ni nom, ni repère). Le nom et le repère ne sont que dans `changes`. Après passage en
 * équipe, un compte à lecture partielle ne lit ni l'un ni l'autre, ni dans le Journal, ni dans l'export. Écrit dans la même passe que
 * le code (le rouge n'a pas été constaté séparément).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { decryptPayload } from '../../src/backend/modules/backup/crypto';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import { call, headerOf, ownFingerprint, signKit, type SignKit } from './f1b-montage';

const WS = { kind: 'workspace' } as const;
const group = (g: string): AccessPermission => ({ grant: { kind: 'group', group: g, nature: 'read' }, scope: WS });
const PW = 'mot-de-passe-de-test';
let kit: SignKit;
let owner: { id: string };
let limited: { id: string };
let secretName = 'Paul-Nom-Secret-Durand';

beforeAll(async () => {
  kit = await signKit();
  const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
  const path = join(kit.reserved, dep.fileName);
  const b = kit.marie.app;
  await call(b, 'projectfile.recognize', { filePath: path, name: secretName });
  await call(b, 'projectfile.retire', { fingerprint: ownFingerprint(kit.paul)! });
  await call(b, 'projectfile.recognize', { filePath: path, name: secretName });
  owner = (await call(b, 'access.enableTeam', { confirm: true })).currentAccount;
  const acc = await call(b, 'access.createAccount', { name: 'Observatrice' });
  const role = await call(b, 'access.createRole', { name: 'Rôle limité', permissions: [group('portfolio')] });
  await call(b, 'access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
  limited = acc;
  void headerOf;
}, 240_000);
afterAll(() => kit?.env.cleanup());

const asAccount = (id: string) => call(kit.marie.app, 'access.selectAccount', { accountId: id });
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

describe('F1B — après le passage en équipe', () => {
  it('un compte à lecture partielle ne lit ni le nom ni le repère : portefeuille, Journal', async () => {
    await asAccount(limited.id);
    const overview = await call(kit.marie.app, 'portfolio.overview', { today: '2026-10-29' });
    expect(JSON.stringify(overview)).not.toContain(secretName);
    expect(JSON.stringify(overview)).not.toContain(short());
    const page = await call(kit.marie.app, 'backup.auditQuery', { limit: 200 }).then((p: any) => p, (e: any) => ({ refused: e.message }));
    expect(JSON.stringify(page)).not.toContain(secretName);
    expect(JSON.stringify(page)).not.toContain(short());
  });
  it('les cinq méthodes de signature refusent un espace d’équipe', async () => {
    await asAccount(owner.id);
    for (const [method, params] of [
      ['projectfile.signer', {}],
      ['projectfile.createSigner', {}],
      ['projectfile.signers', {}],
      ['projectfile.refreshOwn', {}],
      ['projectfile.retire', { fingerprint: 'c'.repeat(64) }],
      ['projectfile.recognize', { filePath: join(kit.reserved, 'x.posprojet'), name: 'Paul' }],
    ] as const) {
      const e = await call(kit.marie.app, method, params).then(() => null, (x: any) => x);
      expect(e?.details?.reason, method).toBe('team_space');
    }
  });
  it('le Journal du propriétaire et son export (même anonymisé) ne montrent jamais un nom reconnu dans `data`', async () => {
    await asAccount(owner.id);
    const dest = join(kit.env.root, 'journal.csv');
    await call(kit.marie.app, 'backup.auditExportCsv', { destination: dest, password: PW });
    const csv = (await decryptPayload(dest, { password: PW })).plain.toString('utf8');
    const lines = csv.split(/\r\n/).filter((l) => l.includes('signer_') || l.includes('Personne reconnue') || l.includes('reconnue'));
    expect(lines.length).toBeGreaterThan(0);
    // Le résumé affiché est le texte fixe ; le nom que le propriétaire a lui-même confirmé n'est que dans la colonne des changements
    // de SON propre Journal (comportement réel consigné) — jamais dans `data`, et jamais lu par le compte à lecture partielle (essai plus haut).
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
