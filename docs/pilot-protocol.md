# File-open learning study · protocol 1

Frozen for the local MVP on 2026-12-15, after development of the shell and initial pack. No data has been collected. Changes to tasks, cutoffs or exclusions require a new version, dated before use. Keep the original along with any results collected under it.

## Participants and privacy

Start with a formative pass with four people in each audience. Recruit junior developers or computing students who can read a function call, and IT support, security or systems practitioners who troubleshoot Windows but do not routinely write drivers. Record any credible proxies separately during formative testing only. Recruit a fresh comparative cohort of at least six representative people per audience, at least 12 total. Include keyboard-only and screen-reader workflows. Do not silently substitute automated tests or model responses for people.

Facilitate with consent. Give people an anonymous session code and a fresh local browser profile. Offer a keyboard, screen reader, magnification, reduced motion, breaks and extra reading time. Never request real employee, file, customer or machine details. Use only the provided educational example, a fictional note and a disposable export. The facilitator records scores and action counts offline, without screen recordings, raw edits, names or telemetry. Clear the test profile after the session. Agree on a retention date with participants beforehand.

## Formative session

Give the participant the starting page without navigation instructions. Ask them to locate the example operation and its public entry point, inspect supporting documentation for the handoff, and explain where the request enters kernel handling and why the two interfaces differ. Count a pass only for all three outcomes unaided. Record the first obstacle verbatim without personal details. Six of eight must succeed before the comparative pilot. If fewer pass, revise the explanation or controls and repeat with new people. Check each audience separately before deciding whether to narrow the target.

## Comparative session

Assign balanced cells in each segment, alternating the order of reference vs atlas, A vs B question form, and which of two equivalent lookup prompts goes first. Record which came first. Keep the pre/post checks directly around the guided atlas session. No answers or hints before post-test. Use a participant's familiar reference workflow as baseline. Offer a browser with Microsoft Learn when no usual workflow is available and mark that substitution.

1. For a timed lookup ask for either the user-mode library that prepares the native name, or the kernel service that delegates object resolution. For both tools, find the answer, cite the source and state the next handoff. Use the other lookup prompt for the second tool. Record unaided accuracy and elapsed time separately.
2. Before the atlas session, administer one question form below without reference material. Give no corrective feedback.
3. Begin with no prior learning history. Ask the participant to follow a read-only local open through Windows. Time to first deliberate trace step or playback. Ask them to inspect a participant's sources, return to the trace, open the code example in another language, make a supported edit, simulate, and explain what changed and what actually ran. Return to the map using the result. Ask what this connected experience made easier or harder than their usual approach.
4. Bookmark a connection and add the fictional note “review this handoff”. Complete a check, refresh, return to the step and locate the note. Ask how progress was earned. Record any loss of focus, context or work separately.
5. Administer the other form under the same conditions immediately after the atlas session. Run the reference lookup last if assigned. End with a confidence rating and open feedback, neither used to adjust scores.

Start each timer when the participant has heard or read the prompt and the starting page is interactive. Stop on the requested action or when the evidence is identified. End a lookup after five minutes and the connected journey after ten. Record first attempt, retries, requested help, timeout and inability to complete separately. A hint ends unaided scoring. Record technical failure separately and reschedule a clean attempt only when the fixture failed independently of the product. Exclude facilitator interruptions and setup time. Report accommodation-adjusted times separately and include every participant in correctness scoring.

## Matched forms and scoring

Read each question in plain language. Allow speech or keyboard responses. For the ordering task present stage names in a shuffled order and accept an equivalent spoken sequence. Award one point per row, only for the full criterion. Score out of five. Two facilitators independently grade ambiguous answers against this key and document agreement before aggregation.

| A | B | One point requires |
| --- | --- | --- |
| Arrange public open, native request, kernel handling, file-system work and returned handle. | Reconstruct the same five stages from a successful handle back to the caller's initial request. | Correct relative order of all five, allowing reversed narration for B. |
| Which interface starts this lesson's application code and which explains lower-level dispatch? | Which API should the application rely on and why is the other shown? | Identify CreateFileW as the supported Win32 entry and NtCreateFile as native context. |
| Who asks for object resolution, and who performs it? | What work do the I/O Manager and Object Manager share here? | Attribute the request to the I/O Manager and path resolution to the Object Manager. |
| Must every open take this exact storage path? Explain. | Does the lower-driver animation establish which drivers every machine uses? Explain. | Identify the conditional, simplified stack and cite variation by target or required work. |
| What system change did Simulate produce? How can you tell? | Did the example read your own disk? What does the result represent? | Identify local modeled output derived from recognized text, with no code execution or file access. |

## Decisions

- SM-1 requires at least 80% correct on the post-test sequence row. SM-2 requires a median paired difference of at least 30 percentage points (post percentage minus pre percentage).
- SM-4 measures first unassisted trace start against 60 seconds. Report counts and median for each segment. SM-5 requires visible component inspection within two interactions plus successful return with context intact.
- SM-9 requires at least 70% to complete the connected evidence, trace and language round trip unaided and describe a specific benefit over their baseline. Score unsupported praise as zero. Report negative comparisons too.
- For every gate show numerator, denominator, individual paired differences, segment splits and observed accessibility blockers. Do not infer population effects from this small study. A failed primary threshold or SM-9 blocks a public release recommendation. Revisit scope when one segment struggles systematically. Repeat affected tasks after revision. Any execution, privacy, evidence or accessibility failure goes straight to remediation regardless of scores.

## Blank facilitator record

Session ID · cohort / segment · protocol / app / pack digest · accommodations · tool order / form order / lookup order · baseline workflow · lookup times and scores · pre rows 1–5 · first trace time · inspection actions · connected loop and benefit · help/retries · resume and note · post rows 1–5 · paired change · blocker · resolution.
