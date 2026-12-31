/** D-1113 : le même message à plusieurs personnes, une par une, contre un pont simulé : adresses séparées, arrêt après deux refus, envoi noté seulement s'il est parti. */
import { beforeEach, describe, expect, it } from 'vitest';
import { sendEachResult } from '../../src/renderer/components/send-by-mail/SendEach';
import { allTold, nextBatch, previewEach, SEND_EACH_MAX, sendEach, targetsOf, type EachPreview } from '../../src/renderer/components/send-by-mail/send-each';

const world = { sent: [] as string[][], calls: [] as string[], refuse: new Set<string>(), unsure: new Set<string>(), twist: (_to: string): Record<string, unknown> => ({}) };
/** Message de la forme rendue par le serveur : le texte en base64, seul relu par l'écran. */
const mime = (to: string, text: string) => `To: ${to}\r\nSubject: x\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${btoa(text)}`;
const ok = (data: unknown) => ({ ok: true as const, data });

(globalThis as unknown as { window: unknown }).window = {
  projectOs: {
    platform: 'linux',
    on: () => () => undefined,
    invoke: async (method: string, p: { to: string[]; subject: string }) => {
      world.calls.push(method);
      if (method === 'connectors.mailPreviewSend') return ok({ fingerprint: `e-${p.to.join('+')}`, message: mime(p.to[0]!, 'Bonjour'), subject: p.subject, to: p.to, from: 'projet@exemple.test', destination: '127.0.0.1', size: 12, ...world.twist(p.to[0]!) });
      if (method === 'connectors.mailSend') {
        if (world.refuse.has(p.to[0]!)) return { ok: false as const, error: { code: 'CONNECTOR', message: 'Refusé par le serveur.' } };
        if (world.unsure.has(p.to[0]!)) return { ok: false as const, error: { code: 'CONFLICT', message: 'Issue inconnue : le message a pu être remis.' } };
        world.sent.push(p.to);
        return ok({ id: 's1' });
      }
      return { ok: false as const, error: { code: 'NOT_FOUND', message: method } };
    },
  },
};

beforeEach(() => Object.assign(world, { sent: [], calls: [], refuse: new Set(), unsure: new Set(), twist: () => ({}) }));

const person = (id: string, email = `${id}@exemple.test`) => ({ id, name: id.toUpperCase(), email });
const prepare = (...ids: string[]): Promise<EachPreview> => previewEach(targetsOf(ids.map((i) => person(i))).map((target) => ({ target, what: { kind: 'smtp' as const, input: { id: 'm1', to: [target.email], subject: 'Point', body: 'Bonjour' } } })));

describe('envoi une personne à la fois', () => {
  it('une adresse commune ne reçoit qu’un message, sans distinguer les majuscules', () => {
    expect(targetsOf([person('a'), person('b', ' A@exemple.test '), person('c')])).toEqual([
      { email: 'a@exemple.test', ids: ['a', 'b'], names: ['A', 'B'] },
      { email: 'c@exemple.test', ids: ['c'], names: ['C'] },
    ]);
  });
  it('préparer n’envoie rien ; chaque message part à une seule adresse, puis se note', async () => {
    const preview = await prepare('a', 'b', 'c');
    expect(world.sent).toEqual([]);
    const marked: string[] = [];
    const r = await sendEach(preview, async (t) => void marked.push(...t.ids));
    expect(world.sent).toEqual([['a@exemple.test'], ['b@exemple.test'], ['c@exemple.test']]);
    expect(marked).toEqual(['a', 'b', 'c']);
    expect([r.sent.length, r.failed.length, r.left.length, r.unmarked.length]).toEqual([3, 0, 0, 0]);
  });
  it('un refus n’arrête pas les autres et ne se note pas ; deux de suite arrêtent tout', async () => {
    world.refuse = new Set(['b@exemple.test', 'd@exemple.test', 'e@exemple.test']);
    const marked: string[] = [];
    const r = await sendEach(await prepare('a', 'b', 'c', 'd', 'e', 'f'), async (t) => void marked.push(...t.ids));
    expect(marked).toEqual(['a', 'c']);
    expect(r.failed.map((f) => f.target.names[0])).toEqual(['B', 'D', 'E']);
    expect(r.left.map((t) => t.names[0])).toEqual(['F']);
    expect(world.calls.filter((c) => c === 'connectors.mailSend')).toHaveLength(5);
  });
  it('un envoi sans réponse du serveur est dit « peut-être parti », jamais « pas envoyé », et chaque refus garde sa cause', async () => {
    world.refuse = new Set(['a@exemple.test']);
    world.unsure = new Set(['c@exemple.test']);
    const r = await sendEach(await prepare('a', 'b', 'c'), async () => undefined);
    const said = sendEachResult(r);
    expect(said).toContain('Peut-être parti pour C');
    expect(said).toContain('Pas envoyé à A : Refusé par le serveur.');
    expect(said).not.toContain('Pas envoyé à C');
  });
  it('un message parti mais pas noté est dit, et l’envoi continue', async () => {
    const r = await sendEach(await prepare('a', 'b'), async (t) => {
      if (t.ids[0] === 'a') throw new Error('fiche changée');
    });
    expect(r.sent).toHaveLength(2);
    expect(r.unmarked.map((t) => t.names[0])).toEqual(['A']);
  });
  it('un aperçu qui dit autre chose, ou adressé à quelqu’un d’autre, arrête tout avant l’envoi', async () => {
    world.twist = (to) => (to.startsWith('b') ? { message: mime(to, 'autre texte') } : {});
    await expect(prepare('a', 'b')).rejects.toThrow('ne sont pas tous les mêmes');
    world.twist = (to) => (to.startsWith('b') ? { to: ['b@exemple.test', 'z@exemple.test'] } : {});
    await expect(prepare('a', 'b')).rejects.toThrow('ne lui est pas adressé');
    expect(world.sent).toEqual([]);
  });
  it('les premières personnes qui ont une adresse, au plus cent à la fois, puis les suivantes (D-1501)', () => {
    const people = [person('sans', ''), { ...person('deja'), note: 'invitation du 12/03/2027' }, ...Array.from({ length: 130 }, (_, i) => person(`p${i}`)), person('meme', 'p0@exemple.test')];
    const first = nextBatch(people, new Map(), false);
    // Une adresse commune ne compte qu'une fois.
    expect(first.size).toBe(SEND_EACH_MAX + 1);
    expect([first.has('sans'), first.has('deja'), first.has('meme'), first.has('p99'), first.has('p100')]).toEqual([false, false, true, true, false]);
    const sent = new Map([...first].map((id) => [id, 'envoyé']));
    const second = nextBatch(people, sent, allTold(people));
    expect([second.size, second.has('p100'), second.has('deja')]).toEqual([30, true, false]);
    // Tout le monde est servi : une personne prévenue un autre jour n'est pas proposée pour autant.
    const all = new Map([...sent, ...[...second].map((id) => [id, 'envoyé'] as const)]);
    expect([...nextBatch(people, all, allTold(people))]).toEqual([]);
    // Elle l'est quand la fenêtre s'ouvre sur des personnes déjà prévenues, toutes : c'est une relance.
    const told = people.filter((p) => 'note' in p);
    expect([allTold(told), [...nextBatch(told, new Map(), allTold(told))]]).toEqual([true, ['deja']]);
    // Une personne sans adresse reste à prévenir : compléter la sienne ne relance pas les autres.
    expect(allTold(people.filter((p) => 'note' in p || p.id === 'sans'))).toBe(false);
    // Décochées exprès, elles ne reviennent pas à l'envoi suivant.
    expect(nextBatch(people, sent, false, new Set(['p100', 'p101'])).size).toBe(28);
  });
});
