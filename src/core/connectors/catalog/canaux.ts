/** Entrées de catalogue : canaux de discussion (D-588). */
import type { ConnectorCatalogDescriptor } from '../catalog';
import { CHANNEL_TOOL_LABELS, CHANNEL_TOOLS } from '../channels/tools';

export const channelEntries: readonly ConnectorCatalogDescriptor[] = CHANNEL_TOOLS.map((tool) => ({
  id: `canal-${tool}`,
  label: `${CHANNEL_TOOL_LABELS[tool]} : message ${tool === 'webhook' ? 'envoyé en données' : 'dans un canal'}`,
  family: 'Messagerie',
  standard: tool === 'teams' ? 'Flux « Workflows » de Teams (webhook, carte adaptative)' : tool === 'webhook' ? 'Webhook qui reçoit du JSON' : 'Webhook entrant',
  transport: 'network',
  capabilities: [
    'envoi seul : point d’avancement, compte rendu publié, un élément, texte libre',
    'aperçu exact, accord explicite, trace sans le texte ; avis automatiques coupés tant qu’ils ne sont pas activés',
    'adresse du webhook dans le coffre du poste ; mentions de tout un canal neutralisées',
  ],
  status: 'simulated',
  evidence: 'tests/integration/connectors-canaux.test.ts',
}));
