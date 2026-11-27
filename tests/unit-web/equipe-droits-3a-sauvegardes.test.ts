/**
 * EQUIPE-DROITS, étape 3a, point 1 (SAV-8, inventaire n° 16 ; UC-03, UC-36) : sur l'écran « Sauvegarde et restauration », une
 * carte n'est montrée que si la décision de son droit est « oui » (`decisionFor`, sans trace) : « Sauvegarder »
 * (`backup.create`), « Restaurer » (`backup.restore`, y compris « Restaurer cette sauvegarde… » après une vérification et
 * « Restaurer… » d'une sauvegarde automatique), « Exporter » (`backup.exportData`). « Vérifier » (`backup.inspect`, une lecture)
 * reste montrée sans le droit. Une phrase dit pourquoi une carte manque, sans nom de méthode.
 *
 * Rendu statique (`react-dom/server`, les effets ne s'exécutent pas) ; `useQuery` simulé : la décision de chaque droit est
 * rendue selon la méthode lue (`deps[0]`), la liste des sauvegardes automatiques en contient une. Le parcours réel, en espace
 * d'équipe, est dans `tests/e2e/equipe-droits-3a-droits-ecran.spec.ts`.
 */
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Permission = 'yes' | 'no' | 'partial';
let rights: Record<string, Permission | undefined> = {};
const BACKUP_RIGHTS = ['backup.create', 'backup.restore', 'backup.exportData', 'backup.inspect', 'backup.scheduleGet', 'backup.freshness'];
const AUTO = { path: '/espace/files/backup/auto/a.posbackup', createdAt: '2026-11-20T10:00:00.000Z', valid: true, appVersion: '1.0.0', pendingMigrations: ['m1'], size: 1024 };

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: () => new Promise(() => undefined),
  callFor: () => new Promise(() => undefined),
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown, deps: unknown[]) => {
    const method = deps[0];
    if (typeof method === 'string' && BACKUP_RIGHTS.includes(method)) {
      const p = rights[method];
      return { data: p === undefined ? undefined : { permission: p, account: 'acc' }, error: null, loading: p === undefined, reload: () => undefined };
    }
    if (String(fn).includes('backup.listAutomatic')) return { data: [AUTO], error: null, loading: false, reload: () => undefined };
    return { data: { name: 'Équipe' }, error: null, loading: false, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));

const { BackupPage, BackupResult } = await import('../../src/renderer/features/backup/BackupPage');

const page = () => renderToStaticMarkup(createElement(BackupPage));
const all = (p: Permission) => ({ 'backup.create': p, 'backup.restore': p, 'backup.exportData': p, 'backup.inspect': p, 'backup.scheduleGet': 'no' as Permission });

const SAVE = 'id="backup-save"';
const RESTORE = 'id="backup-restore"';
const EXPORT = 'id="backup-export"';
const CHECK = 'id="backup-check"';
const AUTO_RESTORE = 'aria-label="Restaurer la sauvegarde automatique';
const AUTO_CHECK = 'aria-label="Vérifier la sauvegarde automatique';
const REASON = 'data-testid="backup-actions-reserved"';

beforeEach(() => {
  rights = {};
});

describe('cartes des sauvegardes selon le droit (SAV-8)', () => {
  it('tous les droits : les quatre cartes et les deux gestes d’une sauvegarde automatique, aucune phrase', () => {
    rights = all('yes');
    const html = page();
    for (const needle of [SAVE, RESTORE, EXPORT, CHECK, AUTO_RESTORE, AUTO_CHECK]) expect(html, needle).toContain(needle);
    expect(html).not.toContain(REASON);
  });

  it('aucun droit : ni « Sauvegarder » ni « Restaurer » ni « Exporter » ; « Vérifier » reste (b2) ; la phrase dit pourquoi', () => {
    rights = all('no');
    const html = page();
    for (const needle of [SAVE, RESTORE, EXPORT, AUTO_RESTORE]) expect(html, needle).not.toContain(needle);
    expect(html).not.toContain('Créer une sauvegarde…');
    expect(html).not.toContain('Exporter les données (chiffré)…');
    expect(html).toContain(CHECK);
    // Carte rendue telle quelle (ni cachée ni retirée) : même balise qu'avec tous les droits.
    expect(html).toContain('<section class="card backup-card" aria-labelledby="backup-check">');
    expect(html).toContain('Vérifier une sauvegarde…');
    expect(html).toContain(AUTO_CHECK);
    const reason = html.slice(html.indexOf(REASON));
    expect(reason).toContain('Votre compte n’a pas le droit de sauvegarder cet espace, de restaurer une sauvegarde ni d’exporter les données');
    // Les mots des droits ne changent pas ici (étape 3b) ; la phrase ne nomme aucune méthode.
    expect(reason.slice(0, reason.indexOf('</p>'))).not.toMatch(/backup\.|\(|accord/);
  });

  it('chaque droit commande sa seule carte (b1)', () => {
    rights = { ...all('yes'), 'backup.create': 'no' };
    let html = page();
    expect(html).not.toContain(SAVE);
    expect(html).toContain(RESTORE);
    expect(html).toContain(EXPORT);
    expect(html).toContain('Votre compte n’a pas le droit de sauvegarder cet espace.');

    rights = { ...all('yes'), 'backup.restore': 'no' };
    html = page();
    expect(html).toContain(SAVE);
    expect(html).not.toContain(RESTORE);
    expect(html).not.toContain(AUTO_RESTORE);
    expect(html).toContain(AUTO_CHECK);
    expect(html).toContain(EXPORT);
    expect(html).toContain('Votre compte n’a pas le droit de restaurer une sauvegarde.');

    rights = { ...all('yes'), 'backup.exportData': 'no' };
    html = page();
    expect(html).toContain(SAVE);
    expect(html).toContain(RESTORE);
    expect(html).not.toContain(EXPORT);
    expect(html).toContain('Votre compte n’a pas le droit d’exporter les données.');
  });

  it('« selon l’élément » compte pour « non » (comme la sauvegarde programmée) ; droit pas encore lu : aucune carte, aucune phrase', () => {
    rights = all('partial');
    let html = page();
    for (const needle of [SAVE, RESTORE, EXPORT, AUTO_RESTORE]) expect(html, needle).not.toContain(needle);
    expect(html).toContain(REASON);

    rights = { 'backup.scheduleGet': 'no' };
    html = page();
    for (const needle of [SAVE, RESTORE, EXPORT, AUTO_RESTORE, REASON]) expect(html, needle).not.toContain(needle);
    expect(html).toContain(CHECK);
  });
});

describe('« Restaurer cette sauvegarde… » après une vérification (l. 427)', () => {
  const inspected = { kind: 'inspected', info: { path: '/clé/s.posbackup', workspace: { name: 'Équipe' }, createdAt: '2026-11-20T10:00:00.000Z', createdBy: null, appVersion: '1.0.0', checks: ['Empreintes'], summary: { projects: 1, items: 1, links: 0, proposals: 0, methods: 1, events: 1, files: 0 } } } as never;
  const render = (canRestore: boolean) => renderToStaticMarkup(createElement(BackupResult, { result: inspected, canRestore, onRestore: () => undefined }));

  it('montré avec le droit, absent sans le droit (b1) ; le résultat de la vérification reste', () => {
    expect(render(true)).toContain('Restaurer cette sauvegarde…');
    const html = render(false);
    expect(html).not.toContain('Restaurer cette sauvegarde…');
    expect(html).toContain('Sauvegarde valide');
  });

  // Réserve R1 du moment C (coordination, D-274) : le résultat d'une vérification reçoit le droit de restaurer lu, jamais une valeur fixe.
  it('branchement : le résultat d’une vérification reçoit `canRestore={canRestore.allowed}`', () => {
    const page = readFileSync(new URL('../../src/renderer/features/backup/BackupPage.tsx', import.meta.url), 'utf8');
    expect(page).toMatch(/<BackupResult result=\{result\} canRestore=\{canRestore\.allowed\}/);
    expect(page).not.toMatch(/canRestore=\{true\}/);
  });
});
