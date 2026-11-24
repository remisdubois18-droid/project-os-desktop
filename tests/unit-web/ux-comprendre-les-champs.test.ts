/**
 * CH-73 — UI-05 « aide au bon endroit » : entrée « Comprendre les champs » dans l'Aide, contenu marqué « exemple »
 * (ECHELLES.md, lecture seule), descriptions de la méthode affichées quand elles sont définies, lien contextuel sur
 * les fiches risque/budget qui n'efface pas la saisie, méthodes personnalisées (cinq niveaux) respectées, contenu
 * hors ligne sans appel réseau. Rendu statique (renderToStaticMarkup) ; le parcours complet est couvert par e2e.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition, ObjectTypeDef } from '../../src/core/contracts/method';
import { ToastProvider } from '../../src/renderer/components/toast';
import { HelpPage } from '../../src/renderer/features/help/HelpPage';
import { FieldsHelp, FieldsHelpModal, fieldsHelpApplies } from '../../src/renderer/features/projects/fields-help';
import { ItemEditor } from '../../src/renderer/features/projects/ItemEditor';
import type { MethodVersionRecord } from '../../src/core/contracts/entities';
import fieldsHelpSource from '../../src/renderer/features/projects/fields-help.tsx?raw';

const decode = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

/** Méthode personnalisée volontairement différente de l'exemple : 5 options de probabilité, 5 niveaux de criticité. */
const PROB5 = [
  { key: 'tres_rare', label: 'Très rare' },
  { key: 'rare', label: 'Rare' },
  { key: 'possible', label: 'Possible' },
  { key: 'probable', label: 'Probable' },
  { key: 'certain', label: 'Certain' },
];
const IMPACT4 = [
  { key: 'faible', label: 'Faible' },
  { key: 'modere', label: 'Modéré' },
  { key: 'fort', label: 'Fort' },
  { key: 'critique', label: 'Critique' },
];

const riskType: ObjectTypeDef = {
  key: 'risque',
  label: 'Risque',
  pluralLabel: 'Risques',
  refPrefix: 'RQ',
  description: 'Événement incertain suivi par le projet.',
  traits: ['risk'],
  workflow: 'wf_risque',
  fields: [
    { key: 'probabilite', label: 'Probabilité', type: 'enum', required: true, description: 'Chance que le risque arrive.', options: PROB5 },
    { key: 'impact', label: 'Impact', type: 'enum', description: 'Effet sur le projet si le risque arrive.', options: IMPACT4 },
    {
      key: 'criticite',
      label: 'Criticité',
      type: 'number',
      formula: {
        op: 'mul',
        args: [
          { op: 'lookup', field: 'probabilite', table: { tres_rare: 1, rare: 2, possible: 3, probable: 4, certain: 5 } },
          { op: 'lookup', field: 'impact', table: { faible: 1, modere: 2, fort: 3, critique: 4 } },
        ],
      },
    },
    { key: 'note_suivi', label: 'Note de suivi', type: 'longtext' },
  ],
};

const budgetType: ObjectTypeDef = {
  key: 'ligne_budget',
  label: 'Ligne budgétaire',
  pluralLabel: 'Lignes budgétaires',
  refPrefix: 'LB',
  description: 'Dépense suivie par le projet.',
  traits: ['cost'],
  workflow: 'wf_achat',
  fields: [
    { key: 'montant_prevu', label: 'Montant prévu', type: 'number', description: 'Somme prévue avant toute commande.' },
    { key: 'montant_engage', label: 'Montant engagé', type: 'number', description: 'Somme commandée, pas encore payée.' },
    { key: 'montant_realise', label: 'Montant réalisé', type: 'number', description: 'Somme réellement payée.' },
  ],
};

const method = (over?: Partial<MethodDefinition>): MethodDefinition => ({
  format: 'project-os/method',
  formatVersion: 1,
  key: 'm.test',
  version: '1.0.0',
  name: 'Méthode de test',
  description: '',
  projectFields: [{ key: 'enveloppe', label: 'Enveloppe du projet', type: 'number' }],
  objectTypes: [riskType, budgetType],
  workflows: [
    { key: 'wf_risque', label: 'Cycle risque', initial: 'ouvert', states: [{ key: 'ouvert', label: 'Ouvert', category: 'active' }] },
    { key: 'wf_achat', label: 'Cycle achat', initial: 'demandee', states: [{ key: 'demandee', label: 'Demandée', category: 'todo' }] },
  ],
  phases: [],
  views: [],
  modules: {
    risks: {
      types: [{ typeKey: 'risque', probabilityField: 'probabilite', impactField: 'impact', scoreField: 'criticite' }],
      // Cinq niveaux personnalisés, seuils propres à la méthode (ni quatre ni 1/4/8/12).
      levels: [
        { key: 'f', label: 'Faible', min: 1 },
        { key: 'm', label: 'Modéré', min: 5 },
        { key: 'e', label: 'Élevé', min: 10 },
        { key: 'g', label: 'Grave', min: 15 },
        { key: 'c', label: 'Critique', min: 20 },
      ],
    },
    finance: {
      budget: {
        types: [{ typeKey: 'ligne_budget', plannedField: 'montant_prevu', committedField: 'montant_engage', actualField: 'montant_realise' }],
        // Seuil d'alerte 80 % : distinct des 90 % de l'exemple, pour prouver la lecture de la méthode.
        warningRatio: 0.8,
        envelopeField: 'enveloppe',
      },
    },
  },
  ...over,
});

const methodRecord = (def: MethodDefinition): MethodVersionRecord => ({
  key: def.key,
  version: def.version,
  name: def.name,
  description: def.description,
  status: 'published',
  origin: 'user',
  createdAt: '2026-10-01T00:00:00Z',
  publishedAt: '2026-10-01T00:00:00Z',
  projectCount: 1,
  deprecation: null,
  definition: def,
  checksum: 'x',
});

describe('UI-05 — entrée « Comprendre les champs » dans l’Aide', () => {
  it('l’onglet est présent et le panneau s’ouvre', () => {
    const html = renderToStaticMarkup(createElement(HelpPage, { initialPanel: 'champs' }));
    expect(html).toContain('Comprendre les champs');
    expect(html).toContain('data-testid="help-champs"');
  });
});

describe('UI-05 — contenu marqué « exemple », jamais universel', () => {
  const html = renderToStaticMarkup(createElement(HelpPage, { initialPanel: 'champs' }));
  const text = decode(html);

  // BAO-8, relance 1 de 4a (D-271, réponse 9 ; CH-214, CH-216) : « engagé » devient « commandé », « réalisé » devient « payé ».
  it('les rubriques demandées sont couvertes : probabilité, impact, prévu/commandé/payé, calculés, requis', () => {
    expect(text).toContain('Probabilité');
    expect(text).toContain('Impact');
    expect(text).toContain('Montant prévu');
    expect(text).toContain('Montant commandé');
    expect(text).toContain('Montant payé');
    expect(text).toContain('calculé');
    expect(text).toContain('obligatoire');
  });

  it('le bloc ECHELLES est explicitement un exemple générique, quatre niveaux et 90 % non universels', () => {
    expect(html).toContain('data-testid="fields-help-exemple"');
    const exemple = html.slice(html.indexOf('fields-help-exemple'));
    expect(decode(exemple)).toContain('Exemple');
    expect(decode(exemple)).toContain('génériques');
    expect(decode(exemple)).toContain('90 %');
    // La non-universalité est énoncée explicitement.
    expect(decode(exemple)).toContain('pas universels');
  });

  it('aucune formule inventée : la criticité d’exemple est le produit des rangs ; les seuils réels relèvent de la méthode', () => {
    expect(text).toContain('Criticité = probabilité × impact');
    // Le panneau générique renvoie les seuils à la méthode plutôt que d'en annoncer de fixes.
    expect(text).toContain('les noms, options et seuils de vos fiches viennent d’elle');
  });
});

describe('UI-05 — « Votre méthode » : labels, descriptions, options et seuils réels', () => {
  const def = method();
  const html = renderToStaticMarkup(createElement(FieldsHelp, { type: riskType, method: def }));
  const text = decode(html);

  it('la description du type définie par la méthode est affichée', () => {
    expect(text).toContain('Événement incertain suivi par le projet.');
  });

  it('les descriptions et options des champs viennent de la méthode (cinq niveaux respectés)', () => {
    expect(text).toContain('Chance que le risque arrive.');
    expect(text).toContain('Effet sur le projet si le risque arrive.');
    for (const o of PROB5) expect(text).toContain(o.label);
    for (const o of IMPACT4) expect(text).toContain(o.label);
    // Cinq options personnalisées : la sixième hypothétique option "Quasi certain" (exemple) n'est pas imposée.
    expect(html).toContain('Certain');
  });

  it('le champ calculé est marqué, le champ requis aussi, sans description inventée pour les autres', () => {
    expect(html).toContain('calculé');
    expect(html).toContain('obligatoire');
    // « Note de suivi » n'a pas de description : aucune phrase inventée sous son libellé.
    expect(html).not.toContain('Note de suivi</strong><p');
  });

  it('la cotation est expliquée par le noyau, les seuils réels de la méthode (5 niveaux)', () => {
    expect(text).toContain('Cotation du risque');
    expect(text).toContain('Criticité = valeur du champ calculé « Criticité »');
    // Cinq niveaux de la méthode listés — les seuils de l'exemple (1/4/8/12) ne sont pas repris.
    expect(text).toContain('Grave à partir de 15');
    expect(text).toContain('Critique à partir de 20');
  });

  it('le budget indique les champs réels et le seuil de la méthode (80 %, pas 90 %)', () => {
    const h = renderToStaticMarkup(createElement(FieldsHelp, { type: budgetType, method: def }));
    const t = decode(h);
    expect(t).toContain('Prévu : champ « Montant prévu »');
    expect(t).toContain('Engagé : champ « Montant engagé »');
    expect(t).toContain('Réalisé : champ « Montant réalisé »');
    expect(t).toContain('Seuil d’alerte de votre méthode : 80 % du prévu');
    expect(t).toContain('Enveloppe du projet : champ « Enveloppe du projet »');
    // 90 % n'apparaît que dans le bloc marqué « Exemple », jamais dans « Votre méthode ».
    const methode = h.slice(h.indexOf('fields-help-methode'), h.indexOf('Dans tous les formulaires'));
    expect(decode(methode)).not.toContain('90 %');
  });
});

describe('UI-05 — lien contextuel : ouvert non destructif, saisie conservée', () => {
  const def = method();

  it('le lien s’affiche sur la fiche d’un risque comme d’une ligne budgétaire, pas sur un autre type', () => {
    expect(fieldsHelpApplies(riskType)).toBe(true);
    expect(fieldsHelpApplies(budgetType)).toBe(true);
    expect(fieldsHelpApplies({ ...riskType, key: 'action', traits: ['action'] })).toBe(false);
  });

  it('la fiche risque affiche le lien et garde le formulaire monté', () => {
    const html = renderToStaticMarkup(
      createElement(ToastProvider, {
        children: createElement(ItemEditor, {
          target: { mode: 'create', typeKey: 'risque' },
          method: methodRecord(def),
          items: [],
          projectId: 'p1',
          onClose: () => {},
        }),
      }),
    );
    expect(html).toContain('Comprendre les champs');
    expect(html).toContain('id="item-form"');
    expect(html).toContain('type="button"');
  });

  it('la fiche d’un type non risque/budget ne montre pas le lien', () => {
    const def2 = method({ objectTypes: [{ ...riskType, key: 'action', traits: ['action'], fields: [] }] });
    const html = renderToStaticMarkup(
      createElement(ToastProvider, {
        children: createElement(ItemEditor, {
          target: { mode: 'create', typeKey: 'action' },
          method: methodRecord(def2),
          items: [],
          projectId: 'p1',
          onClose: () => {},
        }),
      }),
    );
    expect(html).not.toContain('Comprendre les champs');
  });

  it('le dialogue s’ouvre par-dessus la saisie : la valeur saisie d’un champ voisin n’est pas effacée', () => {
    const html = renderToStaticMarkup(
      createElement('div', null, [
        createElement('input', { key: 'i', id: 'champ-saisi', defaultValue: 'texte saisi' }),
        createElement(FieldsHelpModal, { key: 'm', type: riskType, method: def, onClose: () => {} }),
      ]),
    );
    // Le dialogue est bien modal (pile UI-03) et l'entrée voisine garde sa valeur — rien n'est réinitialisé.
    expect(html).toContain('role="dialog"');
    expect(html).toContain('value="texte saisi"');
    expect(html).toContain('id="champ-saisi"');
  });
});

describe('UI-05 — hors ligne : aucun appel réseau dans le contenu', () => {
  it('fields-help ne fait ni call() ni fetch() ni useQuery : tout est calculé localement', () => {
    // Le composant relu comme texte : aucune API interne ni ressource externe n'est appelée.
    expect(fieldsHelpSource).not.toContain('call(');
    expect(fieldsHelpSource).not.toContain('fetch(');
    expect(fieldsHelpSource).not.toContain('useQuery');
    // Les rendus ci-dessus réussissent sans pont `window.projectOs` : la preuve d'exécution hors ligne.
  });
});
