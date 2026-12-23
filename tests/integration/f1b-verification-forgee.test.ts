/**
 * F1B étape 4 — fichiers forgés : un fichier n'est cru que si sa signature est juste ET d'une personne reconnue. Chaque refus :
 * raison stable, phrase française qui ne recopie aucune valeur du fichier, rien d'écrit (espace, coffre, dossiers), autres projets
 * intacts. Rejoués chez un second poste (Léa) qui ne reconnaît personne.
 * Essais écrits dans la même passe que le code (le rouge n'a pas été constaté séparément) ; mutations faites : voir le Journal.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { forge, setForgeSigner, setCell, table } from './f1a-montage';
import { call, failure, headerOf, joinFile, ownFingerprint, plant, resign, rewriteHeader, signKit, split, stationState, type SignKit, type SignStation } from './f1b-montage';

let kit: SignKit;
let good = '';
let gift = '';
let ownP = '';
beforeAll(async () => {
  kit = await signKit({ lea: true });
  const dep = await call(kit.paul.app, 'projectfile.deposit', { projectId: kit.seed.projectId, plain: true });
  good = join(kit.reserved, dep.fileName);
  // Le projet de Paul est prêté à Marie : un fichier qui porte une offre (to, until, relayId, headEventId).
  const g = await call(kit.paul.app, 'projectfile.give', { projectId: kit.seed.projectId, plain: true, to: 'Marie', until: '2026-11-14' });
  gift = join(kit.reserved, g.fileName);
  // Marie et Léa se reconnaissent de leur côté ; Marie reconnaît Paul et Léa, Léa ne reconnaît personne.
  await call(kit.lea!.app, 'projectfile.createSigner', {});
  ownP = join(kit.env.root, 'lea.posprojet');
  await call(kit.lea!.app, 'projectfile.build', { projectId: (await call(kit.lea!.app, 'projects.create', { name: 'Chez Léa', code: 'LEA', methodKey: 'exemple.demenagement' })).id, filePath: ownP, plain: true });
  await call(kit.marie.app, 'projectfile.recognize', { filePath: good, name: 'Paul' });
  await call(kit.marie.app, 'projectfile.recognize', { filePath: ownP, name: 'Léa' });
  setForgeSigner(kit.paul.vault.inner);
}, 240_000);
afterAll(() => kit?.env.cleanup());

const NAMES = /Déménagement|Paul|Marie|Léa|Espace de (?!travail)/;
let n = 0;
const copyOf = (src: string): string => plant(kit, `20261030-copie-${++n}-aaaaaaaa.posprojet`, readFileSync(src));

/** Refus attendu de l'aperçu, rien d'écrit, phrase sans valeur du fichier. */
async function refused(s: SignStation, path: string, reasons: string | string[]): Promise<void> {
  const before = stationState(kit, s);
  const e = await failure(call(s.app, 'projectfile.inspect', { filePath: path }));
  expect(Array.isArray(reasons) ? reasons : [reasons], `${e.code} ${e.message}`).toContain(e.details?.reason);
  expect(e.message).toMatch(/[a-zé]{4}/);
  expect(e.message).not.toMatch(NAMES);
  expect(e.message).not.toMatch(/[0-9a-f]{12}/);
  expect(JSON.stringify(e.details ?? {})).not.toMatch(NAMES);
  expect(stationState(kit, s)).toBe(before);
}

describe('F1B — la signature est jugée avant tout', () => {
  it('un fichier signé par un inconnu : « signer_unknown », même quand tout le reste est bon', async () => {
    await refused(kit.lea!, good, 'signer_unknown');
    await refused(kit.lea!, gift, 'signer_unknown');
  });
  it('un fichier de Paul est accepté de Marie (reconnu) et de Paul lui-même (« mine »)', async () => {
    expect((await call(kit.marie.app, 'projectfile.inspect', { filePath: good })).signature).toMatchObject({ state: 'recognized', name: 'Paul', nameConfirmed: true });
    expect((await call(kit.paul.app, 'projectfile.inspect', { filePath: good })).signature).toMatchObject({ state: 'mine', fingerprint: ownFingerprint(kit.paul) });
  });
  it('fausse signature avec la bonne clé publique : « signature_invalid », chez Marie comme chez Léa', async () => {
    const p = copyOf(good);
    rewriteHeader(p, (h) => ({ ...h, signature: { ...h.signature, signature: randomBytes(64).toString('base64') } }), null);
    await refused(kit.marie, p, 'signature_invalid');
    await refused(kit.lea!, p, 'signature_invalid');
  });
  it('la signature d’un autre fichier collée sur celui-ci (autre projet, autre corps, autre offre) : « signature_invalid »', async () => {
    const donor = headerOf(good).signature;
    // autre projet : le fichier de Léa porte la signature de Paul
    const other = copyOf(ownP);
    rewriteHeader(other, (h) => ({ ...h, signature: donor }), null);
    await refused(kit.marie, other, 'signature_invalid');
    // autre offre : le don porte la signature d’un enregistrement ordinaire du même projet
    const offer = copyOf(gift);
    rewriteHeader(offer, (h) => ({ ...h, signature: donor }), null);
    await refused(kit.marie, offer, 'signature_invalid');
  });
  it.each([
    ['createdAt', (h: any) => ({ ...h, createdAt: '2026-10-29T08:00:00.000Z' })],
    ['createdBy.id', (h: any) => ({ ...h, createdBy: { ...h.createdBy, id: '00000000-0000-4000-8000-000000000000' } })],
    ['createdBy.name', (h: any) => ({ ...h, createdBy: { ...h.createdBy, name: 'Quelqu’un d’autre' } })],
    ['appVersion', (h: any) => ({ ...h, appVersion: '9.9.9' })],
    ['origin', (h: any) => ({ ...h, origin: { ...h.origin, workspaceName: 'Un autre Espace de travail' } })],
    ['project', (h: any) => ({ ...h, project: { ...h.project, name: 'Autre nom' } })],
    ['schema', (h: any) => ({ ...h, schema: { migrations: [...h.schema.migrations, 'x.0001'] } })],
    ['history', (h: any) => ({ ...h, history: { ...h.history, events: h.history.events + 1 } })],
    ['counts', (h: any) => ({ ...h, counts: { ...h.counts, items: h.counts.items + 1 } })],
    ['body.bytes', (h: any) => ({ ...h, body: { ...h.body, bytes: h.body.bytes + 1 } })],
    ['body.sha256', (h: any) => ({ ...h, body: { ...h.body, sha256: 'a'.repeat(64) } })],
    ['relay.to', (h: any) => ({ ...h, relay: { ...h.relay, to: { name: 'Léa' } } })],
    ['relay.until', (h: any) => ({ ...h, relay: { ...h.relay, until: '2027-01-01' } })],
    ['relay.relayId', (h: any) => ({ ...h, relay: { ...h.relay, relayId: '11111111-1111-4111-8111-111111111111' } })],
    ['relay.headEventId', (h: any) => ({ ...h, relay: { ...h.relay, headEventId: '22222222-2222-4222-8222-222222222222' } })],
  ])('en-tête modifié après la signature (%s) : « signature_invalid »', async (_name, change) => {
    const p = copyOf(gift);
    rewriteHeader(p, change, null);
    await refused(kit.marie, p, 'signature_invalid');
  });
  it('l’ordre des clés et les espaces ne sont pas une modification : le message signé est canonique', async () => {
    const { header, bodyText } = split(readFileSync(good));
    const shuffled = JSON.stringify(Object.fromEntries(Object.entries(header).reverse()), null, 1).replace(/\n\s*/g, ' ');
    const p = plant(kit, `20261030-ordre-${++n}-aaaaaaaa.posprojet`, Buffer.from(`${shuffled}\n${bodyText}`));
    expect((await call(kit.marie.app, 'projectfile.inspect', { filePath: p })).signature.state).toBe('recognized');
  });
  it('membre « signature » mal formé : « signature_invalid » (algorithme, champ en plus, clé trop courte, base64 non canonique)', async () => {
    const bad: Array<(s: any) => any> = [
      (s) => ({ ...s, alg: 'ed448' }),
      (s) => ({ ...s, extra: 1 }),
      (s) => ({ ...s, publicKey: s.publicKey.slice(0, 40) }),
      (s) => ({ ...s, signature: s.signature.replace(/==$/, 'B=') }),
      (s) => ({ ...s, v: 2 }),
      () => 'texte',
      () => null,
      () => [],
    ];
    for (const m of bad) {
      const p = copyOf(good);
      rewriteHeader(p, (h) => ({ ...h, signature: m(h.signature) }), null);
      await refused(kit.marie, p, 'signature_invalid');
    }
  });
  it('clés interdites dans l’en-tête (« __proto__ ») : le fichier est refusé en entier', async () => {
    const { header, bodyText } = split(readFileSync(good));
    const text = JSON.stringify(header).replace('"relay"', '"__proto__"').replace('{"format"', '{"__proto__":{"x":1},"format"');
    const p = plant(kit, `20261030-proto-${++n}-aaaaaaaa.posprojet`, Buffer.from(`${text}\n${bodyText}`));
    const e = await failure(call(kit.marie.app, 'projectfile.inspect', { filePath: p }));
    expect(['not_project_file', 'signature_invalid']).toContain(e.details.reason);
  });
});

describe('F1B — versions et signatures absentes', () => {
  const v1 = (h: any) => {
    const { signature: _s, ...r } = h;
    void _s;
    return { ...r, formatVersion: 1 };
  };
  it('version 1 sans signature : « unsigned » (conduite à tenir dans la phrase)', async () => {
    const p = copyOf(good);
    rewriteHeader(p, v1, null);
    await refused(kit.marie, p, 'unsigned');
    expect(((await failure(call(kit.marie.app, 'projectfile.inspect', { filePath: p }))).message)).toMatch(/enregistrer de nouveau/);
  });
  it('version 1 qui porte un membre « signature » : refusée (aucune version 1 signée n’existe)', async () => {
    const p = copyOf(good);
    rewriteHeader(p, (h) => ({ ...h, formatVersion: 1 }), null);
    await refused(kit.marie, p, 'signature_invalid');
  });
  it('version 2 sans membre « signature » : « unsigned »', async () => {
    const p = copyOf(good);
    rewriteHeader(p, (h) => {
      const { signature: _s, ...r } = h;
      void _s;
      return r;
    }, null);
    await refused(kit.marie, p, 'unsigned');
  });
  it('version 3 : « too_new » (mettez le logiciel à jour), avant la signature', async () => {
    const p = copyOf(good);
    rewriteHeader(p, (h) => ({ ...h, formatVersion: 3 }), null);
    await refused(kit.marie, p, 'too_new');
  });
});

describe('F1B — le corps, seulement pour un signataire reconnu', () => {
  it('corps modifié, en-tête et signature intacts : « altered »', async () => {
    const { header, bodyText } = split(readFileSync(good));
    const p = plant(kit, `20261030-corps-${++n}-aaaaaaaa.posprojet`, Buffer.from(`${JSON.stringify(header)}\n${bodyText.replace('Réserver', 'Réservez')}`));
    await refused(kit.marie, p, 'altered');
  });
  it('tailles et empreintes discordantes dans un en-tête resigné par Paul : « truncated » / « altered », jamais d’effet sur la liste', async () => {
    const p = copyOf(good);
    rewriteHeader(p, (h) => ({ ...h, body: { ...h.body, bytes: h.body.bytes + 50 } }), kit.paul);
    await refused(kit.marie, p, 'truncated');
    const q = copyOf(good);
    rewriteHeader(q, (h) => ({ ...h, body: { ...h.body, sha256: 'b'.repeat(64) } }), kit.paul);
    await refused(kit.marie, q, 'altered');
    const list = await call(kit.marie.app, 'projectfile.list', {});
    expect(list.entries.length).toBeGreaterThan(3);
    expect(list.entries.filter((e: any) => e.signature?.state === 'recognized').length).toBeGreaterThan(2);
  });
  it('signature bonne et reconnue, fichier coupé : « truncated » d’abord', async () => {
    const bytes = readFileSync(good);
    const p = plant(kit, `20261030-coupe-${++n}-aaaaaaaa.posprojet`, bytes.subarray(0, bytes.length - 200));
    await refused(kit.marie, p, 'truncated');
    await refused(kit.lea!, p, 'signer_unknown'); // chez Léa, le corps n’est même pas regardé
  });
  it('en-tête coupé dans la signature : le fichier entier est refusé', async () => {
    const bytes = readFileSync(good);
    const cut = bytes.indexOf('"signature":{') + 40;
    const p = plant(kit, `20261030-entete-${++n}-aaaaaaaa.posprojet`, bytes.subarray(0, cut));
    const e = await failure(call(kit.marie.app, 'projectfile.inspect', { filePath: p }));
    expect(['not_project_file', 'truncated']).toContain(e.details.reason);
  });
  it('un événement daté plus d’un jour dans l’avenir, réécrit puis resigné par un poste reconnu : « clock_ahead »', async () => {
    const p = join(kit.env.root, 'avenir.posprojet');
    writeFileSync(
      p,
      forge(readFileSync(good), (body) => {
        const t = table(body, 'events');
        setCell(t, t.rows.length - 1, 'at', '2027-06-01T10:00:00.000Z');
      }),
    );
    const planted = plant(kit, `20261030-avenir-${++n}-aaaaaaaa.posprojet`, readFileSync(p));
    await refused(kit.marie, planted, 'clock_ahead');
  });
  it('signé par un poste reconnu mais au corps hostile : toute la chaîne de F1A refuse comme avant', async () => {
    const hostile = [
      (body: any) => setCell(table(body, 'events'), 0, 'project_id', '33333333-3333-4333-8333-333333333333'),
      (body: any) => setCell(table(body, 'projects'), 0, 'status', 'inconnu'),
    ];
    for (const m of hostile) {
      const p = plant(kit, `20261030-hostile-${++n}-aaaaaaaa.posprojet`, forge(readFileSync(good), (body, h) => { m(body); void h; }));
      await refused(kit.marie, p, ['hostile', 'altered']);
    }
  });
  it('mutation de contrôle : un fichier forgé resigné par un poste que Marie ne connaît pas n’est jamais lu au-delà de l’en-tête', async () => {
    const stranger = kit.lea!;
    const p = copyOf(good);
    // Corps remplacé par du texte quelconque, longueur et empreinte annoncées justes, resigné par Léa (inconnue de Paul).
    const body = 'pas du json du tout';
    rewriteHeader(p, (h) => ({ ...h, body: { bytes: Buffer.byteLength(body), sha256: createHash('sha256').update(body).digest('hex') } }), stranger);
    writeFileSync(p, joinFile(headerOf(p), body));
    await refused(kit.paul, p, 'signer_unknown');
    // Le même fichier chez Marie, qui reconnaît Léa : le corps est alors lu, et refusé par F1A.
    await refused(kit.marie, p, 'hostile');
  });
});

describe('F1B — un second poste qui ne reconnaît personne', () => {
  it('tous les fichiers valides de Paul sont ceux d’un inconnu pour Léa, les faux sont des faux', async () => {
    const out = join(kit.env.root, 'cas');
    mkdirSync(out, { recursive: true });
    copyFileSync(good, join(out, 'a.posprojet'));
    await refused(kit.lea!, join(out, 'a.posprojet'), 'signer_unknown');
    const fake = copyOf(good);
    rewriteHeader(fake, (h) => ({ ...h, createdAt: '2026-10-29T08:00:00.000Z' }), null);
    await refused(kit.lea!, fake, 'signature_invalid');
  });
  it('« apply » et « take » refusent aussi : rien n’est repris d’un inconnu', async () => {
    const before = stationState(kit, kit.lea!);
    const sha = headerOf(good).body.sha256;
    const fp = ownFingerprint(kit.paul)!;
    const a = await failure(call(kit.lea!.app, 'projectfile.apply', { filePath: good, expected: { bodySha256: sha, signerFingerprint: fp } }));
    expect(a.details.reason).toBe('signer_unknown');
    const t = await failure(call(kit.lea!.app, 'projectfile.take', { filePath: gift, expected: { bodySha256: sha, offerId: null, motiveRequired: true, signerFingerprint: fp }, motive: 'je reprends pour voir' }));
    expect(t.details.reason).toBe('signer_unknown');
    expect(stationState(kit, kit.lea!)).toBe(before);
  });
});
void resign;
