# Content Pack authoring contract

The full atlas is assembled from the original file-open pack and a versioned Windows catalog. A subject area groups sections for browsing. A learning path groups topics for study. A topic has its own map, reference trace and lab. Shared components keep the same ID across topics.

## Atlas authoring

Start with [catalog-data.ts](../src/adapters/content/catalog-data.ts), [catalog-schema.ts](../src/domain/content/catalog-schema.ts) and the [directory compiler](../src/domain/content/catalog.ts). Source records are UTF-8 JSON under [content/packs/windows](../content/packs/windows/).

| Data | Edit here |
| --- | --- |
| Catalog version, coverage date, layout, directory, curriculum and first topics | `catalog.json` |
| Further chapters in canonical order | `systems.json`, `internals.json`, `enterprise.json`, `platform.json`, `extended.json`, `libraries.json`, `operations.json` |
| Shared nodes, roles, aliases and evidence keys | `components.json`, `facilities.json` |
| Microsoft Learn page, locator and review metadata | `sources.json` |
| Opening question, comparison and conclusion | `articles.json` |
| Practice target and argument guides | `practice.json`, `bindings.json` |
| Stateful labs and allowed statements | `programs.json` |
| Illustrated tasks, decision and two paths | `stories.json` |
| Infrastructure questions, variants, stops, code presets and references | `infrastructure.json` |
| Fixed programs, stages, observed output and source identity | `listings.json`, `observed.json` |
| Windows names, teaching context and supported associations | `files.json` |

### Adding a topic

The 1.0 catalog fills the current 375-chapter limit, alongside the original file-open workflow. Before adding another chapter, review bundle size, the maximum learning record, the opening snapshot, parser limits and the performance budget. Increase the relevant limits together and rerun the release checks. A chapter is an authored record. Keep old identifiers stable when correcting it.

1. Pick one question and one observable result. Assign a stable topic key, add the chapter to the directory and curriculum, and write a transition from its neighbors. Use an existing component key when its meaning is the same. The global component entry combines all its appearances.
2. Add references with the Microsoft Learn path relative to the English site, a specific locator and the actual review metadata. Check the documented input contract, output, units, return status, platform and version scope. Write original explanations and state which assumptions belong to the illustration. A source that documents only an endpoint cannot establish an internal call chain.
3. Add a connected sequence of teaching steps and extra directed links. Keep the repeated visits of one component distinct. Reference the correct events from stories. Name conditions on optional paths. The ordering of the teaching steps defines the trace. Extra relationships are available for exploration.
4. Write the article, term definitions, questions and rationales. Include a comparison that asks a concrete follow-up question in a different topic. Connect the lab to a component on the map. Supply five equivalent example forms and the accepted options. Keep the fixed setup and the learner's editable input unambiguous. Specify the result, affected component and explanation for each scenario. If a form is a teaching helper, label it.
5. Add the call guide and practice goal. Check that a keyboard user can visit each marked argument and return to the same editable value. Use an existing typed visual model only when its units and behavior fit. For a new one, extend the schema, pure calculation, figure and text alternative together. Cover success, boundary and invalid input in tests.
6. For a multi-call lab, specify the initial state, goal, hint, palette, starter and solution. Link each operation to a component and a source. Model each state transition in the pure simulator. Preserve the same normalized calls, effects, stopping condition and goal across all languages. Add the watch fields and units in [program-watch.ts](../src/application/program-watch.ts). Use the [activity check](../scripts/release/verify-activities.ts) to inspect the values before and after each change, the call stops and all five language links. A preview must never mutate the draft or grant credit.
7. For an indexed Windows name, check the source's actual module or requirements table. Distinguish API sets, runtime libraries, drivers, applications and authored helpers. Omit uncertain file associations. A file mention does not imply that it exists on every version or that an API is physically implemented in the named module.
8. For a story, match the scene to a specific event and topic. Use a named preset only when its input actually demonstrates the scene. Check both endings, evidence and return to the map. Verify that an edited draft can be kept. Use a matching multi-call operation where the step teaches one. The 32 stories have 329 scenes, including 324 with presets and 56 with a multi-call link. Treat the combination of story, topic and event as a durable note anchor.
9. For infrastructure, use one of the 16 stations in [office.ts](../src/domain/office.ts). Supply two cases with distinct labels, search terms, assumptions and an explanation of what changes. Each step must point to a component in its map, a published code preset and supporting sources in that topic. Inspect both cases and each handoff in all five languages. A historical example or illustrative configuration must remain clearly scoped.
10. For a complete program, write fixed source files, an explanation of setup and cleanup, comparable stages, line ranges, result rows and the limits of comparison. The 48-listing limit is full in version 1.0. Keep the code reader separate from the teaching interpreter. See [recording Windows output](#recording-windows-output).
11. Run the [release checks](deployment.md). Review the updated report, source audit, example syntax, map, reading order, trace, plain editor, visual output, earned credit and restore behavior. Update descriptive counts and acceptance fixtures deliberately. Keep older links and anchors working where compatible.

Every article also produces an investigation. Choose a distinct comparison topic and write a bridge that explains how the second practice applies the first lesson. The original practice, trace recall, question group, optional multi-call goal and related practice all read existing study records. They need no extra completion state. Check the plan with a fresh profile and with a prior answer, then try its article, map, program, story, example and infrastructure links where available. The comparison may already carry credit.

**Check the learning tools.** Each topic needs distinct valid outputs for the prediction round, a reason for each result and a path from the call to the related trace events. Inspect the before and after views in **Map the call** and **Focus on the map**. Verify a pasted activity fragment with a new and a returning learner. Try an input method editor alongside the plain and enhanced code editors.

For a multi-call lab add search phrases for each new operation in [the phrase catalog](../src/domain/search-phrases.json). Check for duplicate matches in other labs. Update the model, validation, limits, authoring checks, board, watch values, comparison and translation tests together. Keep the simulation deterministic and inspect the [capability tests](../tests/architecture/simulator-isolation.test.ts) before allowing a new dependency or call. Validate both the starter and solution in every language. Confirm the first unmet goal, recovery, program result and cleanup with a real example and supporting sources.

### Validation and review

`npm run content:compile` compiles the file-open manifest first. The catalog compiler validates the combined directory, checks canonical serialization and writes `src/generated/windows/catalog.json` and `src/generated/windows/opening.json`. The latter contains the initial map data and the comparisons it requires. Their content digests are separate from the underlying file-open manifest's digest. The browser checks the initial data before showing an opening map and the full catalog before reading local study data. Build failures require correction and a fresh complete build before packaging.

The combined catalog distinguishes source-linked teaching records from the file-open pack's reviewed records. The local atlas contains 1,456 source-linked Microsoft Learn references and 14 verified file-open references. A source-linked reference has a specific page and locator. Its presence and the page's availability do not establish independent review of the accompanying synthesis. Keep that distinction in the dossier, review evidence and future exports.

`npm run content:references` checks the local review state and age. Add `-- --online` for an opt-in Microsoft Learn audit. It follows approved HTTPS redirects, checks for missing pages or reported changes and writes `.tmp/online-references.json` with the affected topics, calls, files and complete examples. In each entry, `count` measures citations from indexed records. A source can also support a lab operation, a Windows file or the setup and cleanup in a complete example. Check `calls`, `files` and `listings` for those uses. The report flags references without any of these uses and reviews at least 365 days old. The audit leaves source records untouched. A reachable URL alone cannot establish accuracy. Re-read flagged pages, preserve observed dates, correct the relevant claim or scope, then rerun the checks. A source may lack a publisher's update date.

`npm run content:syntax` feeds authored presets, palette statements, starters and solutions to language parsers. Runtime helpers and Windows bindings may be omitted. A clean parse establishes syntax under those wrappers. Type checking against a Windows SDK, running the code and proving the scenario accurate are separate questions.

### Recording Windows output

The 240 source files in the fixed example set are inert text in the browser. Run `npm run package:examples` to extract them alongside [the reproduction guide](../scripts/release/examples.md), `Examples.md` and `observed.json`. Review each file before using a separate Windows test environment. Only fixed, authored examples belong in these checks. Never send browser input to a compiler, script engine or operating-system API.

Collect the Windows build and architecture, tool versions, UTC observation time, source SHA-256 and exact lines of standard output for each binding. The current schema records one common output per topic across the five bindings. Investigate discrepancies before publishing an example. If a native result differs from the teaching model, keep the observation and label the difference. In the current corpus, the **Bare first** input for `PathIsSameRootW` is such a case. Its model uses the [documented first-path exception](https://learn.microsoft.com/en-us/windows/win32/api/shlwapi/nf-shlwapi-pathissamerootw#return-value) and its recording retains the result for the tested build and strings.

Use the same source bytes as the package, including line endings. [Evidence validation](../src/domain/content/reading-evidence.ts) requires a complete record. The compiler checks source hashes. The directory checks the recorded lines against the reader. The browser verifies the combined content digest before it opens the local study. Hash matching can detect a stale listing. It cannot prove where, when or by whom the program was tested.

### Preserving a route or diagram

A saved route stores the starting identity and the published relationship identities in the learner's order. Preserve the direction of a link and its original meaning across updates. Review all links in both directions. Check the selection, path and current-step views, including repeated participants, and verify the text outline independently. An arrow on a reference diagram need not occur in every simulated outcome. Keep the result animation separate from the published trace.

## Original file-open compiler

The curator-owned source for the first vertical slice is `content/packs/file-open/`. Each explanation uses original prose and links to supporting pages on Microsoft Learn.

Run `npm run content:compile` after any source change. The compiler validates schemas, references, trust metadata, publication state, conditions, projection membership, source hosts, licenses, learning reachability, and trace acyclicity before it replaces `src/generated/content/`. A failed candidate leaves the last valid generated release intact.

Generated files are immutable build evidence. Never edit them manually. Their SHA-256 digest covers canonical ordered content and normalized example bytes, but intentionally excludes build time and the digest field itself. Source URLs are accepted only when their HTTPS host appears in the compiler-owned allowlist.

The file-open pack covers a read-only, synchronous, local `OPEN_EXISTING` teaching path. Reparse, network redirector, cache, filter-specific, virtualization, asynchronous, create/overwrite, and build-specific branches remain explicit exclusions rather than silently disappearing from the model.

The compiler owns exactly the five file-open artifacts. The manifest is the atomic snapshot and embeds examples, index and reports alongside the records. The separate files are read-only mirrors for inspection. A staging directory isolates writes and promotion replaces the manifest last. If a process is forcibly terminated, use the existing manifest as the source of truth, confirm no writer remains, remove only its empty sibling publication lock, and compile again to regenerate mirrors. Never set the output to a source directory. The generator refuses unrelated entries.

Curator inputs must be UTF-8 regular files. Example filenames use a lowercase basename and extension under examples/. All strings in examples use NFC and LF for identity. The digest covers ordered records and a separate canonical JSON object keyed by example ID. Edit sources only, then run the compiler before tests. Tests rederive every generated byte and inject a failure at snapshot promotion.

The workflow here is a selected path with lower storage work. An explicit event returns to the I/O Manager for dispatch after the path and access discussion. Every outgoing event must identify the exact typed edge to the next event. Additional driver checks remain possible. Nested learning and trace graphs are bounded to 500 records each.

## File-open release invariants

Keep immutable dotted IDs of at most 120 characters when changing display titles. Use distinct titles within each group of published records. Version strings are numeric major.minor.patch values of at most 32 characters. Family and condition filters accept up to 120 characters. All components need both a full title and a compact diagram title. Every component must be the subject of a sourced claim. Relationships reference their endpoints, projections, condition and explanatory claim IDs. At least one claim must address one of the two endpoint components. Trace events use their own IDs even when the component appeared earlier. Every trace component and connection must appear on the layer map and graph. In this pack the Windows desktop API family covers Windows 10, Windows 11 and Windows Server. The authoring checks and learner filters use the same targets.

The four learning steps form a single ordered path. Each step names its goal, activity, component IDs, event, glossary term and check. A check has three distinct choices, a zero-based answer index, an explanation and a claim tied to the lesson. The four outcomes cover sequence, boundary, responsibility and trust. Every glossary definition resolves a claim ID.

Provide one original fragment for each of the five supported language families. Before publication the compiler applies the same closed recognizer as the workbench and compares all five canonical operations, including the local filename and sharing mode. See [the accepted teaching subset](workbench.md#supported-file-open-forms). The search index covers all component, claim, relationship, event, workflow, example, glossary, learning and source records, including aliases.

Content review and source freshness remain curator responsibilities. The compiler rejects missing or malformed dates and a review preceding the recorded access date. It excludes draft, superseded and withheld records. A retained qualified-stale record displays its qualification. Links are never fetched automatically by the learner application. Recheck primary sources and update locators, dates, review state and applicability before a release.

After compilation, the browser validates the envelope, checks the embedded search projection and language examples, and re-derives SHA-256 from the ordered records and normalized examples before rendering. A mismatched snapshot is unavailable. This integrity check detects accidental inconsistencies. It cannot authenticate a modified application bundle.

### Reviewing an update

Start a new record in `draft`. A curator checks the cited passage against the exact scope, makes the distinction between an API guarantee and an illustrative step explicit and records the access date, review date and license terms. Supply `updatedAt` and `upstreamVersion` when known. A copied asset also needs a specific `upstreamAsset`, an approved license URL and verified reuse rights. The local edition uses original examples and link-only citations. Copied language examples are ineligible because their schema cannot carry an upstream identity.

Choose `verified` for reviewed content. When a page has changed or cannot be checked, re-evaluate applicability and confidence. Use `qualified-stale` only if the attributed claim can still be shown with that qualification. Use `withheld` when it cannot. Mark replaced material `superseded` and retarget references. Keep the old identifiers reserved. Only verified and qualified records survive the publication filter. Draft exclusions remain in the curator’s local validation report and are omitted from the distributed manifest. The resulting graph must validate independently.

A verified citation cannot have a known update after its last review. The compiler rejects future review dates. It flags qualified citations and reviews aged at least 365 days for follow-up, leaving the curator to decide whether the evidence is still useful. Every evidence-bearing record needs a technical source. Verified and high-confidence records need at least one current technical citation. The validation report fingerprints each **local citation record**. It cannot detect changes on a remote page. Revisit the URL and locator during review. Coverage includes components, claims, relationships and trace events, including repeated visits.

### Compatible changes

Use stable IDs for label corrections and compatible additions. Bump the pack version and rebuild after a change. A change to an assessed outcome, event meaning, identity scheme or a required schema field needs a new major version or explicit migration with fixtures. Never reuse a retired ID for a different concept. The original compiler accepts one schema 1 file-open workflow. The additional topics use the separate schema 1 Windows catalog and the shared directory. Preserve the file-open manifest, anchor mappings and review states when updating the catalog. Before introducing another format, verify both readers, record compatibility rules and include migration and read-only fallback fixtures.
