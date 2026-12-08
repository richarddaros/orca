import { defineMethod, type RpcContext } from '../../core'
import { projectProjectSectionsCustomSections } from '../../mobile-custom-sections'
import {
  MOBILE_PROJECT_SECTIONS_METHOD,
  type MobileProjectSectionsResult
} from '../../../../../shared/sidebar-list/catalog/mobile-project-sections-contract'
import { ORCA_SIDEBAR_INPUTS_IS_MAIN } from '../../../../../shared/sidebar-list/feed/sidebar-inputs-switch'
import { readMobileProjectSections } from '../../../sidebar-inputs/catalog/mobile-project-sections-snapshot'
import { requireSwitchedOn } from '../../../construction/require-sidebar-inputs-enabled'
import {
  readOwnSidebarProjectCatalog,
  readSidebarProjectCatalog
} from '../../../sidebar-inputs/catalog/sidebar-project-catalog'

export const MOBILE_PROJECT_SECTIONS_METHODS = [
  defineMethod({
    name: MOBILE_PROJECT_SECTIONS_METHOD,
    permission: 'workspace',
    share: 'not-shared',
    params: null,
    // Switch point: for a page that predates the feed's projectCatalog domain, main's own catalog.
    // Fork: this host's own phone also gets a stand-in repo per user sidebar section (mobile-custom-sections.ts).
    handler: (_params, context) =>
      projectProjectSectionsCustomSections(readProjectSections(context.runtime), context)
  })
]

function readProjectSections(runtime: RpcContext['runtime']): MobileProjectSectionsResult {
  if (ORCA_SIDEBAR_INPUTS_IS_MAIN) {
    return {
      catalog: readSidebarProjectCatalog(
        runtime.requireStore(),
        requireSwitchedOn(runtime.pairedServerRows).catalogs()
      )
    }
  }
  const snapshot = readMobileProjectSections()
  if (snapshot.catalog !== null) {
    return snapshot
  }
  // Before a renderer publishes a snapshot (always on headless orca serve), serve this host's own store.
  const store = runtime.peekStore()
  return store ? { catalog: readOwnSidebarProjectCatalog(store) } : snapshot
}
