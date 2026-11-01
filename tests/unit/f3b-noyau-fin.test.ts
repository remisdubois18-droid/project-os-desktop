/**
 * F3B partie B — fin de prêt calculée depuis les en-têtes du dossier partagé (fonction pure `endNoticesOf`). Essais écrits AVANT
 * le code (constatés rouges : module absent), puis verts. Aucune comparaison de dates entre postes ; seuls comptent l'identifiant
 * de l'offre de CE poste, le nombre d'événements du dernier état commun et l'auteur du fichier.
 */
import { describe, expect, it } from 'vitest';
import { END_NOTICE_ID, endNoticesOf, type EndEntry, type EndProfile, type EndRelay } from '../../src/core/domain/relay-end';

const OFFER = '11111111-1111-4111-8111-111111111111';
const RELAY = '22222222-2222-4222-8222-222222222222';
const SHA = 'a'.repeat(64);
const me: EndProfile = { id: 'paul-id', names: ['Paul', 'Paul D.'] };
const relay = (over: Partial<EndRelay> = {}): EndRelay => ({ id: RELAY, projectId: 'p1', projectName: 'Déménagement', offerId: OFFER, counterpartName: 'Marie', stateEvents: 10, ...over });
const entry = (over: { by?: { id: string; name: string }; projectId?: string; events?: number; sha?: string; status?: string; offer?: Partial<NonNullable<NonNullable<EndEntry['summary']>['relay']>> | null }): EndEntry => ({
  status: over.status ?? 'ok',
  summary: {
    projectId: over.projectId ?? 'p1',
    createdBy: over.by ?? { id: 'marie-id', name: 'Marie' },
    events: over.events ?? 12,
    bodySha256: over.sha ?? SHA,
    relay:
      over.offer === null
        ? null
        : { kind: 'return', relayId: '33333333-3333-4333-8333-333333333333', fromName: 'Marie', inReplyTo: OFFER, takeover: false, ...over.offer },
  },
});
const run = (r: EndRelay[], e: EndEntry[], closed: string[] = []) => endNoticesOf(r, e, me, new Set(closed));

describe('F3B — fin de prêt calculée (noyau pur)', () => {
  it('rendu : un retour qui répond à MON offre (identifiant de l’offre de ce poste), de la contrepartie', () => {
    const [n] = run([relay()], [entry({})]);
    expect(n).toMatchObject({ kind: 'returned', relayId: RELAY, projectId: 'p1', fromName: 'Marie', projectName: 'Déménagement' });
    expect(n!.id).toBe(`${RELAY}:returned:${SHA}`);
    expect(END_NOTICE_ID.test(n!.id)).toBe(true);
    expect(n!.text).toBe('Un fichier du dossier partagé dit que Marie vous a rendu le projet « Déménagement ». Ouvrez « Partage de projets » pour le reprendre.');
  });

  it('repris : un fichier d’une autre personne pour le même projet, plus récent que le dernier état commun', () => {
    const [n] = run([relay()], [entry({ by: { id: 'lea-id', name: 'Léa' }, events: 11, offer: { kind: 'give', takeover: true, inReplyTo: null } })]);
    expect(n).toMatchObject({ kind: 'taken_over', fromName: 'Léa' });
    expect(n!.id).toBe(`${RELAY}:taken_over:${SHA}`);
    expect(n!.text).toBe('Un fichier du dossier partagé dit que Léa a repris le projet « Déménagement » à la place de Marie.');
  });

  it('un ancien fichier de reprise d’un cycle antérieur (autant d’événements ou moins) ne produit rien', () => {
    const old = (events: number) => entry({ by: { id: 'lea-id', name: 'Léa' }, events, offer: { kind: 'give', takeover: true, inReplyTo: null } });
    expect(run([relay()], [old(10)])).toEqual([]);
    expect(run([relay()], [old(3)])).toEqual([]);
    // Dernier état commun inconnu : rien n’est affirmé.
    expect(run([relay({ stateEvents: null })], [old(50)])).toEqual([]);
  });

  it('aucune preuve : copie « Enregistrer », fichier ordinaire, retour à un autre prêt, d’une autre personne que la contrepartie', () => {
    expect(run([relay()], [entry({ offer: { kind: 'copy', inReplyTo: null } })])).toEqual([]);
    expect(run([relay()], [entry({ offer: null })])).toEqual([]);
    expect(run([relay()], [entry({ offer: { inReplyTo: '44444444-4444-4444-8444-444444444444' } })])).toEqual([]);
    expect(run([relay()], [entry({ offer: { fromName: 'Quelqu’un d’autre' } })])).toEqual([]);
  });

  it('un fichier du même auteur que ce poste (même identifiant, ou ancien nom, ou renommage) ne dit rien', () => {
    expect(run([relay()], [entry({ by: { id: 'paul-id', name: 'Marie' } })])).toEqual([]);
    expect(run([relay()], [entry({ by: { id: 'autre-id', name: 'Paul' } })])).toEqual([]);
    expect(run([relay()], [entry({ by: { id: 'autre-id', name: 'Paul D.' } })])).toEqual([]);
  });

  it('projet différent, fichier incomplet, code de contrôle hors forme : aucun message', () => {
    expect(run([relay()], [entry({ projectId: 'p2' })])).toEqual([]);
    expect(run([relay()], [entry({ status: 'incomplete' }), entry({ status: 'too-big' })])).toEqual([]);
    expect(run([relay()], [entry({ sha: 'xyz' }), entry({ sha: 'A'.repeat(64) })])).toEqual([]);
    expect(run([relay()], [{ status: 'not-project-file', summary: null }])).toEqual([]);
  });

  it('priorité : « rendu » avant « repris », un seul message par relais ; message fermé absent', () => {
    const taken = entry({ by: { id: 'lea-id', name: 'Léa' }, events: 11, sha: 'b'.repeat(64), offer: { kind: 'give', takeover: true, inReplyTo: null } });
    const back = entry({});
    const both = run([relay()], [taken, back]);
    expect(both).toHaveLength(1);
    expect(both[0]!.kind).toBe('returned');
    expect(run([relay()], [taken, back], [`${RELAY}:returned:${SHA}`])).toEqual([]);
  });

  it('plusieurs prêts : un message par prêt, dans l’ordre des prêts, chacun avec son projet', () => {
    const r2 = relay({ id: '55555555-5555-4555-8555-555555555555', projectId: 'p2', projectName: 'Autre', offerId: '66666666-6666-4666-8666-666666666666' });
    const out = run([relay(), r2], [entry({}), entry({ projectId: 'p2', sha: 'c'.repeat(64), offer: { inReplyTo: r2.offerId } })]);
    expect(out.map((n) => n.projectName)).toEqual(['Déménagement', 'Autre']);
  });

  it('noms hostiles : nettoyés, bornés, idempotents (displayText) ; aucune forme d’UUID ne fuit dans l’identifiant', () => {
    const hostile = `Ma‮re\u0000\n${'x'.repeat(500)}`;
    const [n] = run([relay({ counterpartName: hostile })], [entry({ offer: { fromName: hostile } })]);
    expect(n).toBeDefined();
    expect(n!.text).not.toMatch(/[‮\u0000\n]/);
    expect(n!.fromName.length).toBeLessThan(200);
    expect(n!.id.length).toBeLessThanOrEqual(110);
    const again = run([relay({ counterpartName: n!.fromName })], [entry({ offer: { fromName: n!.fromName } })]);
    expect(again[0]!.fromName).toBe(n!.fromName);
  });

  it('une contrepartie inconnue (prêt sans destinataire) n’empêche pas un retour qui répond à mon offre', () => {
    const [n] = run([relay({ counterpartName: null })], [entry({ offer: { fromName: 'Marie' } })]);
    expect(n?.kind).toBe('returned');
  });

  it('ne lit aucune date : le résultat ne dépend que des identifiants et du nombre d’événements', () => {
    const e = entry({}) as any;
    e.summary.createdAt = '1999-01-01';
    e.modifiedAt = '1999-01-01';
    expect(run([relay()], [e])).toHaveLength(1);
  });
});
