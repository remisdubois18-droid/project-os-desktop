/** BAO-10 étape 1 — bloc `modules.procurement` : validation, contrôle croisé, postes anciens (bloc d'une version future). */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { withRecommendedFinance } from '../../src/core/finance';
// Base figée sans budget : la 1.12.0 en porte un, que l'exemple recommandé ne remplace pas (D-390).
import { simpleMethod_1_11_0 as simpleMethod } from '../../src/core/methods/builtin';
import { recommendedProcurementBlock, resolveProcurementConfig, validateProcurementBlock, validateProcurementConfig, withRecommendedProcurement } from '../../src/core/procurement';

const withFinance = withRecommendedFinance({ ...simpleMethod, key: 'test.bao10', version: '1.0.0' });
const def: MethodDefinition = withRecommendedProcurement(withFinance);

const paths = (block: unknown, d: MethodDefinition | undefined = def) => validateProcurementConfig(block, d).issues.map((i) => i.path);
const messages = (block: unknown, d: MethodDefinition | undefined = def) => validateProcurementConfig(block, d).issues.map((i) => i.message);
const block = () => structuredClone(def.modules!.procurement) as ReturnType<typeof recommendedProcurementBlock>;

describe('validateProcurementConfig', () => {
  it('accepte le bloc de l’exemple', () => {
    expect(validateProcurementConfig(def.modules!.procurement, def).issues).toEqual([]);
    expect(resolveProcurementConfig(def).source).toBe('method');
    expect(resolveProcurementConfig(def).config!.contracts[0]!.typeKey).toBe('marche');
  });

  it('refuse un bloc sans marché, mal formé ou avec une clé inconnue, avec un chemin modules.procurement.…', () => {
    expect(paths({ contracts: [] })).toEqual(['modules.procurement.contracts']);
    expect(paths({ contracts: [{ typeKey: 'marche' }] })).toEqual(['modules.procurement.contracts.0.initialAmountField']);
    expect(paths({ contracts: [{ typeKey: 'Marché', initialAmountField: 'x' }] })).toEqual(['modules.procurement.contracts.0.typeKey']);
    expect(paths({ ...block(), pieces: [{ typeKey: 'devis', kind: 'bon', amountField: 'montant' }] })).toEqual(['modules.procurement.pieces.0.kind']);
    expect(paths({ ...block(), warningRatio: 1.5 })).toEqual(['modules.procurement.warningRatio']);
    expect(paths({ ...block(), thresholds: [{ label: '', amount: 10 }] })).toEqual(['modules.procurement.thresholds.0.label']);
    expect(paths({ ...block(), thresholds: [{ label: 'Seuil', amount: -1 }] })).toEqual(['modules.procurement.thresholds.0.amount']);
    expect(validateProcurementConfig({ ...block(), seuilsLegaux: true }).issues[0]!.path).toBe('modules.procurement');
  });

  it('refuse un type inconnu ou désigné deux fois', () => {
    const b = block();
    b.contracts[0]!.typeKey = 'inconnu';
    expect(messages(b)).toContain('Type d’élément inconnu : inconnu.');
    const twice = { ...block(), suppliers: [{ typeKey: 'marche' }] };
    expect(validateProcurementConfig(twice, def).issues).toContainEqual({ path: 'modules.procurement.suppliers.0.typeKey', message: 'Type désigné deux fois dans le bloc : marche.' });
  });

  it('refuse un champ absent ou de mauvais type', () => {
    const b = block();
    b.contracts[0]!.initialAmountField = 'numero';
    b.contracts[0]!.ceilingField = 'absent';
    expect(validateProcurementConfig(b, def).issues).toEqual([
      { path: 'modules.procurement.contracts.0.initialAmountField', message: 'Montant initial : le champ « Numéro » doit être de type number (actuellement text).' },
      { path: 'modules.procurement.contracts.0.ceilingField', message: 'Plafond : champ « absent » inconnu dans le type « Marché ou contrat ».' },
    ]);
  });

  it('refuse un champ « référence » qui ne vise pas le type de marché', () => {
    const b = block();
    b.amendments![0]!.contractField = 'montant';
    expect(paths(b)).toEqual(['modules.procurement.amendments.0.contractField']);
    const d2 = structuredClone(def);
    d2.objectTypes.find((t) => t.key === 'avenant')!.fields.find((f) => f.key === 'marche')!.refType = 'fournisseur';
    expect(validateProcurementConfig(def.modules!.procurement, d2).issues).toEqual([
      { path: 'modules.procurement.amendments.0.contractField', message: 'Marché : le champ « Marché ou contrat » doit viser un type de marché du bloc (il vise « fournisseur »).' },
    ]);
  });

  it('contrôle les liens propres à la nature des pièces et au budget', () => {
    const b = block();
    b.pieces![0]!.orderField = 'marche'; // devis qui désigne une commande
    b.pieces![2]!.quoteField = 'commande'; // facture qui désigne un devis
    expect(paths(b)).toEqual(['modules.procurement.pieces.0.orderField', 'modules.procurement.pieces.2.quoteField']);
    // Sans budget configuré, une ligne budgétaire désignée est refusée.
    const noFinance = withRecommendedProcurement({ ...simpleMethod, key: 'test.sans', version: '1.0.0' });
    expect(noFinance.objectTypes.find((t) => t.key === 'commande')!.fields.some((f) => f.key === 'ligne_budgetaire')).toBe(false);
    const withLine = { ...(noFinance.modules!.procurement as object), pieces: [{ typeKey: 'commande', kind: 'order', amountField: 'montant', budgetLineField: 'marche' }] };
    expect(messages(withLine, noFinance)).toEqual(['Ligne budgétaire : la méthode ne configure pas de budget valide (partie « budget » du bloc « modules.finance »).']);
  });

  it('préavis sans date de fin : refusé', () => {
    const d2 = structuredClone(def);
    const t = d2.objectTypes.find((x) => x.key === 'marche')!;
    delete t.roles!.due;
    expect(paths(d2.modules!.procurement, d2)).toEqual(['modules.procurement.contracts.0.noticeDaysField']);
  });
});

describe('postes anciens et lecture tolérante', () => {
  it('resolveProcurementConfig ne lève jamais : un bloc d’une version future donne « configuration invalide »', () => {
    const future = structuredClone(def);
    future.modules!.procurement = { ...block(), cleDUneVersionFuture: { x: 1 } };
    let state: ReturnType<typeof resolveProcurementConfig> | undefined;
    expect(() => (state = resolveProcurementConfig(future))).not.toThrow();
    expect(state!.config).toBeNull();
    expect(state!.source).toBe('method');
    expect(state!.issues[0]!.path).toBe('modules.procurement');
    for (const weird of [null, 42, 'texte', [], { contracts: 'x' }]) {
      const d = structuredClone(def);
      d.modules!.procurement = weird;
      expect(() => resolveProcurementConfig(d)).not.toThrow();
      expect(resolveProcurementConfig(d).config).toBeNull();
    }
  });

  it('sans bloc : non configuré', () => {
    expect(resolveProcurementConfig(simpleMethod)).toEqual({ config: null, source: 'none', issues: [] });
  });

  it('validateProcurementBlock : sans définition, forme seule ; définition invalide refusée', () => {
    expect(validateProcurementBlock({ contracts: [{ typeKey: 'x', initialAmountField: 'y' }] })).toEqual([]);
    expect(validateProcurementBlock({ contracts: [{ typeKey: 'x', initialAmountField: 'y' }] }, def)).toEqual([{ path: 'modules.procurement.contracts.0.typeKey', message: 'Type d’élément inconnu : x.' }]);
    expect(validateProcurementBlock(block(), { pas: 'une méthode' })).toEqual([{ path: 'definition', message: 'La définition de méthode fournie est invalide.' }]);
  });
});

describe('étape 4 — date de paiement d’une facture (D-270, réponses 3 et 6 ; BAO-8-D15)', () => {
  const indexOf = (b: ReturnType<typeof block>, typeKey: string) => b.pieces!.findIndex((x) => x.typeKey === typeKey);

  it('admise sur une facture, vers un champ `date`', () => {
    const b = block();
    expect(b.pieces![indexOf(b, 'facture')]!.paymentDateField).toBe('date_paiement');
    expect(validateProcurementConfig(b, def).issues).toEqual([]);
    expect(validateProcurementConfig(b, def).config!.pieces!.find((x) => x.typeKey === 'facture')!.paymentDateField).toBe('date_paiement');
  });

  it('refusée sur une commande et sur un devis, au chemin du champ', () => {
    for (const typeKey of ['commande', 'devis']) {
      const b = block();
      const i = indexOf(b, typeKey);
      b.pieces![i] = { ...b.pieces![i]!, paymentDateField: 'date_piece' };
      expect(validateProcurementConfig(b, def).issues).toEqual([{ path: `modules.procurement.pieces.${i}.paymentDateField`, message: 'Date de paiement : seule une facture est payée.' }]);
    }
  });

  it('refusée vers un champ `text` ou vers un champ absent', () => {
    const d2 = structuredClone(def);
    d2.objectTypes.find((t) => t.key === 'facture')!.fields.push({ key: 'note_paiement', label: 'Note de paiement', type: 'text' });
    const b = block();
    const i = indexOf(b, 'facture');
    b.pieces![i] = { ...b.pieces![i]!, paymentDateField: 'note_paiement' };
    expect(validateProcurementConfig(b, d2).issues).toEqual([
      { path: `modules.procurement.pieces.${i}.paymentDateField`, message: 'Date de paiement : le champ « Note de paiement » doit être de type date (actuellement text).' },
    ]);
    b.pieces![i] = { ...b.pieces![i]!, paymentDateField: 'absent' };
    expect(validateProcurementConfig(b, d2).issues).toEqual([{ path: `modules.procurement.pieces.${i}.paymentDateField`, message: 'Date de paiement : champ « absent » inconnu dans le type « Facture ».' }]);
  });
});
