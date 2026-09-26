/** Catalogue des méthodes fournies avec le logiciel (installées dans chaque espace). */
import type { MethodDefinition } from '../../contracts/method';
import { blankMethod } from './blank';
import { simpleMethod } from './simple';

export const BUILTIN_METHODS: readonly MethodDefinition[] = [simpleMethod, blankMethod];
export { blankMethod, simpleMethod };
