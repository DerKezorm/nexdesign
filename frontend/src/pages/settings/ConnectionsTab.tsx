/**
 * Settings, "Connections" (Verbindungen), in the order all nex apps share as far as nexdesign has it: no app of its own
 * (no card "Geräte"); the cards of the features register in `CONNECTION_SECTIONS` (`extensions.ts`: the web app,
 * Immich, "Andere nex-Apps"), then "API-Schlüssel" of the shared key module and last "KI-Werkzeuge (MCP)" (module mcp).
 */
import { Fragment } from 'react'

import { CONNECTION_SECTIONS } from '../../extensions'
import { ApiKeysCard, ToolsCard } from './keyCards'

export function ConnectionsTab() {
  return (
    <>
      {CONNECTION_SECTIONS.map((section) => (
        <Fragment key={section.key}>{section.render()}</Fragment>
      ))}
      <ApiKeysCard />
      <ToolsCard />
    </>
  )
}
