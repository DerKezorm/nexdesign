/**
 * What each area of the settings shows, in the order of the plan "Einstellungen": only cards. The cards stay in their
 * files (`AccountTab`, `AppearanceArea`, `ConnectionsTab`, `GeneralCards`, `keyCards`, `SignInArea`, `MailArea`,
 * `StorageArea`, `AccountsTab`, `LogCard`, `AboutArea`); an area only picks them.
 */
import { AboutArea } from './AboutArea'
import { AccountsTab } from './AccountsTab'
import { AccountTab } from './AccountTab'
import { AiAccountSettings, AiProviderSettings } from './AiAreas'
import { AppearanceArea } from './AppearanceArea'
import type { AreaSlug } from './areas'
import { ConnectionsTab } from './ConnectionsTab'
import { FeaturesCard, LanguagesCard, LimitsCard } from './GeneralCards'
import { NotificationsArea } from './NotificationsArea'
import { AllKeysCard, InterfacesCard } from './keyCards'
import { LogCard } from './LogCard'
import { MailArea } from './MailArea'
import { ServicesArea } from './ServicesArea'
import { AppsOperator } from '../../designs/connect/AppsArea'
import { ImmichServerCard } from '../../designs/photos/ImmichCards'
import { SignInArea } from './SignInArea'
import { StorageArea } from './StorageArea'

export function AreaContent({ area }: { area: AreaSlug }) {
  switch (area) {
    case 'profile':
    case 'security':
      return <AccountTab part={area} />
    case 'appearance':
      return <AppearanceArea />
    case 'ai':
      return <AiAccountSettings />
    case 'notifications':
      return <NotificationsArea />
    case 'connections':
      return <ConnectionsTab />
    case 'general':
      return (
        <div className="space-y-6">
          <LimitsCard />
          <FeaturesCard />
          <LanguagesCard />
        </div>
      )
    case 'server-connections':
      // E67: the operator's mirror of My account › Connections: Immich, the other nex apps
      //, then the interfaces.
      return (
        <div className="space-y-6">
          <ImmichServerCard />
          <AppsOperator />
          <InterfacesCard />
        </div>
      )
    case 'sign-in':
      return <SignInArea />
    case 'mail':
      return <MailArea />
    case 'storage':
      return <StorageArea />
    case 'ai-provider':
      return <AiProviderSettings />
    case 'services':
      return <ServicesArea />
    case 'accounts':
      return (
        <>
          <AccountsTab />
          <AllKeysCard />
        </>
      )
    case 'log':
      return <LogCard />
    case 'about':
      return <AboutArea />
  }
}
