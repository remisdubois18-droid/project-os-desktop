/** Le réseau se garde comme schéma si la méthode a un type de document et si la personne peut écrire dans les documents (D-746). */
import { typesWithTrait } from '../../../../core/domain/method-model';
import { projectWritable } from '../../../../core/domain/project-writable';
import type { ProjectContext } from '../../types';

export const canKeepNetwork = (ctx: ProjectContext): boolean => projectWritable(ctx.project, 'documents') && typesWithTrait(ctx.method.definition, 'document').length > 0;
