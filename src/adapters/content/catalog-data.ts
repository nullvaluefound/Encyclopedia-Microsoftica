import catalog from '../../../content/packs/windows/catalog.json' with {type:'json'};
import systems from '../../../content/packs/windows/systems.json' with {type:'json'};
import internals from '../../../content/packs/windows/internals.json' with {type:'json'};
import enterprise from '../../../content/packs/windows/enterprise.json' with {type:'json'};
import platform from '../../../content/packs/windows/platform.json' with {type:'json'};
import extended from '../../../content/packs/windows/extended.json' with {type:'json'};
import libraries from '../../../content/packs/windows/libraries.json' with {type:'json'};
import operations from '../../../content/packs/windows/operations.json' with {type:'json'};
import entries from '../../../content/packs/windows/components.json' with {type:'json'};
import facilities from '../../../content/packs/windows/facilities.json' with {type:'json'};
import sources from '../../../content/packs/windows/sources.json' with {type:'json'};
import articles from '../../../content/packs/windows/articles.json' with {type:'json'};
import practice from '../../../content/packs/windows/practice.json' with {type:'json'};
import bindings from '../../../content/packs/windows/bindings.json' with {type:'json'};
import programs from '../../../content/packs/windows/programs.json' with {type:'json'};
import infrastructure from '../../../content/packs/windows/infrastructure.json' with {type:'json'};
import stories from '../../../content/packs/windows/stories.json' with {type:'json'};
import evidence from '../../../content/packs/windows/observed.json' with {type:'json'};
import listings from '../../../content/packs/windows/listings.json' with {type:'json'};
import files from '../../../content/packs/windows/files.json' with {type:'json'};

// The browser, release packager and compiler hash the same logical catalog.
// Keep the authoring files independent so component edits do not
// invalidate the chapter and reference assets.
export const windowsCatalog:unknown = {...catalog,chapters:[...catalog.chapters,...systems,...internals,...enterprise,...platform,...extended,...libraries,...operations],entries:[...entries,...facilities],sources,articles,practice,bindings,programs,stories,infrastructure,files,listings,evidence};
