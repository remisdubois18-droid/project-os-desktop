/**
 * Mandat D-288, tranche s36a1 (S36-a) — carte « Exporter le dossier d'un projet » de l'écran « Sauvegarde et restauration ».
 *
 * Rendu statique (`react-dom/server`, les effets ne s'exécutent pas), comme les autres essais de l'écran ; `useQuery` simulé : la
 * décision du droit est rendue selon la méthode lue (`deps[0]`), la liste des projets en contient un à la corbeille. Les gestes
 * (choix du projet, mots de passe, avertissement) sont éprouvés par leurs règles exportées et par les gestionnaires réels de la
 * fenêtre d'avertissement ; le parcours complet est dans `tests/e2e/mandat-s36a1-dossier-projet.spec.ts`.
 */
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import backupPageSource from '../../src/renderer/features/backup/BackupPage.tsx?raw';
import type { ProjectDossierResult } from '../../src/core/contracts/api/backup';
import { DOSSIER_PLAIN_WARNING } from '../../src/core/backup/dossier';

let right: 'yes' | 'no' | 'partial' | undefined;
const PROJECTS = [
  { id: 'p2', name: 'Refonte RH' },
  { id: 'p1', name: 'Intranet' },
  { id: 'p3', name: 'Ancien projet', deletedAt: '2026-11-01T00:00:00.000Z' },
  { id: 'p4', name: 'Copie reçue', copy: true },
];
const calls: string[] = [];

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: (m: string) => (calls.push(m), new Promise(() => undefined)),
  callFor: (_a: unknown, m: string) => (calls.push(m), new Promise(() => undefined)),
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: (fn: () => unknown, deps: unknown[]) => {
    if (deps[0] === 'backup.exportProjectDossier') {
      return { data: right === undefined ? undefined : { permission: right, account: 'acc' }, error: null, loading: right === undefined, reload: () => undefined };
    }
    if (String(fn).includes('projects.list')) return { data: PROJECTS, error: null, loading: false, reload: () => undefined };
    return { data: undefined, error: null, loading: true, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));

const m = await import('../../src/renderer/features/backup/ProjectDossierExport');

const card = () => renderToStaticMarkup(createElement(m.ProjectDossierExport, { busy: false }));

beforeEach(() => {
  right = undefined;
  calls.length = 0;
});

/** Boutons d'un arbre d'éléments React (sans rendu) : texte et gestionnaire. */
function buttons(node: ReactNode): { text: string; onClick?: () => void; disabled?: boolean }[] {
  const out: { text: string; onClick?: () => void; disabled?: boolean }[] = [];
  const text = (n: ReactNode): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(text).join('') : isValidElement(n) ? text((n.props as { children?: ReactNode }).children) : '');
  const walk = (n: ReactNode) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!isValidElement(n)) return;
    const el = n as ReactElement<Record<string, unknown>>;
    if (typeof el.type === 'function' && (el.type as { name?: string }).name === 'Button') out.push({ text: text(el.props.children as ReactNode), onClick: el.props.onClick as () => void, disabled: el.props.disabled as boolean });
    for (const v of Object.values(el.props)) if (isValidElement(v) || Array.isArray(v)) walk(v as ReactNode);
  };
  walk(node);
  return out;
}

describe('carte « Exporter le dossier d’un projet » : droit', () => {
  it('absente sans le droit, ou tant que le droit n’est pas lu ; aucun appel « pour voir »', () => {
    for (const r of [undefined, 'no', 'partial'] as const) {
      right = r;
      expect(card(), String(r)).toBe('');
    }
    expect(calls).toEqual([]);
  });

  it('montrée avec le droit, sous « Exporter les données » dans l’écran', () => {
    right = 'yes';
    const html = card();
    expect(html).toContain('id="backup-dossier"');
    expect(html).toContain('Exporter le dossier d’un projet');
    expect(html).toContain('nominatif');
    const exportCard = backupPageSource.indexOf('id="backup-export"');
    const dossier = backupPageSource.indexOf('<ProjectDossierExport busy={running} />');
    expect(exportCard).toBeGreaterThan(0);
    expect(dossier).toBeGreaterThan(exportCard);
    expect(backupPageSource.indexOf('id="backup-autos-title"')).toBeGreaterThan(dossier);
  });
});

describe('carte : formulaire', () => {
  it('chiffré coché au départ, mot de passe et confirmation, bouton désactivé tant que rien n’est choisi', () => {
    right = 'yes';
    const html = card();
    expect(html).toMatch(/<input type="radio" name="backup-dossier-form" checked=""[^>]*\/> Dossier chiffré par un mot de passe/);
    expect(html).toContain('Dossier en clair, lisible sans Project OS');
    expect(html).toContain('Mot de passe du dossier');
    expect(html).toContain('Confirmer le mot de passe du dossier');
    // Libellés distincts de ceux de la carte « Exporter les données » (essai e2e `export-au-choix`).
    expect(html).not.toContain('Confirmation<');
    expect(html).not.toMatch(/>\s*En clair/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Exporter le dossier…<\/button>/);
  });

  it('liste des projets : hors corbeille et hors copies partielles, par nom', () => {
    right = 'yes';
    const html = card();
    expect(html).toContain('<option value="p1">Intranet</option><option value="p2">Refonte RH</option>');
    expect(html).not.toContain('Ancien projet');
    expect(html).not.toContain('Copie reçue');
    expect(m.dossierProjectChoices(PROJECTS as never)).toEqual([
      { id: 'p1', name: 'Intranet' },
      { id: 'p2', name: 'Refonte RH' },
    ]);
    expect(m.dossierProjectChoices(undefined)).toEqual([]);
  });

  it('bouton actif seulement avec un projet et deux mots de passe identiques de 8 caractères ; en clair sans mot de passe', () => {
    const base = { projectId: 'p1', plain: false, pw: 'motdepasse', pw2: 'motdepasse', busy: false };
    expect(m.dossierCanExport(base)).toBe(true);
    expect(m.dossierCanExport({ ...base, projectId: '' })).toBe(false);
    expect(m.dossierCanExport({ ...base, pw2: 'motdepassf' })).toBe(false);
    expect(m.dossierCanExport({ ...base, pw: 'court', pw2: 'court' })).toBe(false);
    expect(m.dossierCanExport({ ...base, busy: true })).toBe(false);
    expect(m.dossierCanExport({ ...base, plain: true, pw: '', pw2: '' })).toBe(true);
  });

  it('paramètres : mot de passe pour le chiffré, `plain` pour le clair, jamais les deux ; nom proposé', () => {
    expect(m.dossierExportParams('p1', '/x/a.posdossier', false, false, 'motdepasse')).toEqual({ projectId: 'p1', destination: '/x/a.posdossier', password: 'motdepasse', overwrite: false });
    expect(m.dossierExportParams('p1', '/x/a.zip', true, true, 'reste')).toEqual({ projectId: 'p1', destination: '/x/a.zip', plain: true, overwrite: true });
    const day = new Date(2026, 11, 9);
    expect(m.dossierSaveRequest('Intranet', false, day).defaultPath).toBe('20261209-Intranet-dossier.posdossier');
    expect(m.dossierSaveRequest('Intranet', true, day).defaultPath).toBe('20261209-Intranet-dossier.zip');
  });
});

describe('carte : avertissement de la forme en clair', () => {
  it('texte de l’avertissement ; « Annuler » referme seulement, « Exporter en clair » confirme', () => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const html = renderToStaticMarkup(createElement(m.DossierPlainWarning, { busy: false, onCancel, onConfirm }));
    expect(html).toContain('Exporter le dossier en clair ?');
    expect(html).toContain(DOSSIER_PLAIN_WARNING);
    expect(DOSSIER_PLAIN_WARNING).toBe('Toute personne qui obtient le fichier lit tout le dossier, documents compris.');
    const tree = m.DossierPlainWarning({ busy: false, onCancel, onConfirm });
    const bs = buttons(tree);
    expect(bs.map((b) => b.text)).toEqual(['Annuler', 'Exporter en clair']);
    bs[0]!.onClick!();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    bs[1]!.onClick!();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(calls).toEqual([]);
    expect(buttons(m.DossierPlainWarning({ busy: true, onCancel, onConfirm }))[1]!.disabled).toBe(true);
  });
});

describe('carte : résultat', () => {
  const result = (over: Partial<ProjectDossierResult['counts']> = {}, extra: Partial<ProjectDossierResult> = {}): ProjectDossierResult => ({
    path: '/x/a.posdossier',
    size: 10,
    encrypted: true,
    replaced: false,
    project: { id: 'p1', name: 'Intranet' },
    counts: { documents: 12, versions: 31, pieces: 30, missing: 1, altered: 0, unverified: 0, circuits: 5, visas: 14, events: 820, tables: 40, ...over },
    notCarried: {},
    ...extra,
  });
  it('chiffré en nombres, pièce manquante dite', () => {
    expect(m.dossierResultText(result())).toBe('Dossier exporté (chiffré) : 12 documents, 31 versions, 30 pièces, 14 visas, 820 événements. 1 pièce introuvable : voir l’index.');
  });
  it('en clair, sans problème ; problèmes multiples ; remplacement', () => {
    expect(m.dossierResultText(result({ missing: 0, documents: 1, versions: 1, pieces: 1, visas: 0, events: 1 }, { encrypted: false }))).toBe(
      'Dossier exporté (en clair) : 1 document, 1 version, 1 pièce, 0 visa, 1 événement.',
    );
    expect(m.dossierResultText(result({ missing: 2, altered: 1, unverified: 3 }, { replaced: true }))).toBe(
      'Dossier exporté (chiffré) : 12 documents, 31 versions, 30 pièces, 14 visas, 820 événements. 2 pièces introuvables, 1 pièce d’un autre contenu, 3 pièces non vérifiées : voir l’index. Le fichier existant a été remplacé.',
    );
    expect(m.dossierResultText(result())).not.toContain('(s)');
  });
});
