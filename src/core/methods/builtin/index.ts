/**
 * Catalogue des méthodes fournies avec le logiciel. Toutes les versions publiées y restent : chaque espace
 * reçoit les versions absentes, les versions déjà installées ne sont jamais modifiées.
 */
import type { MethodDefinition } from '../../contracts/method';
import { blankMethod } from './blank';
import { phasesMethod } from './phases';
import { simpleMethod } from './simple';
import { simpleMethod_1_0_0 } from './simple-1.0.0';
import { simpleMethod_1_1_0 } from './simple-1.1.0';
import { simpleMethod_1_2_0 } from './simple-1.2.0';

export const BUILTIN_METHODS: readonly MethodDefinition[] = [
  simpleMethod,
  simpleMethod_1_2_0,
  simpleMethod_1_1_0,
  simpleMethod_1_0_0,
  phasesMethod,
  blankMethod,
];
export { blankMethod, phasesMethod, simpleMethod, simpleMethod_1_0_0, simpleMethod_1_1_0, simpleMethod_1_2_0 };
