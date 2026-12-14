/**
 * Module backend « decisions » — responsable : chantier REGISTRE-DECISIONS (audit du 2026-12-11, FUN-07, US-032 ; D-317).
 * **Lecture seule** : aucune migration, aucune table, aucune réplication, aucune écriture, aucun événement. Méthode d'API :
 * `decisions.register` (contrat : src/core/contracts/api/decisions.ts).
 *
 * Le registre réunit les lignes rendues par le crochet `readDecisions` de chaque module de l'application (`ctx.app.modules`) : le
 * module n'importe aucun autre module et ne lit aucune table. Une source nouvelle (arbitrage de portefeuille, suite d'une demande)
 * s'ajoute par le crochet de son propre module, sans toucher à celui-ci.
 */
import type { DecisionsApi } from '../../../core/contracts/api/decisions';
import type { BackendModule, Handlers, ModuleContext } from '../types';
import { buildRegister } from './register';

function createDecisionsHandlers(ctx: ModuleContext): Handlers<keyof DecisionsApi & string> {
  return {
    'decisions.register': (p) => buildRegister(ctx.requireSession(), ctx.app.modules, p.projectId ?? null),
  };
}

export const decisionsModule: BackendModule = {
  id: 'decisions',
  migrations: [],
  createHandlers: createDecisionsHandlers,
};
