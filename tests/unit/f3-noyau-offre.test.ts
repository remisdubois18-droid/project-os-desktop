import { describe, expect, it } from 'vitest';
import { parseProjectFileHeader, displayText } from '../../src/core/domain/project-file';
import { PROJECT_FILE_FORMAT } from '../../src/core/contracts/project-file';
import { judgeMotive, judgeRecipient, motiveRequired, isAddressedTo, parseRelayOffer, relayFileName, isRealDate } from '../../src/core/domain/project-relay';
import { isListableName } from '../../src/core/domain/project-file';
import type { RelayOffer } from '../../src/core/contracts/project-relay';

const HEAD = '0192f000-0000-7000-8000-000000000001';
const RELAY = '0192f000-0000-7000-8000-00000000aaaa';
const offer = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  v: 1,
  kind: 'give',
  relayId: RELAY,
  from: { id: 'paul-id', name: 'Paul' },
  to: { id: 'marie-id', name: 'Marie' },
  until: '2026-11-14',
  inReplyTo: null,
  headEventId: HEAD,
  takeover: false,
  ...over,
});

describe('F3 noyau : lecture de l’offre (parseRelayOffer)', () => {
  it('accepte une offre valide dont headEventId est la tête', () => {
    expect(parseRelayOffer(offer(), HEAD)).toMatchObject({ kind: 'give', relayId: RELAY });
  });

  it.each([
    ['champ inconnu', offer({ extra: 1 })],
    ['type faux', offer({ takeover: 'oui' })],
    ['relayId non UUID', offer({ relayId: '../x' })],
    ['relayId en majuscules', offer({ relayId: RELAY.toUpperCase() })],
    ['inReplyTo hostile', offer({ kind: 'return', inReplyTo: '..\\x', until: null })],
    ['nom au-dessus de la borne', offer({ from: { id: 'p', name: 'x'.repeat(201) } })],
    ['identifiant au-dessus de la borne', offer({ from: { id: 'x'.repeat(65), name: 'Paul' } })],
    ['date impossible', offer({ until: '2026-02-30' })],
    ['date mal formée', offer({ until: '14/11/2026' })],
    ['headEventId qui n’est pas la tête', offer({ headEventId: 'autre' })],
    ['retour sans réponse', offer({ kind: 'return', inReplyTo: null, until: null })],
    ['don qui répond à un don', offer({ inReplyTo: RELAY })],
    ['retour avec date de fin', offer({ kind: 'return', inReplyTo: RELAY, until: '2026-11-14' })],
    ['version inconnue', offer({ v: 2 })],
  ])('lit comme absente : %s', (_n, value) => {
    expect(parseRelayOffer(value, HEAD)).toBeNull();
  });

  it('lit comme absente une offre sans tête d’historique, absente ou qui n’est pas un objet', () => {
    expect(parseRelayOffer(offer(), null)).toBeNull();
    for (const v of [undefined, null, 'x', 4, [], [offer()]]) expect(parseRelayOffer(v, HEAD)).toBeNull();
  });

  it('une clé __proto__ n’est jamais lue (JSON.parse la crée comme clé propre)', () => {
    expect(parseRelayOffer(JSON.parse('{"__proto__":{"x":1},"v":1}'), HEAD)).toBeNull();
  });

  it('les cas __proto__, 4 Kio et non-objet font refuser le fichier entier par l’en-tête (F1A), non par parseRelayOffer', () => {
    const header = (relay: unknown): string =>
      JSON.stringify({
        format: PROJECT_FILE_FORMAT,
        formatVersion: 1,
        createdAt: '2026-10-30T10:00:00.000Z',
        createdBy: { id: 'a', name: 'Paul' },
        appVersion: '1',
        origin: { workspaceId: 'w', workspaceName: 'W' },
        project: { id: 'p', name: 'P', code: 'P1', status: 'active', methodKey: 'm', methodVersion: '1' },
        schema: { migrations: [] },
        history: { events: 0, head: null },
        counts: {},
        body: { bytes: 0, sha256: 'a'.repeat(64) },
        relay,
      }) + '\n';
    expect(parseProjectFileHeader(header({ ok: 1 })).ok).toBe(true);
    expect(parseProjectFileHeader(header(JSON.parse('{"__proto__":{"a":1}}'))).ok).toBe(false);
    expect(parseProjectFileHeader(header({ big: 'x'.repeat(5000) })).ok).toBe(false);
    expect(parseProjectFileHeader(header('texte')).ok).toBe(false);
  });
});

describe('F3 noyau : dates réelles', () => {
  it('le 30 février, le 29 février d’une année non bissextile et un mois 13 n’existent pas', () => {
    expect(isRealDate('2026-02-30')).toBe(false);
    expect(isRealDate('2027-02-29')).toBe(false);
    expect(isRealDate('2028-02-29')).toBe(true);
    expect(isRealDate('2026-13-01')).toBe(false);
    expect(isRealDate('2026-11-14')).toBe(true);
  });
});

describe('F3 noyau : règle du motif', () => {
  const me = { id: 'marie-id', name: 'Marie' };
  const give = (over: Record<string, unknown> = {}): RelayOffer => parseRelayOffer(offer(over), HEAD)!;

  it('pas de motif pour un don adressé à ce poste (par identifiant, puis par nom à la casse et aux espaces près)', () => {
    expect(motiveRequired(give(), me, new Set())).toBe(false);
    expect(motiveRequired(give({ to: { name: '  MARIE  ' } }), { id: 'autre', name: 'marie' }, new Set())).toBe(false);
    expect(isAddressedTo(give({ to: { name: 'Marie  Curie' } }), { id: 'x', name: 'marie curie' })).toBe(true);
  });

  it('motif requis : don adressé à une autre personne, don sans destinataire, fichier sans offre, retour d’un relais qui n’est pas le nôtre', () => {
    expect(motiveRequired(give({ to: { id: 'lea-id', name: 'Léa' } }), me, new Set())).toBe(true);
    expect(motiveRequired(give({ to: null }), me, new Set())).toBe(true);
    expect(motiveRequired(null, me, new Set())).toBe(true);
    const ret = parseRelayOffer(offer({ kind: 'return', inReplyTo: RELAY, until: null }), HEAD)!;
    expect(motiveRequired(ret, me, new Set())).toBe(true);
    expect(motiveRequired(ret, me, new Set(['autre']))).toBe(true);
  });

  it('pas de motif pour le retour d’un de nos relais', () => {
    const ret = parseRelayOffer(offer({ kind: 'return', inReplyTo: RELAY, until: null }), HEAD)!;
    expect(motiveRequired(ret, me, new Set([RELAY]))).toBe(false);
  });

  it('juge le motif : 2, 3, 500 et 501 caractères, contrôles, forme d’UUID', () => {
    expect(judgeMotive('ab')).toEqual({ ok: false, reason: 'motive_invalid' });
    expect(judgeMotive('abc')).toEqual({ ok: true, value: 'abc' });
    expect(judgeMotive('x'.repeat(500)).ok).toBe(true);
    expect(judgeMotive('x'.repeat(501))).toEqual({ ok: false, reason: 'motive_invalid' });
    expect(judgeMotive('   ')).toEqual({ ok: false, reason: 'motive_required' });
    expect(judgeMotive(undefined)).toEqual({ ok: false, reason: 'motive_required' });
    expect(judgeMotive('  Paul est absent  ')).toEqual({ ok: true, value: 'Paul est absent' });
    for (const bad of ['a\u0000bc', 'ab\ncd', 'ab‮cd', 'ab\u0085cd', 'ab\ud800cd']) expect(judgeMotive(bad), JSON.stringify(bad)).toEqual({ ok: false, reason: 'motive_invalid' });
    expect(judgeMotive(`repris, voir ${RELAY}`)).toEqual({ ok: false, reason: 'motive_invalid' });
    expect(judgeMotive(`repris, voir ${RELAY.toUpperCase()}`)).toEqual({ ok: false, reason: 'motive_invalid' });
  });

  it('compte les caractères et non les unités UTF-16', () => {
    expect(judgeMotive('😀'.repeat(500)).ok).toBe(true);
    expect(judgeMotive('😀'.repeat(501)).ok).toBe(false);
  });

  it('juge le nom du destinataire : nettoyé et coupé, jamais en forme d’UUID', () => {
    expect(judgeRecipient(undefined)).toEqual({ ok: true, value: null });
    expect(judgeRecipient('   ')).toEqual({ ok: true, value: null });
    expect(judgeRecipient('Marie')).toEqual({ ok: true, value: 'Marie' });
    expect(judgeRecipient(RELAY)).toEqual({ ok: false, reason: 'recipient_invalid' });
    const hostile = judgeRecipient(`‮Marie${'x'.repeat(10_000)}`);
    expect(hostile.ok && hostile.value !== null && [...hostile.value].length <= 120 && !/‮/.test(hostile.value)).toBe(true);
    if (hostile.ok && hostile.value) expect(displayText(hostile.value)).toBe(hostile.value);
  });
});

describe('F3 noyau : nom de fichier de don et de retour', () => {
  const sha = 'ab'.repeat(32);
  it('a la forme décidée et reste un nom listable', () => {
    const give = relayFileName('give', 'Déménagement', '2026-10-30T10:00:00.000Z', sha, RELAY);
    expect(give).toBe('20261030-Déménagement-abababab-don-0000aaaa.posprojet'.replace('0000aaaa', RELAY.replace(/-/g, '').slice(-8)));
    expect(isListableName(give)).toBe(true);
    expect(relayFileName('return', 'Déménagement', '2026-10-30T10:00:00.000Z', sha, RELAY)).toMatch(/-retour-[0-9a-f]{8}\.posprojet$/);
  });
  it.each(['CON', 'a/b', 'a\\b', '..', 'x'.repeat(200), 'nom.', '‮gpj', 'AUX.txt'])('reste portable et listable pour %j', (name) => {
    const n = relayFileName('give', name, '2026-10-30', sha, RELAY);
    expect(isListableName(n)).toBe(true);
    expect(n.length).toBeLessThanOrEqual(255);
  });
  it('un identifiant de relais hostile ne passe jamais dans le nom', () => {
    const n = relayFileName('give', 'P', '2026-10-30', sha, '../../etc');
    expect(n).toMatch(/-don-00000000\.posprojet$/);
  });
  it('est idempotent sur plusieurs centaines de milliers de noms (le nom portable ne change plus au second passage)', () => {
    let seed = 7;
    const rnd = (): number => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    const alphabet = ['a', 'Z', ' ', '.', '/', '\\', ':', '*', '😀', 'é', '‮', '\u0000', '-', '_', 'CON', ' .'];
    for (let i = 0; i < 300_000; i++) {
      let name = '';
      const len = Math.floor(rnd() * 12);
      for (let j = 0; j < len; j++) name += alphabet[Math.floor(rnd() * alphabet.length)];
      const once = relayFileName('give', name, '2026-10-30', sha, RELAY);
      const stem = once.replace(/^\d{8}-/, '').replace(/-[0-9a-f]{8}-don-[0-9a-f]{8}\.posprojet$/, '');
      const twice = relayFileName('give', stem, '2026-10-30', sha, RELAY);
      if (twice !== once) throw new Error(`non idempotent pour ${JSON.stringify(name)}: ${once} / ${twice}`);
    }
  }, 120_000);
});
