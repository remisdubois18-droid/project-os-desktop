/**
 * Chantier D6 de l'audit du 18/12/2026 (REG-01, PIL-01 ; D-479) — réglage « Afficher les outils avancés », éteint par défaut.
 *
 * - Le réglage est **celui de la personne** (portée `tools` du module `ui`, document `project-os/ui-tools`), comme le choix
 *   « Tableau / Dessin » des analyses : lu par `ui.getPreferences`, écrit à la cible que l'espace indique (`ui.setPreferences` ou
 *   `ui.setStationPreferences`). Sans compte choisi, il vaut pour la session seulement, et l'écran le dit.
 * - Il n'a d'effet que sur une méthode qui range des rubriques ou montre des écrans simples (`modules.menu`, Méthode simple 1.15.0).
 * - Les écrans qui ont une version simple (`raid`, `planning`) la lisent par `useSimpleScreen`, fourni par la page du projet.
 */
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { preferenceTarget } from '../../../core/analyses/view-preference';
import type { MethodDefinition } from '../../../core/contracts/method';
import { resolveMenuBlock, type SimpleScreen } from '../../../core/methods/menu-block';
import { ToolsPreferenceSchema, type ToolsPreference } from '../../../core/ui/layout';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import './advanced-tools.css';

export const ADVANCED_TOOLS_LABEL = 'Afficher les outils avancés';
export const TOOLS_SCOPE = 'tools' as const;
export const TOOLS_SESSION_ONLY = 'Ce réglage vaut pour cette session seulement : choisissez votre compte pour le garder.';
export const TOOLS_SAVE_FAILED = 'Ce réglage n’a pas pu être enregistré ; il vaut pour cette session.';

/** Phrase sous la case : combien de rubriques sont rangées, ou ce que la case a montré. */
export function advancedToolsNote(hidden: number, on: boolean): string {
  if (on) return 'Toutes les rubriques de la méthode sont affichées.';
  return hidden === 1 ? '1 rubrique rangée (outil avancé).' : `${hidden} rubriques rangées (outils avancés).`;
}

/** Valeur enregistrée parmi les préférences du compte ; `false` si absente ou illisible (éteint par défaut). */
export function toolsPreferenceOf(entries: readonly { scope: string; data: unknown }[]): boolean {
  const entry = entries.find((e) => e.scope === TOOLS_SCOPE);
  if (!entry) return false;
  const parsed = ToolsPreferenceSchema.safeParse(entry.data);
  return parsed.success && parsed.data.advanced;
}

/** Choix de la session, par compte (`''` : aucun compte connu). Jamais écrit ailleurs qu'en mémoire. */
const sessionChoices = new Map<string, boolean>();
let queue: Promise<unknown> = Promise.resolve();

/** Essais : repartir d'une session vide. */
export function resetAdvancedToolsSession(): void {
  sessionChoices.clear();
  queue = Promise.resolve();
}

type Outcome = 'saved' | 'session' | 'failed';

async function save(advanced: boolean): Promise<Outcome> {
  const prefs = await call('ui.getPreferences', undefined);
  const target = preferenceTarget(prefs);
  if (!prefs || target === null) return 'session';
  const data: ToolsPreference = { format: 'project-os/ui-tools', version: 1, advanced };
  const done = target === 'station' ? await call('ui.setStationPreferences', { scope: TOOLS_SCOPE, data }) : await call('ui.setPreferences', { scope: TOOLS_SCOPE, data });
  return done === null ? 'session' : 'saved';
}

export interface AdvancedToolsSetting {
  /** Réglage effectif (enregistré, puis choix de la session pour ce compte). */
  on: boolean;
  set(next: boolean): void;
  /** Phrase à dire après un choix qui n'a pas été gardé ; `null` sinon. */
  note: string | null;
}

export function useAdvancedToolsSetting(): AdvancedToolsSetting {
  const prefs = useQuery(
    () => call('ui.getPreferences', undefined),
    [],
    (n) => n.some((x) => x.entityKind.startsWith('ui_') || x.entityKind.startsWith('access_') || x.entityKind === 'workspace'),
  );
  const [, bump] = useState(0);
  const [note, setNote] = useState<string | null>(null);
  const accountKey = prefs.data?.accountKey ?? '';
  const stored = prefs.data ? toolsPreferenceOf(prefs.data.entries) : false;
  const on = sessionChoices.get(accountKey) ?? stored;
  const reload = prefs.reload;
  const set = useCallback(
    (next: boolean) => {
      sessionChoices.set(accountKey, next);
      bump((x) => x + 1);
      const run = queue.then(
        () => save(next),
        () => save(next),
      );
      const outcome = run.catch((): Outcome => 'failed');
      queue = outcome;
      void outcome.then((o) => {
        setNote(o === 'session' ? TOOLS_SESSION_ONLY : o === 'failed' ? TOOLS_SAVE_FAILED : null);
        if (o === 'saved') reload();
      });
    },
    [accountKey, reload],
  );
  return useMemo(() => ({ on, set, note }), [on, set, note]);
}

/** Écrans montrés en version simple : ceux que déclare la méthode, tant que les outils avancés sont éteints. */
export function simpleScreensOf(def: MethodDefinition, advancedOn: boolean): ReadonlySet<SimpleScreen> {
  if (advancedOn) return NONE;
  return resolveMenuBlock(def)?.simpleScreens ?? NONE;
}

const NONE: ReadonlySet<SimpleScreen> = new Set();

/** Fourni par la page du projet ; hors d'elle (essais de composant), aucun écran simple : l'écran complet, comme avant. */
export const SimpleScreensContext = createContext<ReadonlySet<SimpleScreen>>(NONE);

export function useSimpleScreen(screen: SimpleScreen): boolean {
  return useContext(SimpleScreensContext).has(screen);
}
