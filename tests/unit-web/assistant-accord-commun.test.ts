/**
 * Accord donné en branchant l'assistant (`ConsentBlock`, commun aux quatre façons de brancher) : le réglage des données est commun à
 * toutes les connexions. L'écran part donc du réglage en place, ne l'écrit que si le choix change, et nomme les connexions dont
 * l'accord sera à redonner. Écrans réels joués sans navigateur (`ecran-vivant`).
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DataClassesState } from '../../src/core/contracts/api/assistantSettings';
import type { ProviderConfig } from '../../src/core/contracts/api/providers';
import { DATA_CLASSES, type DataClassKey } from '../../src/core/providers/data-classes';
import { ToastProvider } from '../../src/renderer/components/toast';
import { CLASS_TEXT, ConsentBlock } from '../../src/renderer/features/providers/AssistantConnections';
import { KeySetup } from '../../src/renderer/features/providers/KeySetup';
import { Ecran, ecran, PontEssai } from './ecran-vivant';

const config = (over: Partial<ProviderConfig> = {}): ProviderConfig =>
  ({ id: 'c-neuve', providerId: 'anthropic', label: 'Claude', baseUrl: 'https://api.anthropic.com', model: 'modele-a', destination: 'api.anthropic.com', sendsOutside: true, hasKey: true, enabled: false, consent: null, rev: 3, archivedAt: null, capability: 'chat', options: { models: [{ id: 'modele-a', source: 'listed' }] }, lastTest: { ok: true, current: true, steps: [] }, verification: null, ...over }) as unknown as ProviderConfig;

const LONG: DataClassKey = 'project.long-text';
const PERSONNES: DataClassKey = 'project.people';
const MONTANTS: DataClassKey = 'project.amounts';

/** Réglage en place (`null` : jamais réglé) et données couvertes par l'accord d'une autre connexion activée. */
let enPlace: DataClassKey[] | null;
let couvertes: DataClassKey[];
let lisible: boolean;
const reglage = (): DataClassesState => ({
  classes: DATA_CLASSES.map((c) => ({ key: c.key, label: c.label, description: c.description, allowed: enPlace?.includes(c.key) ?? false })),
  setAt: enPlace ? '2026-12-20T09:00:00.000Z' : null,
  setBy: enPlace ? 'Camille' : null,
  accords: [{ configId: 'c-autre', label: 'IA du réseau', destination: 'ia.exemple', sendsOutside: true, covered: (enPlace ?? []).filter((k) => couvertes.includes(k)), missing: (enPlace ?? []).filter((k) => !couvertes.includes(k)), by: null, at: null }],
});
const pont = new PontEssai((method, params) => {
  const p = params as { classes: DataClassKey[] };
  if (method === 'assistantSettings.dataClasses') {
    if (!lisible) throw Object.assign(new Error('Lecture impossible.'), { code: 'INTERNAL' });
    return reglage();
  }
  if (method === 'assistantSettings.setDataClasses') {
    enPlace = p.classes;
    return reglage();
  }
  if (method === 'assistantSettings.acceptDataClasses') return reglage();
  if (method === 'providers.enable') return config({ enabled: true });
  if (method === 'providers.usage') return [];
  throw new Error(`Méthode non servie par l’essai : ${method}`);
});

let e: Ecran;
const ouvrir = async () => {
  const run = (fn: () => Promise<void>) => fn();
  e = await ecran(createElement(ConsentBlock, { config: config(), busy: false, run, title: 'Ce qui peut partir' }));
};
const coches = () => [LONG, PERSONNES, MONTANTS].filter((k) => e.champ(CLASS_TEXT[k].slice(0, 12)).props.checked);
const activer = async () => {
  await e.cocher('J’accepte');
  await e.clic('Activer l’assistant');
};
const appels = () => pont.appels.filter((a) => a.method !== 'assistantSettings.dataClasses').map((a) => [a.method, (a.params as { classes?: unknown }).classes]);

beforeEach(() => {
  enPlace = null;
  couvertes = [];
  lisible = true;
  pont.appels.length = 0;
});
afterEach(() => e.quitter());

describe('réglage des données, commun à toutes les connexions', () => {
  it('réglage en place : ses cases sont cochées ; sans changement, activer ne le réécrit pas et ne nomme personne', async () => {
    enPlace = [MONTANTS];
    couvertes = [MONTANTS];
    await ouvrir();
    expect(coches()).toEqual([MONTANTS]);
    expect(e.texte()).toContain('Ce choix vaut pour toutes les connexions.');
    expect(e.texte()).not.toContain('IA du réseau');
    await activer();
    expect(appels()).toEqual([
      ['providers.enable', undefined],
      ['assistantSettings.acceptDataClasses', [MONTANTS]],
    ]);
    expect(enPlace).toEqual([MONTANTS]);
  });

  it('minimum choisi : aucune case cochée, et l’activation ne l’élargit pas', async () => {
    enPlace = [];
    await ouvrir();
    expect(coches()).toEqual([]);
    await activer();
    expect(appels()).toEqual([['providers.enable', undefined]]);
  });

  it('choix changé : la connexion dont l’accord sera à redonner est nommée avant, puis le réglage est écrit', async () => {
    enPlace = [MONTANTS];
    couvertes = [MONTANTS];
    await ouvrir();
    await e.cocher('Descriptions et textes longs');
    expect(e.texte(e.avec('data-accords-again')[0]!)).toContain('IA du réseau');
    // Retirer une donnée ne demande aucun nouvel accord aux autres.
    await e.cocher('Descriptions et textes longs', false);
    await e.cocher('Montants', false);
    expect(e.avec('data-accords-again')).toHaveLength(0);
    await e.cocher('Montants');
    await e.cocher('Descriptions et textes longs');
    await activer();
    expect(appels()).toEqual([
      ['providers.enable', undefined],
      ['assistantSettings.setDataClasses', [LONG, MONTANTS]],
      ['assistantSettings.acceptDataClasses', [LONG, MONTANTS]],
    ]);
  });

  it('jamais réglé : textes longs et personnes proposés, et les connexions déjà activées sont nommées', async () => {
    await ouvrir();
    expect(coches()).toEqual([LONG, PERSONNES]);
    expect(e.texte(e.avec('data-accords-again')[0]!)).toContain('IA du réseau');
    await activer();
    expect(appels()).toContainEqual(['assistantSettings.setDataClasses', [LONG, PERSONNES]]);
  });

  it('réglage illisible : ni case ni activation, l’échec est dit', async () => {
    lisible = false;
    await ouvrir();
    expect(e.balises((b) => b.type === 'input')).toHaveLength(1);
    await e.cocher('J’accepte');
    expect(e.bouton('Activer l’assistant').props.disabled).toBe(true);
    expect(e.texte()).toContain('Lecture impossible.');
  });
});

describe('mots affichés', () => {
  it('« statut », comme sur la fiche', async () => {
    await ouvrir();
    expect(e.texte()).toContain('son titre, son statut, son étape');
    expect(e.texte()).toContain('que les titres, statuts et dates');
    expect(e.texte()).not.toMatch(/\bétats?\b/);
  });

  it.each([
    ['anthropic', 'https://api.anthropic.com', 'Anthropic'],
    ['openai', 'https://api.openai.com/v1', 'OpenAI'],
  ])('liste des modèles d’une clé %s : « lue chez »', async (providerId, baseUrl, company) => {
    enPlace = [];
    const c = config({ providerId, baseUrl, enabled: true, consent: { assistants: ['project'] } as never });
    e = await ecran(createElement(ToastProvider, null, createElement(KeySetup, { configs: [c], onChanged: () => undefined })));
    expect(e.texte()).toContain(`Liste lue chez ${company}.`);
    expect(e.texte()).not.toContain('auprès de');
  });
});
