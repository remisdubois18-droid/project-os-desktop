/**
 * Panneaux d'extension (ADR-N8) : schéma fermé de la description (T1, T5) et garde-fous de rendu de l'interface (T16,
 * test statique : aucun HTML injecté, aucun attribut alimenté par le texte de l'extension).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PANEL_LIMITS, panelDescriptionSchema, panelElementCount, panelTextProblem, panelValuesProblem } from '../../src/core/extensions/panel';

describe('schéma fermé de la description', () => {
  it('textes : contrôles, bidirectionnels, invisibles, non NFC refusés (aucun retrait silencieux) ; saut de ligne seulement dans un paragraphe', () => {
    for (const c of [0x0, 0x7, 0x1f, 0x7f, 0x85, 0x9f, 0x61c, 0x200b, 0x200f, 0x2028, 0x2029, 0x202a, 0x202e, 0x2066, 0x2069, 0xfeff]) {
      expect(panelTextProblem(`a${String.fromCharCode(c)}b`, 100), c.toString(16)).toMatch(/caractère interdit/);
    }
    expect(panelTextProblem('a\nb', 100)).toMatch(/caractère interdit/);
    expect(panelTextProblem('a\nb', 100, true)).toBeNull();
    expect(panelTextProblem('é', 100)).toMatch(/NFC/);
    expect(panelTextProblem('é <b>', 100)).toBeNull();
    expect(panelTextProblem('', 100)).toMatch(/vide/);
    expect(panelTextProblem('x'.repeat(101), 100)).toMatch(/trop long/);
  });

  it('bornes, identifiants uniques, décompte ; objets stricts', () => {
    const table = { kind: 'table', columns: Array.from({ length: 8 }, (_, i) => `c${i}`), rows: Array.from({ length: 100 }, () => Array.from({ length: 8 }, () => 'v')) };
    const ok = panelDescriptionSchema.safeParse({ blocks: [table] });
    expect(ok.success).toBe(true);
    expect(panelElementCount(ok.data!)).toBe(1 + 8 + 800);
    expect(panelDescriptionSchema.safeParse({ blocks: [table, table, table] }).success).toBe(false); // > PANEL_LIMITS.total
    expect(PANEL_LIMITS.total).toBe(2000);
    expect(panelDescriptionSchema.safeParse({ blocks: [], extra: 1 }).success).toBe(false);
    expect(panelDescriptionSchema.safeParse({ blocks: [{ kind: 'link', itemId: '../x' }] }).success).toBe(false);
    expect(panelDescriptionSchema.safeParse({ blocks: Array.from({ length: 51 }, (_, i) => ({ kind: 'link', itemId: `i${i}` })) }).success).toBe(false);
  });

  it('valeurs d’une action : champs déclarés seulement, choix dans la liste, texte borné et sans contrôle', () => {
    const d = panelDescriptionSchema.parse({ blocks: [], fields: [{ kind: 'text', id: 'note', label: 'Note' }, { kind: 'choice', id: 'niveau', label: 'Niveau', options: ['bas', 'haut'] }] });
    expect(panelValuesProblem(d, { note: 'x', niveau: 'haut' })).toBeNull();
    expect(panelValuesProblem(d, { note: '' })).toBeNull();
    expect(panelValuesProblem(d, { autre: 'x' })).toMatch(/inconnu/);
    expect(panelValuesProblem(d, JSON.parse('{"__proto__":"x"}') as Record<string, unknown>)).toMatch(/inconnu/);
    expect(panelValuesProblem(d, { niveau: 'moyen' })).toMatch(/hors des choix/);
    expect(panelValuesProblem(d, { note: 'x'.repeat(501) })).toMatch(/trop long/);
    expect(panelValuesProblem(d, { note: 3 })).toMatch(/texte attendu/);
  });
});

describe('garde-fous de rendu de l’interface (T16, test statique)', () => {
  const source = readFileSync('src/renderer/features/extensions/ExtensionPanels.tsx', 'utf8');
  it('aucun HTML injecté ; aucun attribut alimenté par le texte de la description ; revalidation avant rendu', () => {
    expect(source).not.toMatch(/dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
    // Attributs sensibles (M3-N-8 : `title`, `placeholder`, `alt`, `value`, `label` compris) : seules des expressions
    // CONNUES, jamais alimentées par le texte de la description (liste d'autorisation, accolades équilibrées).
    const allowed = new Set([
      '`Panneau de l’extension ${view.extensionId}`',
      "values[f.id] === undefined ? '' : String(f.options.indexOf(values[f.id]!))",
      'String(i)',
      "values[f.id] ?? ''",
    ]);
    const attr = /\b(href|src|style|className|id|title|placeholder|alt|value|label|data-[a-z-]+|aria-[a-z]+)=\{/g;
    let seen = 0;
    for (const m of source.matchAll(attr)) {
      let depth = 0;
      let end = m.index + m[0].length - 1;
      for (; end < source.length; end++) {
        if (source[end] === '{') depth++;
        else if (source[end] === '}' && --depth === 0) break;
      }
      const expr = source.slice(m.index + m[0].length, end).replace(/\s+/g, ' ').trim();
      expect(allowed.has(expr), `${m[1]}={${expr}}`).toBe(true);
      seen++;
    }
    expect(seen).toBe(allowed.size);
    expect(source).toContain('panelDescriptionSchema.safeParse(view.description)');
    expect(source).not.toMatch(/<a\s|<img|<iframe|<script|window\.open/);
  });
});

describe('rendu du panneau par l’application (M3-N-8, rendu serveur de React)', () => {
  it('options d’un choix : valeur = rang, texte de l’extension seulement en enfant texte ; aucun texte dans un attribut', async () => {
    // Chemins non littéraux : les types DOM (renderer, react-dom) restent hors de la configuration Node des tests.
    const modules = ['react', 'react-dom/server', '../../src/renderer/features/extensions/ExtensionPanels'];
    const { createElement } = (await import(/* @vite-ignore */ modules[0]!)) as { createElement: (type: unknown, props: unknown) => unknown };
    const { renderToStaticMarkup } = (await import(/* @vite-ignore */ modules[1]!)) as { renderToStaticMarkup: (element: unknown) => string };
    const { PanelFrame } = (await import(/* @vite-ignore */ modules[2]!)) as { PanelFrame: unknown };
    const evil = '" onmouseover="x';
    const description = { blocks: [{ kind: 'heading', text: 'Titre' }], fields: [{ kind: 'choice', id: 'niveau', label: 'Niveau', options: ['bas', evil] }], actions: [{ id: 'go', label: 'Aller' }] };
    const view = { extensionId: 'exemple.panneau', name: 'Nom', version: '1.0.0', verifiedPublisher: null, placement: 'workspace', projectId: null, running: false, instanceId: 'i1', description, publishedAt: null, lastIssue: null, networkOrigins: [] };
    const html = renderToStaticMarkup(createElement(PanelFrame, { view, ctx: { placement: 'workspace', projectId: null, openItem: () => undefined }, onChange: () => undefined }));
    expect(html).toContain('<option value="0">bas</option>');
    expect(html).toContain('<option value="1">&quot; onmouseover=&quot;x</option>');
    // Le texte de l'extension n'apparaît dans aucune valeur d'attribut.
    for (const m of html.matchAll(/\s[a-zA-Z-]+="([^"]*)"/g)) expect(m[1], m[0]).not.toMatch(/onmouseover|bas|Titre|Niveau|Aller/);
  });
});

describe('compte rendu des écritures appliquées sans confirmation (décision R-36, rendu serveur de React)', () => {
  it('affiché avec le nombre et les objets ; rappel réseau seulement avec un accès au réseau ; absent quand rien n’est appliqué', async () => {
    const modules = ['react', 'react-dom/server', '../../src/renderer/features/extensions/AppliedWrites'];
    const { createElement } = (await import(/* @vite-ignore */ modules[0]!)) as { createElement: (type: unknown, props: unknown) => unknown };
    const { renderToStaticMarkup } = (await import(/* @vite-ignore */ modules[1]!)) as { renderToStaticMarkup: (element: unknown) => string };
    const { AppliedWritesNotice } = (await import(/* @vite-ignore */ modules[2]!)) as { AppliedWritesNotice: unknown };
    const html = (applied: unknown) => renderToStaticMarkup(createElement(AppliedWritesNotice, { applied }));
    const items = [
      { itemId: 'a1', projectId: 'p1', kind: 'update' },
      { itemId: 'a2', projectId: 'p1', kind: 'create' },
    ];
    const shown = html({ count: 2, items, networkOrigins: [] });
    expect(shown).toContain('Écritures appliquées sans confirmation');
    expect(shown).toContain('2 écritures appliquées sans confirmation');
    expect(shown).toContain('(modifié)');
    expect(shown).toContain('(créé)');
    expect(shown).not.toContain('Rappel');
    const withNetwork = html({ count: 1, items: items.slice(0, 1), networkOrigins: ['https://api.exemple.org'] });
    expect(withNetwork).toContain('1 écriture appliquée sans confirmation');
    // SEC-G-1 (CH-86) : l'accès réseau était en vigueur pendant une partie de l'exécution ; acceptation humaine exigée.
    expect(withNetwork).toContain('Rappel : l’accès au réseau de cette extension (https://api.exemple.org) était en vigueur pendant une partie de cette exécution');
    expect(withNetwork).toContain('y compris la réponse d’un assistant (IA)');
    expect(withNetwork).toContain('acceptation humaine consignée');
    expect(html(null)).toBe('');
    expect(html({ count: 0, items: [], networkOrigins: ['https://api.exemple.org'] })).toBe('');
  });
});

describe('E8 (LN5-2) : compte rendu rendu avec la navigation', () => {
  it('« Voir l’historique du projet » une fois par projet, seulement avec la navigation ; nombre = écritures, pas objets ; genres réunis', async () => {
    const modules = ['react', 'react-dom/server', '../../src/renderer/features/extensions/AppliedWrites', '../../src/renderer/shell/navigation'];
    const { createElement } = (await import(/* @vite-ignore */ modules[0]!)) as { createElement: (type: unknown, props: unknown, ...children: unknown[]) => unknown };
    const { renderToStaticMarkup } = (await import(/* @vite-ignore */ modules[1]!)) as { renderToStaticMarkup: (element: unknown) => string };
    const { AppliedWritesNotice } = (await import(/* @vite-ignore */ modules[2]!)) as { AppliedWritesNotice: unknown };
    const { NavigationContext } = (await import(/* @vite-ignore */ modules[3]!)) as { NavigationContext: { Provider: unknown } };
    const applied = {
      count: 3,
      items: [
        { itemId: 'a1', projectId: 'p1', kind: 'update', kinds: ['update', 'transition'] },
        { itemId: 'b1', projectId: 'p2', kind: 'transition', kinds: ['transition'] },
      ],
      networkOrigins: [],
    };
    const nav = { route: { kind: 'projects' }, navigate: () => undefined };
    const withNav = renderToStaticMarkup(createElement(NavigationContext.Provider, { value: nav }, createElement(AppliedWritesNotice, { applied })));
    expect(withNav.match(/Voir l’historique du projet/g)).toHaveLength(2);
    expect(withNav).toContain('3 écritures appliquées sans confirmation');
    expect(withNav).toContain('(modifié, état changé)');
    expect(withNav).toContain('(état changé)');
    const withoutNav = renderToStaticMarkup(createElement(AppliedWritesNotice, { applied }));
    expect(withoutNav).not.toContain('Voir l’historique du projet');
    const dated = renderToStaticMarkup(createElement(AppliedWritesNotice, { applied, when: '30/09/2026 10:00', live: false }));
    expect(dated).toContain('par l’exécution du 30/09/2026 10:00');
    // Activité : conteneur non vivant (LN6-4) ; après « Exécuter » : région vivante.
    expect(dated).toContain('role="group"');
    expect(withoutNav).toContain('role="status"');
    // Liste bornée à 20 objets (LN6-3), nombre d'écritures entier.
    const many = { count: 30, items: Array.from({ length: 25 }, (_, n) => ({ itemId: `x${n}`, projectId: 'p1', kind: 'create', kinds: ['create'] })), networkOrigins: [] };
    const bounded = renderToStaticMarkup(createElement(AppliedWritesNotice, { applied: many }));
    expect(bounded.match(/<li>/g)).toHaveLength(20);
    expect(bounded).toContain('30 écritures appliquées sans confirmation');
    expect(bounded).toContain('et 5 autres objets (voir l’historique du projet)');
  });
});
