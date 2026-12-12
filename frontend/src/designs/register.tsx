/**
 * The designs dock onto the frame (`extensions.ts`): "Meine Designs" takes the start (on a phone the phone
 * overview with its own head, and its tab "Ordner"), a folder and the trash get their
 * pages, "Mit mir geteilt" and the page for guests theirs, the brand sets theirs, the sidebar its places and the trash at its foot, the workbench its page without the sidebar, and the short
 * messages their place over everything. Imported once in `main.tsx` before the first render.
 */
import { CONNECTION_SECTIONS, FEATURE_ROUTES, FULL_ROUTES, PHONE_HEAD, PUBLIC_ROUTES, SHELL_BANNERS, SHELL_PARTS, SIDEBAR_SECTIONS } from '../extensions'
import { InstallCard } from '../pwa/InstallCard'
import { UpdateBanner } from '../pwa/register'
import { onSignOut } from '../state/account'
import { BrandPage, BrandsPage } from './brands/BrandsPage'
import { AppsArea, Consent as ConnectConsent, Return as ConnectReturn } from './connect/AppsArea'
import { DesignsPage } from './DesignsPage'
import { GalleryPage } from './gallery/GalleryPage'
import { OpenFilesHost } from './gallery/OpenFiles'
import { NotOnPhone, PhoneFolders, PhoneHead } from './phone/PhoneHome'
import { ImmichAccountCard } from './photos/ImmichCards'
import { MockupsPage } from './mockups/MockupsPage'
import { MockupView } from './mockups/MockupView'
import { GuestPage } from './sharing/GuestPage'
import { SharedPage } from './sharing/SharedPage'
import { SidebarPlaces, SidebarTrash } from './SidebarPlaces'
import { ToastHost } from './Toast'
import { TrashPage } from './TrashPage'
import { browserShelf, dropAll } from './workbench/rescue'
import { Workbench } from './workbench/Workbench'

// Signing out on purpose takes the changes this browser kept of the account with it.
onSignOut((account) => void dropAll(browserShelf, account))

FEATURE_ROUTES.push(
  { path: '', element: <DesignsPage /> },
  { path: 'folder/:id', element: <DesignsPage /> },
  { path: 'folders', element: <PhoneFolders /> },
  { path: 'trash', element: <NotOnPhone><TrashPage /></NotOnPhone> },
  { path: 'templates', element: <NotOnPhone saying="templates"><GalleryPage /></NotOnPhone> },
  { path: 'mockups', element: <NotOnPhone><MockupsPage /></NotOnPhone> },
  { path: 'mockups/:key', element: <NotOnPhone><MockupView /></NotOnPhone> },
  { path: 'shared', element: <SharedPage /> },
  { path: 'shared/folder/:id', element: <SharedPage /> },
  { path: 'brands', element: <NotOnPhone><BrandsPage /></NotOnPhone> },
  { path: 'brands/:id', element: <NotOnPhone><BrandPage /></NotOnPhone> },
)
SIDEBAR_SECTIONS.push({ key: 'designs', render: () => <SidebarPlaces /> })
SIDEBAR_SECTIONS.push({ key: 'trash', render: () => <SidebarTrash /> })
SHELL_PARTS.push({ key: 'toast', render: () => <ToastHost /> }, { key: 'open-files', render: () => <OpenFilesHost /> })
PUBLIC_ROUTES.push({ path: 'g/:token', element: <GuestPage /> })
// On a phone the head with "Suchen" and the own picture instead of the sidebar; the card
// "Auf diesem Gerät installieren" first under My account › Connections and the bar "Es gibt eine neue Version von
// nexdesign." over every page; `pwa/register` signs the service worker up.
PHONE_HEAD.push({ key: 'phone', render: () => <PhoneHead /> })
CONNECTION_SECTIONS.unshift({ key: 'install', render: () => <InstallCard /> })
// The card "Immich" of the shared module, after the card of the web app.
CONNECTION_SECTIONS.push({ key: 'immich', render: () => <ImmichAccountCard /> })
// "Andere nex-Apps" of the module verbinden: nexnotes and nexlore read designs as a picture; the pages of
// connecting without the sidebar.
CONNECTION_SECTIONS.push({ key: 'nex-apps', render: () => <AppsArea /> })
FULL_ROUTES.push({ path: 'connect/app', element: <ConnectConsent /> }, { path: 'connect/return', element: <ConnectReturn /> })
SHELL_BANNERS.push({ key: 'pwa-update', render: () => <UpdateBanner /> })
FULL_ROUTES.push({ path: 'design/:id', element: <><Workbench /><ToastHost /></> })
