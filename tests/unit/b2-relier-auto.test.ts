/**
 * B2 (UC-24) — « Relier automatiquement les champs de même nom » : règle pure de `auto-bindings.ts`, sur le catalogue réel
 * des données (`sourceCatalog`). Une proposition visible, jamais une écriture : la règle ne fait que calculer.
 */
import { describe, expect, it } from 'vitest';
import type { Binding, TemplateSlot } from '../../src/core/contracts/api/documents';
import { autoBind, autoBindSummary } from '../../src/core/documents/auto-bindings';
import { sourceCatalog } from '../../src/core/documents/sources';
import { champsMethod } from '../fixtures/modeles-champs/method';

const def = champsMethod();
const docType = structuredClone(def.objectTypes.find((t) => t.key === 'note')!);
docType.fields.push({ key: 'description', label: 'Description', type: 'longtext' });
const catalog = sourceCatalog(def, docType);

const scalar = (slot: string): TemplateSlot => ({ slot, kind: 'scalar', columns: [], occurrences: 1 });
const list = (slot: string): TemplateSlot => ({ slot, kind: 'list', columns: ['titre'], occurrences: 1 });
const bound = (slot: string, source = 'project.name'): Binding => ({ slot, kind: 'scalar', source, label: 'déjà' }) as Binding;
const run = (slots: TemplateSlot[], existing: Binding[] = []) => autoBind(slots, existing, catalog.scalars);
const sourceOf = (r: ReturnType<typeof run>, slot: string) => (r.bindings.find((b) => b.slot === slot) as { source?: string } | undefined)?.source;

describe('liaison par le nom', () => {
  it('un nom qui est la clé d’un champ du document est relié', () => {
    const r = run([scalar('redacteur'), scalar('nature')]);
    expect(sourceOf(r, 'redacteur')).toBe('doc.fields.redacteur');
    expect(sourceOf(r, 'nature')).toBe('doc.fields.nature');
    expect(r.linked.map((l) => l.slot)).toEqual(['redacteur', 'nature']);
  });

  it('accents, casse et ponctuation ne comptent pas : échéance, Echeance, ECHEANCE → le même champ', () => {
    const r = run([scalar('échéance'), scalar('Echeance'), scalar('ECHEANCE')]);
    for (const s of ['échéance', 'Echeance', 'ECHEANCE']) expect(sourceOf(r, s), s).toBe('doc.fields.echeance');
  });

  it('le nom peut être le libellé après « — » : reference → référence du document', () => {
    expect(sourceOf(run([scalar('reference')]), 'reference')).toBe('doc.ref');
  });

  it('aucun nom de source ne correspond (projet) : non relié, dit parmi les restants', () => {
    const r = run([scalar('projet')]);
    expect(r.bindings).toEqual([]);
    expect(r.remaining).toEqual(['projet']);
  });

  it('plusieurs sources de même nom (description : projet et document) : non reliée, dite avec ses choix', () => {
    const r = run([scalar('description')]);
    expect(r.bindings).toEqual([]);
    expect(r.ambiguous).toHaveLength(1);
    expect(r.ambiguous[0]!.slot).toBe('description');
    expect(r.ambiguous[0]!.choices).toEqual(expect.arrayContaining(['Projet — Description', 'Note — Description']));
  });

  it('un choix déjà fait n’est jamais écrasé', () => {
    const mine = bound('redacteur', 'project.name');
    const r = run([scalar('redacteur'), scalar('nature')], [mine]);
    expect(r.bindings.find((b) => b.slot === 'redacteur')).toBe(mine);
    expect(r.already).toEqual(['redacteur']);
    expect(sourceOf(r, 'nature')).toBe('doc.fields.nature');
  });

  it('les listes ne sont pas reliées automatiquement (comptées à part)', () => {
    const r = run([list('actions'), scalar('nature')]);
    expect(r.bindings.map((b) => b.slot)).toEqual(['nature']);
    expect(r.lists).toEqual(['actions']);
  });
});

describe('noms non comparables : jamais reliés', () => {
  it.each([['идентификатор'], ['日本語'], ['straße'], ['øre'], ['łódź']])('%s', (name) => {
    const r = run([scalar(name)]);
    expect(r.bindings).toEqual([]);
    expect(r.notComparable).toEqual([name]);
  });

  it('une clé vide n’est reliée ni à une autre clé vide ni à une source au libellé vide ou ponctué', () => {
    const odd = [{ source: 'doc.fields.___', label: '—', group: 'x' }, { source: 'doc.fields.日本語', label: 'Note — …', group: 'x' }, ...catalog.scalars];
    const r = autoBind([scalar('日本語'), scalar('___')], [], odd);
    expect(r.bindings).toEqual([]);
    expect(r.notComparable).toEqual(['日本語', '___']);
  });

  it('deux noms non latins distincts ne sont jamais confondus', () => {
    const r = autoBind([scalar('идентификатор'), scalar('имя')], [], [{ source: 'doc.fields.имя', label: 'Note — имя', group: 'Note' }]);
    expect(r.bindings).toEqual([]);
    expect(r.notComparable).toEqual(['идентификатор', 'имя']);
  });

  it('une source dont le nom est non comparable n’est jamais candidate', () => {
    const r = autoBind([scalar('straße')], [], [{ source: 'doc.fields.stra_e', label: 'Note — Stra e', group: 'Note' }]);
    expect(r.bindings).toEqual([]);
  });
});

describe('résumé', () => {
  it('structure : reliés / ambigus / non comparables / restants / déjà reliés', () => {
    const r = run([scalar('redacteur'), scalar('description'), scalar('日本語'), scalar('projet'), scalar('nature')], [bound('nature')]);
    expect(r.linked.map((l) => l.slot)).toEqual(['redacteur']);
    expect(r.ambiguous.map((a) => a.slot)).toEqual(['description']);
    expect(r.notComparable).toEqual(['日本語']);
    expect(r.remaining).toEqual(['projet']);
    expect(r.already).toEqual(['nature']);
  });

  it('phrase avec accord du nombre', () => {
    const six = run([scalar('redacteur'), scalar('nature'), scalar('echeance'), scalar('montant'), scalar('confidentiel'), scalar('reference'), scalar('projet'), scalar('chose')]);
    expect(autoBindSummary(six)).toContain('6 champs reliés.');
    expect(autoBindSummary(six)).toContain('À relier vous-même : projet, chose.');
    expect(autoBindSummary(run([scalar('nature')]))).toContain('1 champ relié.');
    expect(autoBindSummary(run([scalar('projet')]))).toContain('Aucun champ n’a pu être relié.');
  });

  it('dit les ambigus avec leurs choix, les non comparables, les déjà reliés et les listes', () => {
    const text = autoBindSummary(run([scalar('description'), scalar('日本語'), scalar('nature'), list('actions')], [bound('nature')]));
    expect(text).toContain('Plusieurs données portent ce nom');
    expect(text).toContain('description (Projet — Description ; Note — Description)');
    expect(text).toContain('Ces champs ne peuvent pas être reliés automatiquement : 日本語.');
    expect(text).toContain('1 champ déjà relié, inchangé.');
    expect(text).toContain('Les listes se relient à la main.');
  });
});
