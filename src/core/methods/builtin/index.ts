/**
 * Catalogue des méthodes fournies avec le logiciel. Toutes les versions publiées y restent : chaque espace
 * reçoit les versions absentes, les versions déjà installées ne sont jamais modifiées.
 */
import type { MethodDefinition } from '../../contracts/method';
import { blankMethod } from './blank';
import { boardMethod_1_0_0 } from './board-1.0.0';
import { phasesMethod } from './phases';
import { phasesMethod_1_0_0 } from './phases-1.0.0';
import { simpleMethod } from './simple';
import { simpleMethod_1_0_0 } from './simple-1.0.0';
import { simpleMethod_1_1_0 } from './simple-1.1.0';
import { simpleMethod_1_2_0 } from './simple-1.2.0';
import { simpleMethod_1_3_0 } from './simple-1.3.0';

/** Une entrée par version ; les versions courantes (`simpleMethod`, `phasesMethod`) sont celles de leur fichier figé. */
export const BUILTIN_METHODS: readonly MethodDefinition[] = [simpleMethod, simpleMethod_1_2_0, simpleMethod_1_1_0, simpleMethod_1_0_0, phasesMethod, blankMethod, boardMethod_1_0_0];
export { blankMethod, boardMethod_1_0_0, phasesMethod, phasesMethod_1_0_0, simpleMethod, simpleMethod_1_0_0, simpleMethod_1_1_0, simpleMethod_1_2_0, simpleMethod_1_3_0 };
