# Contributing to Encyclopedia Microsoftica

A useful contribution can be as small as correcting an arrow on a map or documenting when an example gives a different result on a particular version of Windows.

## Report a problem

[Open an issue](https://github.com/nullvaluefound/Encyclopedia-Microsoftica/issues/new) with an activity link, the actions you took, the expected result and the result you saw. Include the relevant browser or Windows version. For a factual correction, link to the source and identify the section that supports it.

Use a fresh profile and synthetic examples for screenshots. Keep notes, backups, real paths, keys, customer data, internal hostnames and private traces out of issues and pull requests.

## Change an entry

1. Fork the project, create a branch and [build a clean checkout](BUILD.md).
2. Find the relevant pack under [content/packs](content/packs/). Edit the source record. The compiler regenerates `src/generated/`.
3. Write a concise explanation in your own words. Cite the primary documentation, specify the Windows version where relevant and distinguish documented behavior, a model assumption and a recorded observation. Keep published IDs stable so existing links and study records continue to work.
4. Follow the [content guide](docs/content-packs.md) for map, source, simulation and learning checks. Include a test for any corrected behavior.
5. Run `npm run build`, `npm run lint`, `npm test` and `npm run content:references`. For changes to the UI or deployment, build and [test the Pages edition](BUILD.md#test-the-website). Check a narrow display and keyboard navigation as well as the desktop view.

## Change the app

Keep simulation logic deterministic and separate from browser capabilities. Supported edits are parsed into constrained operations. Leave arbitrary execution, access to host resources, remote evaluation and telemetry out of the workbench.

Preserve source links, accessible names, reduced motion, keyboard controls and meaningful text alternatives. New source files belong in the sorted [release list](scripts/release/source-files.txt) after review. Generated bundles, local study files, profiling output and release archives stay out of `main`.

## Submit a pull request

Describe the change, how to try it and which checks you ran. For visual changes include an image of the affected view. For technical changes include assumptions, evidence and limits. Keep unrelated formatting and generated output separate.

Contribute only material you have permission to release under the [MIT license](LICENSE). Link to external documentation instead of copying its text, illustrations or branding. Preserve the licenses of dependencies and identify any new third-party material in your pull request.
