/** Entrées de catalogue : canaux de discussion (D-588). */
import type { ConnectorCatalogDescriptor } from '../catalog';
import { CHANNEL_TOOL_LABELS, CHANNEL_TOOLS } from '../channels/tools';

export const channelEntries: readonly ConnectorCatalogDescriptor[] = CHANNEL_TOOLS.map((tool) => ({
  id: `canal-${tool}`,
  label: `${CHANNEL_TOOL_LABELS[tool]} : message dans un canal`,
  family: 'Messagerie',
  standard: tool === 'teams' ? 'Flux « Workflows » de Teams (webhook, carte adaptative)' : 'Webhook entrant',
  transport: 'network',
  capabilities: [
    'envoi seul : point d’avancement, compte rendu publié, un élément, texte libre',
    'aperçu exact, accord explicite, trace sans le texte ; aucun envoi automatique',
    'adresse du webhook dans le coffre du poste ; mentions de tout un canal neutralisées',
  ],
  status: 'simulated',
  evidence: 'tests/integration/connectors-canaux.test.ts',
}));
