# Build Encyclopedia Microsoftica

The [live app](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/) works without a development environment. Follow these steps for a local installation, a contribution or a build you can host.

## From a fresh checkout

Use Node.js 24.11.1 and npm 11.6.2. Run commands at the repository root.

```sh
npm ci
npm run build
npm run preview
```

Visit `http://127.0.0.1:4173/`. Stop the preview with Ctrl+C. For subsequent sessions, `npm start` rebuilds and serves the app. Use `npm run dev` while changing the interface. Content edits require `npm run content:compile`.

The two compilers validate the packs and write `src/generated/`. Run the build before the first test in a new checkout. The generated files stay out of source control. A regular build writes `dist/` for a root-mounted server with the [response headers](public/security-headers.example). To open a file directly use the portable build below.

## Run the checks

```sh
npm run lint
npm test
npm run content:references
npx playwright install chromium firefox webkit
npm run test:e2e -- --workers=1 --trace=off
```

The reference check validates local source records. Its optional `-- --online` flag contacts the cited sites. The [deployment guide](docs/deployment.md#reproduce-a-release-check) lists specialized checks and dependencies. The [content guide](docs/content-packs.md) explains validation, model scope and source review.

## Test the website

```sh
npm run build:pages
npm run test:pages
```

This requires Chromium. The check serves only the built files at the project path, opens the actual app and exercises the editor, debugger, links, mobile view and tab-only storage. To refresh the illustrations with a clean profile, run `npm run screenshots` after the Pages build. Review the PNGs before committing. See [Pages deployment](docs/deployment.md#github-pages) for the publishing procedure.

## Package the app

| Command | Output in `releases/` |
| --- | --- |
| `npm run package:portable` | One HTML file with the app, catalog, artwork and runtime notices |
| `npm run package:local` | A local server, static app and Windows launcher |
| `npm run package:examples` | The complete example programs, guide and recorded output |
| `npm run package:windows` | The local and example packages as ZIP archives |
| `npm run package:source` | A source archive with its own SHA-256 inventory |

For redistribution include the [MIT license](LICENSE) and applicable third-party notices with your copies. The full historical offline library also needs separately produced media. You can build the app and all packages in the table without that library.

To verify a source ZIP created by `package:source`, extract it and run `node scripts/release/source.ts --check` before installing dependencies or editing files. Only that ZIP contains `SOURCE-SHA256.txt`. In a Git checkout use Git to inspect changes.

## Project layout

| Path | Purpose |
| --- | --- |
| [content/packs](content/packs/) | Windows topics, citations, examples and learning activities |
| [scripts/content](scripts/content/) | Validation and compilation |
| [src/domain](src/domain/) | Content rules, tracing and deterministic simulations |
| [src/application](src/application/) | Study sessions, routes, activity links and state transitions |
| [src/adapters](src/adapters/) | Browser navigation, storage, diagram and editor integrations |
| [src/ui](src/ui/) | React workbench, illustrations, controls and styles |
| [tests](tests/) | Architecture, content, domain and browser checks |
| [scripts/release](scripts/release/) | Packaging, license collection and browser verification |
