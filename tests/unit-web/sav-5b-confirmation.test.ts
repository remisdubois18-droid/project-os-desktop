/**
 * SAV-5b (UC-03 ; R-14 : rien n'est effacé sans choix explicite) — baisser le nombre de sauvegardes programmées gardées
 * demande une confirmation qui annonce combien en seront effacées ; « Annuler » n'envoie aucun `backup.scheduleSet` ; monter N
 * (ou garder tout) ne demande rien. Sans jsdom : la décision (`keepLowering`) est une fonction pure, la fenêtre
 * (`KeepLoweringConfirm`) est rendue en statique et ses boutons sont actionnés par leurs gestionnaires ; le branchement dans
 * la carte est lu dans la source.
 */
import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScheduleView } from '../../src/core/contracts/api/backup';
import source from '../../src/renderer/features/backup/BackupPage.tsx?raw';

const S = vi.hoisted(() => ({ calls: [] as string[] }));
vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/api/client')>();
  const record = async (method: string) => {
    S.calls.push(method);
    return {};
  };
  return { ...real, call: record };
});

const { keepLowering, KeepLoweringConfirm } = await import('../../src/renderer/features/backup/BackupPage');
const { FolderReport, HeldCopies } = await import('../../src/renderer/features/backup/FolderReport');

beforeEach(() => {
  S.calls = [];
});

const view = (keep: number | null, trackedCount?: number, extra: Partial<ScheduleView> = {}): ScheduleView => ({
  status: 'ready',
  statusMessage: null,
  settings: { destination: '/media/cle', rhythm: { kind: 'daily', time: '12:00' }, keep, configuredAt: '2026-12-01T10:00:00.000Z' },
  passwordSet: true,
  vault: 'usable',
  nextSlotAt: null,
  due: false,
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: null,
  failureStreak: 0,
  lastFileName: null,
  ...(trackedCount === undefined ? {} : { trackedCount }),
  automatic: true,
  synced: null,
  localAlternative: null,
  ...extra,
});

/** Boutons (éléments `Button`) d'un arbre d'éléments React, sans rendu. */
function buttons(node: ReactNode, out: ReactElement<{ onClick?: () => void; children?: ReactNode }>[] = []) {
  if (Array.isArray(node)) node.forEach((n) => buttons(n, out));
  else if (isValidElement<{ children?: ReactNode; footer?: ReactNode; onClick?: () => void }>(node)) {
    if (typeof node.props.onClick === 'function') out.push(node);
    buttons(node.props.footer, out);
    buttons(node.props.children, out);
  }
  return out;
}
const label = (b: ReactElement<{ children?: ReactNode }>) => [b.props.children].flat().join('');

describe('dernière copie des fichiers d’un projet (D-485)', () => {
  it('sauvegardes retenues : le nombre annoncé vient du calcul de la rotation, pas de la formule', () => {
    const held = view(10, 12, { erasedByKeep: [10, 9, 8] });
    expect(keepLowering(held, 1)).toMatchObject({ toDelete: 10 });
    expect(keepLowering(held, 3)).toMatchObject({ toDelete: 8 });
    expect(keepLowering(view(2, 2, { erasedByKeep: [0, 0] }), 1)).toBeNull();
  });

  it('compte rendu : une phrase par projet, rien n’est dit sauvegardé sans l’être', () => {
    const html = renderToStaticMarkup(
      createElement(FolderReport, {
        others: 2,
        folders: [
          { projectId: 'a', name: 'École', taken: true, message: null, missing: [] },
          { projectId: 'b', name: 'Gymnase', taken: false, message: 'Son dossier ne répond pas.', missing: [] },
          { projectId: 'c', name: 'Maison', taken: true, message: null, missing: ['1', '2', '3', '4', '5', '6', '7'] },
        ],
      }),
    );
    expect(html).toContain('École : les documents et les pièces jointes de son dossier sont sauvegardés.');
    expect(html).toContain('Gymnase : les fichiers de son dossier ne sont pas dans cette sauvegarde. Son dossier ne répond pas.');
    expect(html).toContain('Maison : des fichiers ne sont pas dans cette sauvegarde : 1, 2, 3, 4, 5 et 2 autres.');
    expect(html).toContain('Les 2 autres projets sont rangés dans l’Espace de travail : leurs fichiers sont sauvegardés.');
    expect(html).not.toMatch(/(Gymnase|Maison) : les documents et les pièces jointes de son dossier sont/);
  });

  it('sauvegarde retenue : nommée, avec la raison', () => {
    const html = renderToStaticMarkup(createElement(HeldCopies, { copies: [{ fileName: 'a.posbackup', createdAt: '2026-12-02T11:00:00.000Z', projects: [{ name: 'École', files: null }, { name: 'Gymnase', files: ['plan.txt'] }] }] }));
    expect(html).toContain('C’est la dernière qui contient les fichiers du projet « École ». C’est la dernière qui contient, pour le projet « Gymnase » : plan.txt.');
  });
});

describe('décision : quand confirmer (keepLowering)', () => {
  it('de « tout garder » à « garder 2 » avec 5 présentes : 4 effacées annoncées', () => {
    expect(keepLowering(view(null, 5), 2)).toEqual({ from: null, to: 2, tracked: 5, toDelete: 4 });
  });

  it('de « garder 5 » à « garder 3 » avec 5 présentes : 3 effacées', () => {
    expect(keepLowering(view(5, 5), 3)).toMatchObject({ from: 5, to: 3, toDelete: 3 });
  });

  it('en montant N, en gardant le même N ou en revenant à « tout garder » : aucune confirmation', () => {
    expect(keepLowering(view(2, 5), 5)).toBeNull();
    expect(keepLowering(view(2, 5), 2)).toBeNull();
    expect(keepLowering(view(2, 5), null)).toBeNull();
    expect(keepLowering(view(null, 5), null)).toBeNull();
  });

  it('rien ne serait effacé (assez peu de sauvegardes présentes) : aucune confirmation', () => {
    expect(keepLowering(view(null, 1), 2)).toBeNull();
    expect(keepLowering(view(null, 0), 1)).toBeNull();
  });

  it('premier réglage (aucune sauvegarde suivie) : aucune confirmation', () => {
    expect(keepLowering({ ...view(null, 0), settings: null }, 2)).toBeNull();
    expect(keepLowering(null, 2)).toBeNull();
  });

  it('nombre inconnu (vue sans trackedCount) : confirmation quand même, sans nombre (choix prudent)', () => {
    expect(keepLowering(view(null), 2)).toEqual({ from: null, to: 2, tracked: null, toDelete: null });
  });

  it('les gelées ne sont jamais annoncées : seul trackedCount (gelées exclues par le noyau) entre dans le nombre', () => {
    expect(keepLowering(view(null, 4, { frozenCount: 3 }), 2)).toMatchObject({ toDelete: 3 });
  });
});

describe('fenêtre de confirmation (KeepLoweringConfirm)', () => {
  const render = (l: NonNullable<ReturnType<typeof keepLowering>>) => {
    const onCancel = vi.fn();
    const onConfirm = vi.fn();
    const el = KeepLoweringConfirm({ lowering: l, busy: false, onCancel, onConfirm }) as ReactElement;
    return { el, onCancel, onConfirm, html: renderToStaticMarkup(createElement(() => el)) };
  };

  it('annonce le nombre de sauvegardes effacées et celles qui restent', () => {
    const { html } = render(keepLowering(view(null, 5), 2)!);
    expect(html).toContain('4 sauvegardes programmées seront effacées définitivement');
    expect(html).toContain('les 2 plus récentes');
    expect(html).not.toMatch(/gelée[s]? seront effacée/);
  });

  it('une seule : accord au singulier', () => {
    // 2 présentes, « garder 2 » : la suivante compte parmi les 2, une seule est effacée.
    expect(render(keepLowering(view(null, 2), 2)!).html).toContain('1 sauvegarde programmée sera effacée définitivement');
  });

  it('nombre inconnu : la fenêtre le dit sans inventer de nombre', () => {
    const { html } = render(keepLowering(view(null), 2)!);
    expect(html).toContain('Les plus anciennes sauvegardes programmées seront effacées définitivement');
    expect(html).not.toMatch(/\d+ sauvegardes? programmées? (seront|sera) effacée/);
  });

  // Le bouton de la fenêtre seul ; les vrais gestionnaires de la carte sont éprouvés dans `sav-5b-annuler-gestionnaire` (T-C r1).
  it('« Annuler » de la fenêtre appelle onCancel seul : aucun scheduleSet, rien de confirmé', () => {
    const { el, onCancel, onConfirm } = render(keepLowering(view(null, 5), 2)!);
    const all = buttons(el);
    const cancel = all.find((b) => label(b) === 'Annuler')!;
    expect(cancel).toBeDefined();
    cancel.props.onClick!();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
    expect(S.calls).toEqual([]);
  });

  it('le bouton d’accord confirme (et lui seul)', () => {
    const { el, onCancel, onConfirm } = render(keepLowering(view(null, 5), 2)!);
    const ok = buttons(el).find((b) => /effacer/i.test(label(b)))!;
    ok.props.onClick!();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });
});

describe('branchement dans la carte (source)', () => {
  const card = source.slice(source.indexOf('function ScheduleCard'), source.indexOf('function ScheduleState'));

  it('« Enregistrer » passe par la décision avant tout envoi ; un seul scheduleSet, dans l’envoi confirmé', () => {
    expect(card).toMatch(/const lowering = keepLowering\(data, keepAll \? null : keepN\);\s*if \(lowering\) setLowering\(lowering\);\s*else void send\(\);/);
    expect(card.match(/'backup\.scheduleSet'/g)).toHaveLength(1);
    expect(card.slice(card.indexOf('const send ='), card.indexOf('const save ='))).toContain("'backup.scheduleSet'");
  });

  it('« Annuler » ferme seulement la fenêtre ; l’accord la ferme puis envoie', () => {
    expect(card).toMatch(/<KeepLoweringConfirm[\s\S]*?onCancel=\{\(\) => setLowering\(null\)\}/);
    expect(card).toMatch(/onConfirm=\{\(\) => \{\s*setLowering\(null\);\s*void send\(\);\s*\}\}/);
  });
});
