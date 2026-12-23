# Facilitating a file-open study

[Build the offline workbook](deployment.md#facilitator-workbook) · [Read protocol 1](pilot-protocol.md)

Use this companion to test whether learners can explain a read-only open, follow the handoff and reason about the simulated result. Keep the workbook and answer key on the facilitator’s screen. It opens empty and never reads the learner’s activity. The study covers one file-open lesson. It cannot establish learning outcomes for the entire atlas.

## Prepare

1. Read **Protocol & key** in full. Arrange the agreed accommodations and a separate, private observation sheet. Agree on consent, a retention date and disposal of the session files. Use one anonymous code per participant. Keep names, recordings, real document paths and employer or customer information out of the study.
2. Start the [Windows edition](deployment.md#local-edition). The resume task needs working local storage. Test the profile on a separate dry run. Give each participant a clean profile and the file-open starting page at `http://127.0.0.1:4173/#/file-open`. The portable HTML uses temporary storage and cannot support the same refresh task.
3. Choose **Prepare** under the correct audience. Record the code shown on the separate sheet. F and C stand for formative and comparative. D and W identify the developer and practitioner audiences. Numbers count sessions in the same stage and audience. Do not reuse participants across stages.
4. Run one workbook per study. Do not combine participant data from different versions, fresh cohorts or materially different setups. Keep the active workbook in a single facilitator tab. Select **Export workbook** after each session and confirm the download before leaving. Browser refresh, profile loss or a closed tab can erase unexported data.

## Record a session

For formative sessions, give the orientation prompt without navigation help. Record the outcome of all three tasks. Mark proxy status explicitly. Record the first obstacle separately in the participant’s own words with identifying details removed. Compare groups before continuing.

For comparative sessions use the assigned tool, form and prompt order. The first eight slots per audience cover the eight combinations. Each consecutive pair complements all three choices, balancing six slots per audience. The second audience starts with the complementary combination. The order in each group depends on previously recorded sessions. Preserve session codes during corrections.

- Give the first lookup, then the pre form, the guided journey, the post form and the other lookup. Use a clean start for the journey. When the atlas comes first, use a separate fresh profile for the timed lookup. Place no corrective feedback between the forms.
- The timer is a convenience. Start when the prompt is understood and the page is interactive. **Mark trace start** records the elapsed time and keeps the journey clock running. **Pause** excludes a break. **Use time** transfers the elapsed time into the record. Times round up to whole seconds. You can enter observed whole seconds directly. **Reset timer** leaves entered observations intact.
- Stop lookups at 300 seconds and the journey at 600. Mark timeout explicitly. Leave the start time blank if there was no trace start and the action count blank if inspection never happened. Select **Adjusted timing** if an accommodation changed the timed period. Report accommodation-adjusted times separately. Include every participant in correctness.
- A hint ends unaided credit for that task. Distinguish requested help from assistance actually given. Tally first attempts, retries, technical failures, context loss and blocked access separately. Record a product failure. A fixture failure independent of the product requires a separate incident note and a rescheduled clean attempt.
- Ask for a specific comparison with the familiar reference method. Record negative comments and evidence of a benefit separately. Keep anonymous quotes on the protected sheet. Do not give round-trip credit for general praise.
- Score each row against the entire criterion. Resolve ambiguous answers with two independent grades and document agreement before recording. Use **Review** in the session register for corrections. Preserve the prior export and the reason for the change. Correcting a formative score never deletes subsequent comparative observations.

## Read the report

| Measure | How it is calculated |
| --- | --- |
| Orientation | At least six of the eight participants complete all three tasks unaided, with four attempts from each audience. |
| SM-1 | At least 80% of the comparative cohort put all five stages in order in the post form. |
| SM-2 | Deduct each learner’s pre score from their post score, multiply by 20 and take the median of the paired changes. The target is at least 30 percentage points. |
| SM-4 | Count first unassisted starts at or below 60 seconds over all attempts. Time medians use only unassisted starts in the specified timing group. |
| SM-5 | Count participants who inspected the component within two actions and returned with context intact. |
| SM-9 | At least 70% both complete the loop unaided and describe a specific benefit. |
| Reference lookup | Count correct, evidenced answers with the next handoff and no help. The report separates workflow substitutions, order and tool. Elapsed medians include stopped and timed-out attempts. |

Percentages are rounded for display. Decisions use exact counts. A comparative result needs at least six new representatives per audience. Review unfavorable comparisons and differences between audiences even when the combined result clears all thresholds. Document any missing keyboard-only and screen-reader coverage. Every accessibility, execution, privacy or evidence failure requires remediation. The tool stops new entries after a critical observation. Keep the original workbook and track retesting separately.

**Open workbook** validates the schema, protocol, atlas, pack and value ranges before offering to replace existing data. It accepts up to 120 records in a file of at most 256 KiB. The checks detect incompatible or malformed files. They cannot prove consent, provenance, completeness or correct grading. Exports and printed reports contain readable session-level results. Keep them private, outside the project and version control.

## Separate observation sheet

Use a fresh copy with the session code only. Keep the sheets and records together in the agreed protected location.

| Observation | Record |
| --- | --- |
| Session code, cohort and audience | |
| App, pack, protocol and environment | |
| Consent confirmed, retention and cleanup | |
| Access setup and timing adjustments | |
| First obstacle, anonymized | |
| Tool order, lookup order, form order, usual workflow | |
| First attempt, retries and help by task | |
| Handoff explanation and source locator | |
| Benefit compared with baseline and any negative comparison | |
| Confidence rating and open feedback | |
| Independent grades and agreement | |
| Accessibility, technical or other issue, severity and resolution | |
| Export confirmed, test profile cleared and retention action | |

The workbook implements the [published protocol](pilot-protocol.md). It provides no publishing permission or automatic finding about real learners. The [automated fixtures](../tests/release/facilitator.test.js) contain only synthetic input and are separate from the release file.
