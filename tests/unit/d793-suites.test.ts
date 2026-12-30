/** D-793, D-794 : suites du projet, ce que la clôture propose de garder, rappels et droits. */
import { describe, expect, it } from 'vitest';
import type { FieldValues, Item, Link } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { closureRemaining, closureRemainingLines } from '../../src/core/domain/closure-remaining';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { followupDeadlines, followupDraft, followupProposals, followupsOverview, followupType, followupWritable, resolveFollowupsConfig, validateFollowupsConfig, withRecommendedFollowups } from '../../src/core/followups';
import { withRecommendedIncome } from '../../src/core/income';
import { vatOf } from '../../src/core/vat';
import { blankMethod } from '../../src/core/methods/builtin';
import { phasesMethod_1_15_0 } from '../../src/core/methods/builtin/phases-1.15.0';
import { phasesMethod_1_16_0 } from '../../src/core/methods/builtin/phases-1.16.0';
import { simpleMethod_1_17_0 } from '../../src/core/methods/builtin/simple-1.17.0';
import { simpleMethod_1_18_0 } from '../../src/core/methods/builtin/simple-1.18.0';

const TODAY = '2026-12-28';
const def = phasesMethod_1_16_0;
const config = resolveFollowupsConfig(def).config!;
let seq = 0;
function item(typeKey: string, title: string, fields: FieldValues = {}, state: string | null = null, extra: Partial<Item> = {}): Item {
  seq++;
  return { id: `id-${seq}`, projectId: 'p', typeKey, ref: `${typeKey.slice(0, 2).toUpperCase()}-${seq}`, title, state, fields, phase: null, origin: { kind: 'manual' }, rev: 1, createdAt: '', createdBy: 't', updatedAt: '', updatedBy: 't', deletedAt: null, ...extra } as Item;
}
const relates = (a: Item, b: Item) => ({ id: `l-${a.id}`, projectId: 'p', fromId: a.id, toId: b.id, kind: 'relates' }) as unknown as Link;
const offered = (items: Item[], links: Link[] = []) => followupProposals(def, config, items, links, TODAY);

describe('exemple et réglage', () => {
  it('les deux méthodes fournies portent exactement l’exemple', () => {
    for (const [now, before] of [[phasesMethod_1_16_0, phasesMethod_1_15_0], [simpleMethod_1_18_0, simpleMethod_1_17_0]] as const) {
      const added = withRecommendedFollowups(before);
      expect(now.objectTypes.find((t) => t.key === 'suite')).toEqual(added.objectTypes.find((t) => t.key === 'suite'));
      expect(now.workflows.find((w) => w.key === 'cycle_suite')).toEqual(added.workflows.find((w) => w.key === 'cycle_suite'));
      expect(now.modules!.followups).toEqual(added.modules!.followups);
      expect(validateMethodDefinition(now).issues).toEqual([]);
    }
  });
  it('valide sur une méthode vierge, et ne change plus une fois posé', () => {
    const d = withRecommendedFollowups({ ...blankMethod, key: 'test.b', version: '1.0.0' });
    expect(validateMethodDefinition(d).issues).toEqual([]);
    expect(withRecommendedFollowups(d)).toEqual(d);
  });
  it('refuse un type qui sert déjà, ou sans échéance : il resterait modifiable après la clôture', () => {
    expect(validateFollowupsConfig({ typeKey: 'action' }, def).issues.map((i) => i.message).join()).toContain('a déjà un usage');
    for (const typeKey of ['reserve', 'visite', 'facture', 'marche', 'probleme']) expect(validateFollowupsConfig({ typeKey }, def).issues.map((i) => i.message).join(), typeKey).toContain('a déjà un usage');
    expect(validateFollowupsConfig({ typeKey: 'materiel' }, def).issues.map((i) => i.message).join()).toContain('n’a pas d’échéance');
    expect(followupType({ ...def, modules: { ...def.modules, followups: { typeKey: 'action' } } } as MethodDefinition)).toBeNull();
  });
  it('refuse un champ obligatoire que la clôture ne remplirait pas', () => {
    const strict = structuredClone(def);
    strict.objectTypes.find((t) => t.key === 'suite')!.fields.find((f) => f.key === 'suivi_par')!.required = true;
    expect(validateFollowupsConfig(config, strict).issues.map((i) => i.message).join()).toContain('est obligatoire');
  });
});

describe('ce que la clôture propose', () => {
  it('une seule ligne pour un lot de même garantie, rien pour une garantie passée', () => {
    const screens = ['Écran 1', 'Écran 2'].map((t) => item('materiel', t, { fin_garantie: '2028-01-15' }, def.workflows.find((w) => w.key === 'cycle_materiel')!.initial));
    const past = item('materiel', 'Ancien', { fin_garantie: '2025-01-15' }, def.workflows.find((w) => w.key === 'cycle_materiel')!.initial);
    const [p, ...rest] = offered([...screens, past]);
    expect(rest).toEqual([]);
    expect(p).toMatchObject({ kind: 'garantie', title: 'Fin de garantie de 2 éléments', due: '2028-01-15', sources: screens.map((s) => s.id) });
  });
  it('une réserve à lever, avec sa personne et sa date ; levée, elle n’y est pas', () => {
    const open = item('reserve', 'Joint', { suivi_par: 'Alix Martin', echeance: '2027-02-01' }, 'ouverte');
    const done = item('reserve', 'Porte', {}, 'levee');
    expect(offered([open, done])).toMatchObject([{ kind: 'reserve', due: '2027-02-01', owner: 'Alix Martin', sources: [open.id] }]);
  });
  it('sans personne ni date, la réserve prend celles de l’action qui la lève', () => {
    const open = item('reserve', 'Joint', {}, 'ouverte');
    const action = item('action', 'Lever', { responsable: 'Dominique Petit', echeance: '2027-01-10' }, 'a_faire');
    expect(offered([open, action], [relates(action, open)])).toMatchObject([{ due: '2027-01-10', owner: 'Dominique Petit' }]);
  });
  it('deux dates d’un même type : deux lignes à part, et jamais deux fois le même élément', () => {
    const twice = { ...config, dates: [{ typeKey: 'risque', dateField: 'a' }, { typeKey: 'risque', dateField: 'b' }] };
    const read = (a: string, b: string) => followupProposals(def, twice, [item('risque', 'Toit', { a, b })], [], TODAY);
    expect(new Set(read('2027-05-01', '2028-05-01').map((p) => p.key)).size).toBe(2);
    expect(read('2027-05-01', '2027-05-01').map((p) => p.sources.length)).toEqual([1]);
  });
  it('une facture à payer, son reste et son échéance ; payée, annulée ou soldée en plusieurs fois, elle n’y est pas (D-1411)', () => {
    const due = item('facture', 'Peinture', { montant: 1200, retenue_garantie: 60, date_echeance: '2027-01-31' }, 'recue');
    expect(offered([due])).toMatchObject([
      { kind: 'autre', title: 'Facture à payer : Peinture', due: '2027-01-31', detail: expect.stringMatching(/Reste à payer : 1\s140,00 €\.$/), sources: [due.id] },
      { kind: 'somme', title: 'Retenue de garantie à rendre : Peinture', due: null, detail: expect.stringMatching(/Montant retenu : 60,00 €\.$/) },
    ]);
    const paid = item('facture', 'Payée', { montant: 100, date_paiement: '2026-12-01' }, 'payee');
    const dropped = item('facture', 'Annulée', { montant: 100 }, def.workflows.find((w) => w.key === 'cycle_facture')!.states.find((x) => x.category === 'cancelled')!.key);
    expect(offered([paid, dropped])).toEqual([]);
    expect(offered([item('facture', 'Sans montant', {}, 'recue')])).toMatchObject([{ title: 'Facture à payer : Sans montant', detail: expect.stringContaining('Montant non écrit.') }]);
  });
  it('un avoir pas encore réglé se dit comme une somme à recevoir du fournisseur', () => {
    expect(offered([item('facture', 'Retour', { montant: -80, outil_avoir: true }, 'recue')])).toMatchObject([{ title: 'Avoir à régler : Retour', detail: expect.stringMatching(/^Avoir .*À recevoir du fournisseur : 80,00 €\.$/) }]);
  });
  it('TVA gérée : ce qui reste à payer se dit en TTC, comme sur l’écran des factures', () => {
    const vat = vatOf({ outil_tva_suivi: 'ht', outil_tva_saisie: 'ht', outil_tva_taux: 20 });
    expect(followupProposals(def, config, [item('facture', 'Peinture', { montant: 100 }, 'recue')], [], TODAY, vat)).toMatchObject([{ detail: expect.stringContaining('Reste à payer : 120,00 € TTC.') }]);
  });
  it('argent à recevoir : la somme attendue, le justificatif d’abord, et le solde accordé que rien ne prévoit', () => {
    const d = withRecommendedIncome(def);
    const read = (items: Item[]) => followupProposals(d, config, items, [], TODAY).map((p) => [p.title, p.due, p.detail.split(/\. (?=Reste|Accordé|À remettre|Montant)/).slice(1).join(' | ').replace(/\s/g, ' ')]);
    const granted = item('financement', 'Subvention', { montant: 10000 }, 'accorde');
    const line = (title: string, fields: FieldValues, state = 'demandee') => item('somme_a_recevoir', title, { financement: granted.id, ...fields }, state);
    expect(read([granted, line('Acompte', { montant: 4000, deja_recu: 4000 }, 'recue'), line('Solde', { montant: 6000, deja_recu: 1000, attendue_le: '2027-03-01' })])).toEqual([['Somme à recevoir : Solde', '2027-03-01', 'Reste à recevoir : 5 000,00 €, attendu le 01/03/2027.']]);
    expect(read([granted, line('Solde', { montant: 10000, attendue_le: '2027-03-01', justificatif_avant: '2027-02-01' })])).toEqual([['Justificatif à remettre : Solde', '2027-02-01', 'À remettre avant le 01/02/2027 | Reste à recevoir : 10 000,00 €, attendu le 01/03/2027.']]);
    expect(read([granted, line('Acompte', { montant: 4000, deja_recu: 4000 }, 'recue')])).toEqual([['Solde à recevoir : Subvention', null, 'Accordé et pas encore reçu : 6 000,00 €.']]);
    expect(read([granted, line('Reste', {})])).toEqual([['Somme à recevoir : Reste', null, 'Montant non écrit.']]);
    // Rien d'accordé, ou tout reçu : rien à attendre.
    const asked = item('financement', 'Demandée', { montant: 500 }, 'demande');
    expect(read([asked, item('somme_a_recevoir', 'Attendue', { financement: asked.id, montant: 500 }, 'prevue'), item('financement', 'Soldé', { montant: 900 }, 'solde')])).toEqual([]);
    // Le justificatif suit la même règle, sauf si une somme est déjà versée.
    const proof = (fields: FieldValues) => read([asked, item('somme_a_recevoir', 'Avance', { financement: asked.id, montant: 500, justificatif_avant: '2027-02-01', ...fields }, 'prevue')]).map((r) => r[0]);
    expect([proof({}), proof({ deja_recu: 200 })]).toEqual([[], ['Justificatif à remettre : Avance']]);
    expect(read([item('financement', 'Participation', {}, 'accorde')])).toEqual([['Solde à recevoir : Participation', null, 'Montant non écrit.']]);
  });
  it('un avoir côté recettes se rend, et ne grossit pas le solde à recevoir', () => {
    const d = withRecommendedIncome(def);
    const granted = item('financement', 'Subvention', { montant: 10000 }, 'accorde');
    const line = (title: string, montant: number) => item('somme_a_recevoir', title, { financement: granted.id, montant }, 'demandee');
    const titles = (items: Item[]) => followupProposals(d, config, items, [], TODAY).map((p) => [p.title, p.detail.replace(/\s/g, ' ').split('. ').at(-1)]);
    expect(titles([granted, line('Versement', 10000), line('Trop facturé', -500)])).toEqual([['Avoir à rendre : Trop facturé', 'À rendre : 500,00 €.'], ['Somme à recevoir : Versement', 'Reste à recevoir : 10 000,00 €.']]);
  });
  it('un élément déjà relié à une suite n’est pas proposé deux fois', () => {
    const open = item('reserve', 'Joint', {}, 'ouverte');
    const suite = item('suite', 'Réserve à lever : Joint', {}, 'terminee');
    expect(offered([open, suite], [relates(suite, open)])).toEqual([]);
  });
  it('ni un élément supprimé, ni une copie reçue', () => {
    expect(offered([item('reserve', 'A', {}, 'ouverte', { deletedAt: '2026-01-01' }), item('reserve', 'B', {}, 'ouverte', { copy: true })])).toEqual([]);
  });
  it('le brouillon ne remplit que les champs de la méthode', () => {
    expect(followupDraft(def, config, { kind: 'reserve', title: 'T', detail: 'D', due: '2027-02-01', owner: 'Alix Martin' })).toEqual({ typeKey: 'suite', title: 'T', fields: { echeance: '2027-02-01', suivi_par: 'Alix Martin', detail: 'D', nature: 'reserve' } });
  });
});

describe('suivi, rappels et droits', () => {
  const late = item('suite', 'Contrat', { echeance: '2026-12-01' }, 'a_suivre');
  const soon = item('suite', 'Garantie', { echeance: '2027-01-20', nature: 'garantie' }, 'a_suivre');
  const later = item('suite', 'Résultat', { echeance: '2027-12-01' }, 'a_suivre');
  const done = item('suite', 'Finie', { echeance: '2026-12-01' }, 'terminee');
  it('range par échéance et compte', () => {
    const o = followupsOverview(def, config, [later, done, soon, late], TODAY);
    expect(o.open.map((l) => l.status)).toEqual(['late', 'soon', 'later']);
    expect(o.counts).toEqual({ open: 3, late: 1, soon: 1, done: 1 });
  });
  it('rappelle celles qui viennent ; le retard est déjà pris par le calcul commun', () => {
    expect(followupDeadlines(def, [late, soon, later, done], TODAY, undefined as never).map((d) => d.title)).toEqual(['Suite du projet : Garantie']);
  });
  it('la clôture ne les compte pas parmi ce qui n’est plus suivi, et dit qu’elles restent', () => {
    const r = closureRemaining(def, [late, soon, done], TODAY);
    expect(r).toMatchObject({ open: 0, overdue: 0, followups: 2 });
    expect(closureRemainingLines(r)).toEqual(['2 suites du projet restent suivies dans « Rappels » après la clôture.']);
  });
  it('se modifie projet clôturé, jamais sur une copie, un projet rendu ou supprimé', () => {
    const ok = (p: object) => followupWritable({ status: 'closed', ...p } as never, def, 'suite');
    expect(ok({})).toBe(true);
    for (const p of [{ copy: true }, { handedBack: { to: null, at: '' } }, { deletedAt: '2026-01-01' }]) expect(ok(p)).toBe(false);
  });
});
