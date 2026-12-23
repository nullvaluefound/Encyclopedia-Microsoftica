# Performance check

Run `npm run test:perf` on an otherwise idle Windows machine with four or more available logical processors. Use Node.js 24.11.1 and the Chromium version installed for this project's pinned Playwright. Reserve loopback ports 4281 and 4282. The runner writes `.tmp/performance.json` for the synthetic fixture and `.tmp/performance-home.json` for the full catalog. Copy both reports with the release evidence. A failed threshold sets a failing exit status.

## What the test measures

A temporary production build expands the reviewed 13-component file-open map to 20 components and 30 relationships. Seven extra components and 16 extra connections exercise layout and navigation. They are synthetic and never enter the teaching pack. The benchmark checks that the displayed digest belongs to this separate fixture. It makes five cold visits using fresh browser contexts, with caching disabled, at 1366 × 768 CSS pixels, a 10 Mbps downlink, 1 Mbps uplink and 40 ms latency. The Windows runner restricts the benchmark and its descendants to four logical processors. On other systems, check actual CPU capacity before comparing runs.

Each visit observes Largest Contentful Paint (LCP), then selects a layer component, opens Graph, collapses and expands a neighborhood, pans, focuses the graph and uses trace controls. The report records browser Event Timing and elapsed time from click to the second animation frame. Each visit must include all ten actions in order, ending with three consecutive trace steps. The runner takes the maximum of both measures across those actions. Long-task monitoring includes initial activation of Graph and continues through the final trace step. This conservative lab check covers the interaction budget. It cannot establish field Interaction to Next Paint (INP) for real learners. No production measurements leave the browser.

| Measure | Decision |
| --- | --- |
| 75th percentile LCP across five cold starts | Below 2,500 ms |
| Slowest sampled interaction | Below 200 ms |
| Main-thread long tasks during graph and trace actions | No task above 50 ms |
| Median LCP and median of the slowest interaction per visit | Each at most 110% of its original baseline |

The long-task field is zero when the observer reports no qualifying task. It does not imply that the work took zero time. Missing input samples, invalid measurements or a broken profile must be investigated before accepting a run.

## Full atlas benchmark

The second production build opens the 27-component, 29-link home view with the entire catalog. Each of five new browser contexts uses the same network and CPU profile. The harness verifies the catalog digest, initial map size and enhanced editor, then repeats the interactions. It records separate times for the opening surface, the verified full session and the enhanced editor. In addition to the absolute LCP, interaction and long-task limits above, the home run must record those milestones in order. Each verified session and editor must be ready in under 2,500 ms on every run.

The original file-open fixture remains the basis for the 10% relative regression check. The home route has a different payload and interaction graph. It uses the absolute limits and readiness checks only. Neither measurement predicts a learner's network or device.

## Comparison history

The original local benchmark recorded 532 ms p75 LCP and a slowest interaction of 34 ms. No qualifying long task was observed. The [baseline](performance-baseline.json) preserves the medians of 520 ms and 32 ms, the browser version, affinity, fixture identity and device settings. The runner verifies the complete device profile, Chromium version, fixture digest and processor affinity against the saved baseline before collecting measurements. The layout and font weight were adjusted before the final benchmark. The current window starts before the Graph click, including the first graph mount. All ten actions must appear in order and the baseline is mandatory. Keep failed runs. Investigate regressions against the same profile before changing a baseline. A new fixture or browser requires a documented comparison and approval.

The home workload includes 376 topics, 2,092 distinct components and 3,641 directed links. Compare runs only when the displayed digest matches the intended catalog. These timings measure a preview of the standard static build. Opening the single-file portable edition follows a different loading path.

The harness is in [scripts/performance](../scripts/performance/). The [budget tests](../tests/architecture/performance-budget.test.ts) cover thresholds, percentiles, missing evidence and regression detection.
