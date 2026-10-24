/**
 * Tranche T1c de `sync-documents` (D-SD-9 A), essai (21), partie écran : l'écran « Travail non retenu par l'équipe »
 * (`RecoveryFolder.tsx`) présente douze entrées `operation` d'une même méthode de connecteur, d'un même projet et d'un
 * même jour sur **une** ligne dépliable (« 12 × … »), chaque entrée gardée à part dans la ligne dépliée ; « Effacer… » du
 * groupe porte sur les douze. Rendu par `react-dom/server` (environnement `node`, sans interaction) ; les entrées ont la
 * forme exacte que rend `sync.recoveryList` dans l'essai d'intégration (21) (`sync-dossier-recuperation.test.ts` : même
 * clé de regroupement, projet non lu). Le parcours dans l'application assemblée est
 * `tests/e2e/sync-dossier-recuperation.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SyncRecoveryItem } from '../../src/core/contracts/api/sync';
import { groupRecoveryItems, projectText, RecoveryGroups } from '../../src/renderer/features/sync/RecoveryFolder';

const AT = '2026-10-19T09:30:00.000Z';
const item = (n: number, over: Partial<SyncRecoveryItem> = {}): SyncRecoveryItem => ({
  id: `entree-${n}`,
  kind: 'operation',
  kindLabel: 'écriture',
  label: 'Exécuter une connexion distante',
  method: 'connectors.run',
  reason: 'declared',
  reasonLabel: 'écriture déclarée locale',
  at: AT,
  createdAt: AT,
  size: null,
  sha256: null,
  hasFile: false,
  entityKind: 'connector_connections',
  entityId: 'connexion-beta',
  originProjectId: 'projet-beta',
  projectName: null,
  objectTitle: null,
  outcome: null,
  outcomeAt: null,
  groupKey: ['operation', 'connectors.run', 'projet-beta', AT.slice(0, 10)].join('|'),
  ...over,
});

const render = (items: SyncRecoveryItem[], onErase: (ids: string[]) => void = () => undefined) =>
  renderToStaticMarkup(createElement(RecoveryGroups, { items, busy: false, onOpen: () => undefined, onExport: () => undefined, onErase }));

describe('T1c (21) — écran du dossier de récupération : regroupement', () => {
  it('douze écritures d’une même méthode, d’un même projet et d’un même jour : une ligne dépliable de douze entrées', () => {
    const items = Array.from({ length: 12 }, (_, i) => item(i));
    const html = render(items);
    expect(html.match(/data-testid="recovery-group"/g)).toHaveLength(1);
    expect(html).toContain('data-count="12"');
    expect(html).toContain('<details>');
    expect(html).toContain('12 × Exécuter une connexion distante — projet dont l’accès a été retiré — 19 octobre 2026');
    expect(html.match(/data-testid="recovery-entry"/g)).toHaveLength(12);
    // Le groupe porte les identifiants des douze entrées (export et effacement une à une ou par groupe).
    const groups = groupRecoveryItems(items);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.items.map((i) => i.id)).toEqual(items.map((i) => i.id));
  });

  it('jour ou projet différents : lignes séparées ; une entrée seule n’est pas dépliable', () => {
    const items = [
      item(1),
      item(2, { at: '2026-10-20T08:00:00.000Z', groupKey: ['operation', 'connectors.run', 'projet-beta', '2026-10-20'].join('|') }),
      item(3, { projectName: 'Alpha', originProjectId: 'projet-alpha', groupKey: 'operation|connectors.run|projet-alpha|2026-10-19' }),
    ];
    const html = render(items);
    expect(html.match(/data-testid="recovery-group"/g)).toHaveLength(3);
    expect(html).not.toContain('<details>');
    expect(html).toContain('projet « Alpha »');
  });

  it('nom du projet jamais montré à un compte qui ne le lit plus ; « espace » pour une entrée sans projet', () => {
    expect(projectText(item(1))).toBe('projet dont l’accès a été retiré');
    expect(projectText(item(1, { projectName: 'Beta' }))).toBe('projet « Beta »');
    expect(projectText(item(1, { originProjectId: null }))).toBe('espace');
  });
});
