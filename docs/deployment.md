# Running and publishing Encyclopedia Microsoftica

## GitHub Pages

The [public site](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/) serves a static build from the root of the `gh-pages` branch. The [source](https://github.com/nullvaluefound/Encyclopedia-Microsoftica/tree/main) stays on `main`. No build credentials, application server or account system are required by the app.

1. Follow the [build checklist](../BUILD.md). Install Chromium with `npx playwright install chromium` for the Pages checks.
2. Run `npm run build:pages`, then `npm run test:pages`. The [Pages configuration](../config/pages.ts) sets the public base path, social preview, content policy and open-source notices. The [browser check](../scripts/release/verify-pages.ts) serves the exact subdirectory and visits both the home page and activity links.
3. Review `dist-pages/`. The deployment consists of `index.html`, `atlas.svg`, hashed files in `assets/`, the two license files and `.nojekyll`. Commit only that output at the root of the publishing branch. Replace stale generated assets when updating it. Preserve branch history.
4. In **Settings → Pages**, select **Deploy from a branch**, `gh-pages`, `/(root)`. [GitHub’s publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) describes these controls. Push the reviewed branch. After the build completes, run `npm run test:pages -- --live` from the matching source build.
5. For a fork, change the site URL, repository and preview image in [the configuration](../config/pages.ts), update the source link in Help and revise reader links. Confirm the assets, lazy views and `#/` links work at the new prefix.

The web edition keeps study data in memory because projects under the same account can share a browser origin. Export JSON before reloading, and keep the downloaded file private. Draft code is excluded. The app has no analytics or data submission endpoint. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection) handles web requests. External documentation opens when you follow its links.

On Pages, the HTML sets a content policy before scripts and preloads. The app offers a separate tab when framed. The local server also supplies [HTTP response headers](../public/security-headers.example), including frame restrictions that cannot be delivered by an HTML meta tag. Use a dedicated origin and these headers for a self-hosted edition with persistent storage.

## Portable edition

Run `npm run package:portable` and open the generated `Microsoftica-1.0.0-Portable-*.html` directly. This contains the normal application, full catalog, illustrations, scripts, styles and license notices in one document. It does not need a server, npm, a login or a CDN. A separate content security policy uses a hash for the bundled module and stylesheet. Reformatting the file or changing line endings can prevent it from loading. Keep a trusted original.

Portable learning state is held only in the active tab. Open **Learning state** with **Save / load** or **Export changes**. Choose **Export JSON** and check the download before leaving. A backup from the local edition can also be opened here. Local links contain a fragment and omit the originating file's path. Use the [recovery guide](workbench.md#private-state-and-recovery) before replacing any study.

## Local edition

Run `npm run package:local` or extract the local ZIP produced by `npm run package:windows`. On Windows, open the generated folder and double-click **Open Microsoftica.cmd**. On other systems run `node scripts/release/serve.ts` from that folder. Both use Node.js 24.11.1. Visit `http://127.0.0.1:4173/` while the command window is open. Stop it with Ctrl+C. The package includes all app code, content, examples, styles and license notices. Microsoft Learn references open online only when you follow them.

The launcher serves a verified in-memory snapshot at a fixed loopback address. It has no upload, logging or data API. It accepts only exact static paths on that host with GET or HEAD. Incomplete copies fail the SHA-256 check. This check catches mixed files and accidental corruption. It does not authenticate the publisher of an untrusted archive. Extract only a trusted copy. Keep the same address and browser profile for local progress. Export notes and progress before clearing site data or switching profiles.

## From source

Use Node.js 24.11.1, npm 11.6.2 and the supplied lockfile. Run `npm ci` when dependencies are missing. Browser tests need the Chromium, Firefox and WebKit builds pinned by Playwright. Install those with `npx playwright install chromium firefox webkit` if needed.

- `npm start` recompiles content, type-checks and builds the static site. Open `http://127.0.0.1:4173/`.
- `npm run dev` watches source changes at `http://127.0.0.1:5173/`. Refresh after a build and run `npm run content:compile` after editing curator input. Watching a static build keeps the same restrictive policy in development. The ordinary React HMR preamble requires inline script permission.
- `npm run preview` serves the current `dist/`. Stop any copy on port 4173 before running `npm run test:local`. The browser matrix has a separate port.
- `npm run package:local` builds a fresh folder under `releases/`. It includes the launcher, the exact static files and a `release.json` record of app version, content identity, compiler reports, dependency inventory, lockfile hash and individual asset hashes. The launcher is written last. There are no install steps for npm packages on the receiving computer.
- `npm run package:portable` compiles the content and type-checks, then creates a single HTML file under `releases/`. Repeated identical builds verify and reuse the existing name. Test that exact file with `npm run test:portable -- "releases/<filename>.html"`. The verifier compares it to a clean bundle, checks the policy and license notices, exercises all three engines, simulates an example, exports a private test note, reloads and restores it. It checks for network requests, policy errors and attempts to open IndexedDB.
- `npm run package:examples` exports the 240 fixed source files with reproduction notes, a per-topic guide and the Windows recording data. The [example guide](../scripts/release/examples.md) documents the tools for those files. No compiler or language runtime is required to read them in the atlas.

### Source archive

The [build checklist](../BUILD.md) explains how to verify an extracted source archive without installing packages. Run `node scripts/release/source.ts --check` in that copy. The check reads the included `SOURCE-SHA256.txt`. Keep the original bytes for verification. The development tree has no generated checksum list at its root.

The `npm run package:source` command packages only the [reviewed paths](../scripts/release/source-files.txt) and writes the checksum list into the ZIP. It excludes the dependency tree, compiled files, downloads, learner records and local tools. Update the list after reviewing changes to source files. Rebuild the application to generate its content before running app tests.


### Facilitator workbook

Keep study records outside the project. The generator embeds the [frozen protocol](pilot-protocol.md), the pack and atlas identities, the local score rules and all interface resources. Run `npm run package:facilitator` after compilation and `npm run test:facilitator` to run the seven rule tests and browser checks. Add `-- --installed` to include Chrome and Edge. The tests use synthetic fixtures and temporary downloads only. See the [facilitator guide](facilitator.md) for interpretation.


## Offline guide

The [online exercises](visual-guide.md) and [workbench guide](workbench.md) use links to the live app. The historical offline course has its own [manuscript](../scripts/release/manual/visual-guide.txt), [media inventory](../scripts/release/library.json) and assembly scripts. It requires the corresponding original media and verified archive files, which are separate from this repository. New Git checkouts do not include that archive. The app, portable HTML, examples, worksheets and facilitator workbook can be built independently.

## Reproduce a release check

Run these from the project root. The syntax pass uses the installed C/C++ parser plus Python, rustfmt and PowerShell 7 with the Roslyn syntax APIs. The online citation check needs HTTPS access to Microsoft Learn. Ordinary learning and the other checks work locally once dependencies are installed. Reserve ports 4173, 4197, 4281, 4282, 4284, 4289, 4290, 4291, 4292, 4293, 4294, 4296, 4297 and 4298. Keep the benchmark separate from other CPU-intensive work.

`npm run test:routes` rebuilds adjacency independently from the catalog and checks each route against a shortest-path search. The report in `.tmp/routes.json` separates topic pairs, component pairs with two-way study navigation and component pairs reachable by following the arrows.

```sh
npm run content:compile
npm run content:syntax
npm run content:references
npm run content:references -- --online
npm run lint
npm run build
npm test
npm run test:e2e -- --workers=1 --trace=off
npm run test:input
npm run test:accessibility
npm run test:zoom
npm run test:stories
npm run test:routes
npm run test:maps
npm run test:players
npm run test:graphs
npm run test:system
npm run test:office
npm run test:activities
npm run test:programs
node scripts/release/portable.ts
npm run test:learning
node scripts/release/visual.ts
npm run test:perf
npm run test:local
node scripts/release/package-examples.ts
node scripts/release/package-local.ts
```


For reproducibility, compare like-for-like builds. The compiler stamp is part of the bundled manifest. To reproduce a specific dated build, set `MICROSOFTICA_GENERATED_AT` to that manifest's original UTC timestamp, then perform a fresh build with the same lockfile and tools. The [performance guide](performance.md) describes the separate benchmark fixtures.
