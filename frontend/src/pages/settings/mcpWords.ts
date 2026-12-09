/**
 * What nexdesign hands the parts of the shared module mcp (`vendor/nexmcp`): its client for the module's routes and its
 * words for its AI tools (in the order of `backend/app/services/mcp_tools.py`) and for the areas of a
 * key, its folders.
 */
import { useTranslation } from 'react-i18next'

import { api } from '../../api/client'
import type { McpRequest, McpWords } from '../../vendor/nexmcp'
import type { AppWords } from '../../vendor/nexschluessel/schluessel'

export const mcpRequest: McpRequest = <T,>(path: string, init: Parameters<McpRequest>[1] = {}) => api<T>(path, init)

/** The tools of `backend/app/services/mcp.py`, in its order. */
export const TOOL_NAMES: readonly string[] = ['search_designs', 'search_templates', 'read_design', 'export_design', 'create_from_template']

export function useMcpWords(): { tools: McpWords; keys: AppWords } {
  const { t } = useTranslation()
  return {
    tools: { tools: Object.fromEntries(TOOL_NAMES.map((name) => [name, t(`mcp.tools.${name}`)])) },
    keys: { areas: t('settings.keyAreas') },
  }
}
