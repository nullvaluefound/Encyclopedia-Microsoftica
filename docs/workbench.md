# Workbench behavior and recovery

## Start with a question

[Open the web app](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/) · [Ten hands-on exercises](visual-guide.md) · [Local installation](deployment.md#local-edition)

**What happens when a program reads a file?** Architecture Explorer opens on a synchronous read. NTDLL is highlighted for inspection, while the trace starts at the calling application. The editor models a call on an already open handle. To study how the handle was obtained, open **Stories** → **Open a document**, search for `CreateFileW`, or use [File open](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/file-open) in the web edition. The same file can have a different path through Windows on a cache hit, through a redirector or with a different driver stack.

**Why do two diagrams show the same name?** Open **Entry** on a component. Select another use and compare its responsibilities in both topics. **Links** shows nearby relationships. **Sources** separates a documented interface from a teaching simplification, with applicability and source locators. The index also works in reverse. Find a Windows file, a reference or a term, then open a topic that uses it. The file directory is a curated list of 289 names. Pasting a path into its lookup uses the file name only. It cannot inspect your machine.

**How do two parts connect?** Pick **Connect**, set both endpoints and read the direction on each link. Traversing an edge backwards in a study route leaves the direction of the underlying relationship unchanged. **Build my route** supports up to 16 links. The branch map lets you open several paths at once. A route explains a connection. It makes no claim that Windows executes that exact sequence.

**Which topics should I read together?** In **Index** → **Atlas**, use a dot, the arrow keys on the ring, or a search button beside **Start** or **Destination**. Find a topic by label, API or component. Try `WinUsb_QueryPipe` as the start and `GetClusterGroupState` as the destination. **Direct** destinations share a component. **Indirect** routes introduce other topics along the way. A route via USB interfaces and audio can teach you how to move between different uses of the same component. It does not imply that a cluster needs a USB device.

Choose **All 3 connections** to see the links on that route. Pick a stop and use either topic button under the explanation to inspect the same component in context. Where several components are shared, you can choose which one to inspect. Your selection stays with that stop when you step back or replay. Search for a new starting point to keep the same destination. Picking the destination as your new start swaps the endpoints. The back arrow returns to the previous starting point. **Route guide** collects each topic in order with questions, code and references. Its preview lets you omit items before printing.

**What do the parts of this machine do?** In **System**, choose **Explore parts**. Select one of ten illustrated areas or use the parallel list. Pick a section to see its topics and components. **Follow a task** uses the same machine to illustrate a story. On smaller screens, **Details** jumps from the drawing to the active explanation.

**What happens beyond one machine?** In **System** select **Infrastructure**, labeled **Office** in the compact view. Pick one of 12 questions about Windows clients, servers and virtual machines. Choose either case or compare their stops. The diagram follows the learner's attention across 16 stations. A connector can mean another step on the same machine or a change of focus across machines. It does not establish a physical connection, a packet trace or measured timing. Choose the same station again for its next visit. A station outside the path opens another relevant case. Open **Component** for the map and **Related code** for an independent preset with its own setup. Reopening the office in the same session returns to the selected case.

## Investigations

Each of the 376 topics has a question. Choose **Investigate this question** inside an article, open **Investigations** from **Guided labs**, or search `investigate ReadFile`. **Find a question** matches words in the topic, question, API, related case and program. Choose **With program** for the 48 that include a sequence of calls. The study guide draws on both the original article and the comparison.

Before starting a goal, try **Predict the output**. Choose an input and read the highlighted call. Which outcome matches it? The explanation identifies the input behind a different answer. Compare the result diagram, switch languages with the same answers in place or inspect the component. Use **Next input** to try the remaining cases. **Retry missed input** returns to a mistake. **Open in editor** offers the tested input as a draft and prompts before replacing incompatible edits. The round lasts until you leave it. Your prediction score is separate from saved learning progress.

- **Input** opens the practice goal. Enter a value and choose **Simulate and check**. The prompt states which outcome to look for.
- **Recall** asks you to reconstruct the trace. Review links that needed a clue.
- **Quiz** uses the questions in the topic. It opens the first unanswered or unpassed check, then a check that needs review.
- **Lab** appears on topics with a multi-call program. Meet the goal using **Simulate program**. Inspecting the debugger alone leaves it open.
- **Apply** uses the practice goal in the paired topic. Follow the comparison link to check why the outcomes differ.

The compass beside the map title returns to the pinned investigation across topics. Opening a task or choosing **Pin question** sets that shortcut for this tab. **Unpin** removes it. A reload also clears it. The shortcut never goes into a backup. Results use the ordinary practice, recall, answer and program records. The same goal can therefore contribute to more than one plan. A wrong retry puts an answer in **Needs review** while preserving the earlier credit. **Goals met** and **Needs review** can overlap. Just opening a resource adds no credit.

## Views and controls

**Help** opens the five-step tour, direct links to Stories, All topics, Guided labs and Learning state, and eight groups of tips. Try typing `Ctrl Enter`, `backup` or `trace` in **Filter help**. Escape clears a filter while you are typing. A second Escape closes Help. Use **About the atlas** for the version and content digests. The portable edition includes the third-party license text here.

| Choose | What you can inspect |
| --- | --- |
| Layers or Sequence | The architectural grouping or the order of events in a scenario. Select a component or a connection. The narrow layout groups outbound connections under layer headings. |
| Graph | The selected neighborhood and its incoming, outgoing and cross links. Center the graph on another component or use the compact branch controls. |
| Matrix | Directed relationships by source and destination. Hover over a cell or focus an arrow to read both endpoints. Inspect an arrow for its meaning. An empty cell means the current view has no direct link in that direction. |
| Outline | A text alternative with equivalent participants, links and descriptions. This is also the fallback if the graph enhancement fails. |
| Article or Entry | An illustrated explanation, assumptions, examples, comparisons, related topics and sources. Use the section control to return to a reading position in this tab. |
| Code or Simulator | The same example in five languages, the accepted inputs, validation, predicted and actual modeled outcomes and visual experiments. |
| Trace | The topic's reference events, timeline, conditions and evidence. Edited results can diverge from the reference. Use the result animation to inspect an experiment. |
| Stories | 32 illustrated tasks with two endings each. Playback pauses at the choice. Open either ending, answer its question or inspect a scene on its own map. **Try** opens the matching example. A label beside the call names a specific preset. Some scenes also open a multi-call program at the related operation. If loading it would overwrite a draft, you choose which one to keep. |

**Look up in article** explains a phrase without leaving the reader. Highlight a short phrase in a paragraph or heading, then choose **Look up** or press **F2**. Without a selection, you can type a query or browse entries. Try a component, glossary term, call, parameter or sentence from an illustrated path. The article opens matches from the current topic first. **This article only** narrows the search. Read the definition and its source status before following a match. You can jump to a specific paragraph in another topic without playing its trace. Escape returns to the reader. Search text and selections stay out of addresses and exports.

In **Article** select **Interactive path** in the section menu. Trace the numbered sequence across colored lanes. Play, pause, change the speed, or move by hand. With focus on a stop, use Left or Up for the previous step, Right or Down for the next, and Home or End for either endpoint. Only the plot scrolls as the selection advances. The lanes identify responsibilities and the numbers show order. Horizontal distance carries no timing information. Select **Read step** for the full explanation, **Path evidence** for its source or **Path conditions** for the assumptions.

On a layer map or in **Outline**, change **All links** to **Selection** for arrows touching the selected component or to isolate one selected relationship. **Trace links** keeps the example path. **Step links** follows the current event, so two visits to the same component can have different arrows. The count shows links still visible after filtering. Choose **Show all links** beside the count to restore the full set allowed by your filters. This setting lasts while the topic stays open. **Key** explains the line patterns, colors and markers.

On a wide screen drag a divider or focus it and use the arrows. Shift takes larger steps. Enter or a double-click resets that divider. Use the focus control to enlarge one workspace. Below 1,200 CSS pixels, choose a pane on the context bar. **Menu** reveals the topic list and learning links. The profile button offers themes, larger text, motion and display preferences. Reduced motion leaves manual steps available. Starting a drag, clicking or moving keyboard focus into the map, dossier, trace strip or animation diagram pauses the trace. Switching away from the tab pauses it too.

Enlarge the map with **Focus on the map**. Choose **Start**, pause on a component, adjust the speed or select a numbered stop. When a stop has focus, use Left and Right or Home and End. Moving focus to a component pauses playback for inspection. **Map step sources** opens the evidence for this step. **Show in trace** restores the panels and opens the corresponding event. With reduced motion or manual stepping, advance with the arrows.

| Shortcut | Effect |
| --- | --- |
| **Alt+J** | Jump to pane. Choose **1** Map, **2** Dossier, **3** Code editor, **4** Trace, **5** Sources, **6** Output, **7** Article or **8** Lesson. Use the arrows and Enter or a number. Escape returns to your previous control. The menu is also in Help and the second skip control. |
| **?** | Help and the five-step workbench tour. **Shift+F2** locates a tour action. |
| **/** or **Ctrl+K** | Focus search. Type a phrase, move with the arrows and confirm with Enter. **Alt+Down** opens result filters. |
| **F2** | Look up a phrase in an article, preview a map component or explain code at the cursor. |
| **Ctrl+Space** | Inspect or change supported inputs in an example. In a multi-call lab, use the call palette. |
| **Ctrl+Enter** | Simulate an example. |
| **Tab** or **Shift+Tab** | Move between controls, including out of an editor. |
| **Escape** | Dismiss search, suggestions, a preview or the current dialog. |

## Searching the atlas

Global search runs locally. Try `What is a process?`, `User mode vs kernel mode`, `Which header declares ReadFile?`, `How do I create a window in C++?` or `Hyper-V private switch`. The app matches phrases to published material. Check the proposed match and use **Words only** for a literal search. **Alt+Down** opens filtering. Clear the query to reset filters. From an empty search choose a directory, investigation, experiment or lesson.

Use a topic label directly, or ask `Explain IIS bindings`. To see a section in reading order, type `Topics in Thread scheduling and accounting`. To open a code preview, try `How do I interact with the Windows Registry in Python?` or `PowerShell objects in Rust`. The language after **in** selects the example. A preview leaves your editor draft alone.

You can also type the name of a control. Try `Open Interactive diagrams`, `Animation timeline`, `Guided labs`, `Saved notes`, `Bookmarks` or `Learning progress`. Select the **Workbench** result and press **Enter**. Close the panel with **Escape** to return to search.

Paste an address beginning with `#/`, such as `#/investigate/windows`, or a complete address from the current local edition. Read the preview and press **Enter**. The search box accepts a fragment from either edition. It refuses other sites, invalid destinations and unknown parameters. If you copied an address from another installation, paste only the part starting with `#/`. Follow a link without reloading to keep drafts in this tab.

- **Files** connects Windows file names to topics, sources, examples and related files. Search for `ReadFile`, filter by **Files**, open `fileapi.h` and expand **Files for ReadFile**. Compare the include file, specific declaration header, linker input and runtime library.
- **Sources** finds an API, page title or subject and shows where a reference is used. Read the locator and applicability before generalizing.
- Search the story list for a task, API or scene and filter to saved steps or unfinished checks. In an article follow a story link back to the relevant step. A story's ending uses the same check as its lesson.

## Working with code

Type a function and language in the search box. Try `ReadFile in Rust` or `GetProcessId in C++`. A search for a Windows result such as `ERROR_MORE_DATA` also finds worked inputs. Choose **Compare inputs** to see how the result changes. Opening a result is separate from applying it to a draft.

In a component’s **Code** tab, **Lab focus** identifies the component the experiment teaches. **In trace** marks participation in the reference sequence. **Map only** means the component appears elsewhere in the diagram. Choose a step or inspect its evidence. **Other examples** lists calls in topics that share this component. Filter by topic, call or role. The editor keeps separate drafts in memory for those topics.

Select a call or input below the snippet to go to the matching expression in the editor. Switching language can translate recognized inputs. **Starter only** means the preview could not carry over a draft. Review it before choosing to replace your work.

Each topic has one teaching experiment in C/C++, C#, Rust, Python and PowerShell. A language switch translates supported values into the selected form. An incompatible edit requires confirmation before replacement. **Validate** checks the form. **Simulate** computes its result. The example's assumptions state which bindings, handles, data and setup are already present. A teaching helper is identified separately from a Windows API.

The enhanced editor highlights the call, input and diagnostic. If it loads late, an active plain editor keeps your selection and edits. The Display settings menu also offers a plain editor. Use **Preview fix** to review a proposed correction to spacing around a supported value. Applying a correction changes the draft. It does not simulate the result.

If you type with an input method editor, finish composing before using the shortcuts. While composing, Enter accepts text and does not run the simulator. F2, completion, undo and redo commands wait for composition to finish. To recover after an unintended change, use **Undo** or **Redo** in the editor you were using.

Use **Guide** to choose an argument, locate its expression, follow it to the diagram and attempt the practice goal. Use **Inputs** to avoid retyping punctuation or to recover a valid form. A bounded numeric exercise can accept values between the presets. Run history keeps up to 12 recent outcomes per topic in the tab. Use the comparison view to inspect differences, including the selected inputs. Editing makes the previous result stale.

### From one line to the diagram

With a recognized draft open, select **Step** in **Code playground**. **Step through code** walks through the inputs, arguments in signature order, the operation, calculations and output. A value computed after an API call can appear late in the example. Choose **Pause here** to set a playback stop. In manual mode choose a number, **Previous** or **Next**. Use Left, Right, Home or End within a strip. **Edit line** returns to the highlighted range. **Show in output** commits a simulation of this draft.

After **Simulate**, the reference trace and walkthrough keep a **Your simulation** card. The reference path illustrates the lesson’s scenario. Your input and result stay separate. Select **Call** or **Result focus** to go to the associated step, or select the card to return to the output. One stop can serve both purposes. Compact laptop screens combine the two shortcuts with the numbered steps. On the file-open path, **Completion** marks the successful first open. The additional sharing result describes a second reader while that handle remains open. Editing the example or changing languages clears these result links. A link copied from a walkthrough includes the reference step only.

**Map the call** shows a second strip. Its numbers belong to the article’s reference path. **Call** locates the operation on the map, and **Result focus** marks the component that helps explain this particular input. Both labels can belong to one stop. A result can point to an earlier decision. Try 32, 96 and 256 bytes in the Architecture Explorer. On the last code step, look for the highlighted component on the path. Choose a different stop to pause and read its explanation. **Stop evidence** opens that event’s sources. **Open stop … in trace** opens the exact occurrence, even when a component appears twice. Step through the code again to follow the input automatically.

### Programs and breakpoints

**Multi-call labs** model a sequence of up to 16 allowed operations. Each starts with its own scenario, a statement palette and a goal. On a fresh line, type the start of a supported call. After two characters, **Alt+Down** moves into suggestions when available. Use the arrows, Enter and Escape to navigate, insert or dismiss. Edit the highlighted value, use **F2** to preview a change, or step through the program and inspect its state. Each example supplies its own setup. A refusal, a wait, an empty result and a successful transition can have different meanings. Check the explanation on each step.

On a phone, **Simulate program** brings the output and step controls into view. **Back to editor** returns to the language and program controls. The editor follows the current line during playback without moving the output. **Focus issue** takes you to a rejected line. Use the line button beside a result to see the call in context.

**Debug** opens the simulation debugger on a recognized multi-call program. The selected line number sets or clears a breakpoint. Selecting the code instead jumps to the state before that call. **Continue** advances to the next breakpoint or the end. **Play** pauses at a breakpoint. With reduced motion, use **Step**, **Step back** and **Continue**. The last call can explain why later lines were skipped.

Choose **Watch** or a name in the table. The strip includes the starting value and a snapshot after each reached line. Δ marks a value change. Choose a snapshot or use **Next change** to investigate. The backward arrow beside **Watch** takes you to the point before the most recent change. **Edit line** returns to the highlighted code. Closing the debugger clears its breakpoints and watch choice. Simulation inside this panel leaves the original editor, history and goal score untouched. Check the actual exercise from the lab.

**Call map** links a recognized statement to its component and lets you inspect a related arrow, its other end and its evidence. Choose **Follow step** to return to playback. A skipped call is marked with a dashed border. The arrows come from the topic's reference diagram. They can describe a different example. **Show state** returns to the modeled result.

**Compare calls** shows two ways to express the same program. **Compare runs** lines up calls by position, skipping blank lines. Compare the draft with a starter, solution or one of eight recent runs per program. Change a call or argument in B. Step to the first difference. **Load B** asks before replacing the draft. Undo and Redo include translations and program loads. Previewing alone earns no credit.

A program is limited to 48 lines and the same 16 KiB, 500-token input budget as the example recognizer. There is no general language runtime, shell, native API access, live system inspection or remote execution. Never paste sensitive code. Drafts, undo history, run history, unsaved scene positions and unsaved routes are temporary. Changing topics preserves the current tab's work. Reloading, storage replacement or closing the tab can discard it.

#### Four programs that depend on earlier calls

Paste these fragments into the atlas search. Try a prediction before opening **Hint** or **Worked solution**. Each run starts from the illustrated setup.

| Activity | A question for the debugger |
| --- | --- |
| `#/program/caching.python` | A viewer already has the book open. Which share setting lets a second reader open it? Read three bytes from `ATLAS`, ask for four more and read once again before closing. Watch the offset and reader count. |
| `#/program/memory.rust` | Reserve two 4 KiB pages, commit both and query page 0. Decommit page 1, query page 0 again and release the reservation. Why did the reported region shrink while page 0 stayed committed? |
| `#/program/registry.powershell` | Open the key and offer two bytes for a four-byte value. Which size did Windows report? Retry with four bytes before using the value or closing the key. A failed read leaves this example's buffer contents unspecified. |
| `#/program/stream-reads.csharp` | Peek at two bytes of `ATLAS` with flag 1. Read three bytes normally with flag 0, then ask for four more, try another byte and close the socket. When does the queue shrink? What distinguishes the last read from a short read? |

### Interactive experiments

Choose **Guided labs** → **Interactive experiments** or search a phrase below. **Step** and the numbered stops work with reduced motion. Each model explains its simplifying assumptions. The numbers describe a fictional example. They cannot measure your machine.

| Search | Try this | Watch |
| --- | --- | --- |
| `CPU lab` | Pin a schedule. Change the time a thread wakes or add a second processor. | Use **First change** to locate the first new assignment. Compare the ready queue and the selected thread's remaining time. |
| `memory lab` | In **Boundary**, shrink a two-byte range to one byte. In **Residency**, touch a trimmed page. | Check the affected pages, commit charge, working set and faults. Step back and try another operation to replace the remaining actions. |
| `read race` | Compare **Read wins** with **Cancel wins**. Change the first wait and the delay before cancellation takes effect. | Distinguish a timed-out wait, an accepted cancellation request and the completed read. **Related code** can carry your exact byte range to a separate read. |
| `window message lab` | Send a sample key, switch off translation and repeat. Move the marker without requesting a repaint. | Compare the queue with the current message and the application data with the display. Use **Interact with window** on a visible step in **Build a desktop window** to try your own window setup. |
| `drawing board` | Start with **Blank**. Choose **Move** and then **Line**. Use the grid, arrow keys and Enter, or the coordinate controls. | The editor and grid share up to 16 calls with **The GDI pen**, including undo history. **Read position** reports the endpoint. **Check goal** tests a closed triangle. |

### From a fragment to a complete program

Open **Complete examples** from **Guided labs** or search `complete ReadFile example in Rust`. The reader holds 48 programs in each of C++, C#, Rust, Python and PowerShell. Select a stage to highlight its lines. Choose **Compare languages**, then **Find call** or **Full programs**. **Swap languages** changes which version is offered for practice. **Try** transfers the corresponding input to the teaching model.

**Windows output** was recorded separately for the supplied fixed programs. Read **What to compare** for any differences in setup and **How this example was verified** for tool versions, source hashes, platform and recording time. For example, the recorded `ReadFile` program uses a pipe and the simulation uses a file. The short counts are comparable, but only the file example has a file position. The **Bare first** case of `PathIsSameRootW` explicitly retains two different answers. [Exercise 10](visual-guide.md#10-compare-complete-windows-programs) explains how to compare them. The browser never compiles, executes or substitutes learner text in these listings.

## File-open scenario

The file-open example follows a request to obtain a read-only handle through a supported application interface, a simplified service transition, kernel object and access work, driver processing and completion. The workflow assumes an existing target, sufficient access, no earlier conflicting open and a request that needs lower-layer work. **File-open scope** lists eight exclusions with reasons. The [CreateFileW contract](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew) and the [driver security walkthrough](https://learn.microsoft.com/en-us/windows-hardware/drivers/driversecurity/windows-security-model) ground the public interface and illustrated handoff. Actual paths can vary. See each record's **Sources** tab for locators, review information and applicability.

The workbench keeps component selection, keyboard focus and the active event distinct. The application receives the final result after 15 modeled events. An I/O Manager event occurs both before and after object resolution. Both visits use one component with separate event IDs.

**Graph** opens with the selected component and its one-hop neighborhood. Selecting a neighbor keeps the current center in place while you inspect its dossier. Choose **Center on selection** to explore that neighbor’s one-hop connections. You can also collapse or expand the neighborhood. The projection includes eligible directed links between visible neighbors. Selecting an edge exposes its endpoints and conditions. An expanded graph follows the current step while you play or step through a trace. The moving dot shows the outgoing handoff. Collapse the graph or set a filter to hold the current center. If the trace moves outside this view choose **Show trace** (accessible name **Reveal trace participant**) to center it and clear filters. Zoom is preserved while you move around the same topic. **Fit** resets it. Filtering offers a preview, followed by an explicit choice when a selection would disappear. **Outline** renders the same ordered records and is available independently of the optional graph library.

### Supported file-open forms

The reviewed examples under `content/packs/file-open/examples/` define the five forms. They are fragments for comparison. The PowerShell fragment assumes a predefined interop type. No such binding is loaded by the application.

Keep the imports, declaration, calls, fixed values, delimiters and statement boundaries shown in the editor. Only the following slots are editable. Use the full quoted path `"C:/Atlas/report.txt"` with an ASCII base name of 1–40 characters starting with a letter. Further characters may be letters, digits, hyphens or underscores. Keep the C wide-string prefix touching the opening quote. The include directive needs its own line and no spaces inside `<windows.h>`. Device names, directory traversal and network paths are outside this model.

| Language | Accepted read argument | Accepted sharing |
| --- | --- | --- |
| C/C++ and Rust | `GENERIC_READ`, `0x80000000`, `2147483648` | `FILE_SHARE_READ`, `1`, `0` |
| C# and Python | `0x80000000`, `2147483648` | `1`, `0` |
| PowerShell | `2147483648` | `1`, `0` |

Choose **Exclusive** to write a share value of zero or **Share read** for compatible reading. Each button edits the current language fragment. Simulate again after a change. A share value of zero models exclusivity. Read sharing allows another compatible reader. Desired access remains read-only in both cases. Changing languages regenerates the reviewed form with compatible normalized values, including the path and sharing choice. Formatting and literal spelling can change. Invalid edits require confirmation before replacement.

**Validate** checks the fragment and displays its normalized intermediate representation. **Simulate file open** checks it and produces the modeled status, consequences and ordered event IDs. Editing invalidates the result. Unsupported text yields the first diagnostic with its stable code, line, column and recovery. Limits are 16 KiB of UTF-8, 500 tokens, 16 nested delimiters, 128 characters per token and one diagnostic per operation, within the ceiling of 20. Ambiguous Unicode input is rejected. Both editors reject an oversized change before it replaces the current draft.

The recognizer consumes only text and the language ID. Its closed token forms have no runtime imports. No interpreter, code generation, shell, filesystem, worker or remote submission participates in simulation. The editor can use CodeMirror in a shadow root with constructed stylesheets. A missing editor chunk falls back to plain text. The engine receives only normalized values and immutable content identifiers. Its versioned result key combines adapter version, rule version, pack version and digest with the canonical `SimulationIR@1` object. This object holds operation, path, access, sharing, disposition, locality and completion mode. Identical normalized inputs on the same pack produce the same key, status and events. Editor ranges are language-specific and are kept separate from the key.

## Private state and recovery

The [visual guide](visual-guide.md) has ten exercises. To keep them in the same study session, copy the part of an activity URL starting with `#/` and paste it into search in your existing tab.

Use **Bookmark step** or **Add note** in **Stories** or **Follow a task**. In **Bookmarks** or **Saved notes**, filter by **Story steps** to reopen that scene. Its note is separate from a note on the underlying trace. **Save route** in **Connect** keeps the starting point and the ordered relationships. Filter by **Study routes** to replay that exact path, inspect sources, add a note or print a **Route guide**. Saving a different path preserves the earlier one. Reading back against an arrow never reverses the arrow's meaning.

To print or download a reading plan, choose **Study guide** in an article or expanded learning path. The saved library can build a guide from the current page. Notes are excluded unless you select them. Check the preview before sharing. A guide cannot restore a study.

The regular edition stores one versioned Learning State snapshot. Version 2 adds the atlas version and the underlying file-open pack digest. Exports contain these identities, a schema version, revision, UTC timestamp and a `study` object.

| Category | Contents |
| --- | --- |
| Context | Route, projection, selected ID, event, lesson, example, neighborhood root, expansion, filters, panel, pane and up to 24 return points |
| Attempts | Latest committed choice, outcome, attempt count and whether a correct answer was previously demonstrated |
| Artifacts | Canonical anchor, optional route or story identity, fallback component when available, bookmark and a private note up to 2,000 characters |
| Goals | Completed code exercises, trace recall and multi-call goals, recorded separately from knowledge checks |
| Preferences | Theme, motion, text, panel settings and editor preference |

The rail displays the current learning path. **Learning progress** counts 755 topic questions across the atlas. File open has four checks and Process handles has three. Each other topic has two. A correct committed answer earns one credit. Visiting a page, choosing a response without checking, or replaying an animation earns none. A later mistake updates the most recent feedback and puts the item in review without removing earlier credit. **Study reminders** offers short review rounds. Code and trace goals each have their own completion marker. In **Rebuild trace**, pick the next link from memory. Review the links you missed or needed a clue for. Recall each link independently to finish. Only the completion marker is saved.

In the file-open lesson each correct answer accounts for one quarter of that topic's checks. The next lesson unlocks when its prerequisite has been demonstrated. Select the path or progress ring to resume.

**GitHub Pages and portable HTML** keep your study in the open tab until you reload or close it. Open **Learning state** using **Save / load** or **Export changes**. Choose **Export JSON** and check that `microsoftica-learning.json` was saved. Choose **I saved this backup** after confirming the file exists. Use **Import local JSON** on the next visit and confirm the replacement. All editions accept the same compatible backup. Never rely on a browser's close warning as a backup.

**Local edition** uses the browser's storage at the current origin. Open `http://127.0.0.1:4173/` in the same profile. A different port, browser or profile has a different store.

After an answer or goal, look for **Progress saved locally** before closing the local edition. **Saving progress…** means a transaction is pending. **Progress in this tab** means you should export a backup. For changes awaiting a save or export, the app requests a browser warning on close. Browsers can suppress that warning. Verify your backup before you choose **I saved this backup**. A new note, answer, goal, preference or bookmark reactivates the export reminder if storage is still unavailable. Browsing by itself never requires a backup.

A Dexie repository serializes writes to IndexedDB under `microsoftica-learning`. During a burst of changes it keeps the most recent complete snapshot behind the write in progress. Import, reset and reload have separate positions in the queue. It compares the persisted revision inside each transaction, writes a complete replacement and checks the read-back before success. UTC time is assigned at that boundary. Both quarantine and reset increment the revision so an older tab cannot restore removed work, even without cross-tab notifications. A reset removes study and quarantine records, retaining only the revision. At the largest safe integer the store becomes read-only to prevent rollover. Close any other active copies before replacing state. A conflicting tab keeps its own edits and offers export or explicit reload. Export first if you need a copy of those edits.

**Learning state** shows the current categories, revision, JSON and export size. Import accepts a UTF-8 JSON file up to 1 MiB with at most 4,096 saved items. Only validated snapshots can replace the local state after confirmation. Confirming import replaces the current state and clears the temporary editor. Each note is limited to 2,000 UTF-16 code units and 9,000 bytes in its escaped JSON string. The combined byte budget can be reached before the item limit. Space is reserved for answers, goals, navigation and preferences. A former anchor can be relinked, or removed with confirmation to free a slot. Cancel is the default. A failed database transaction leaves the previous durable state intact. Keep backups safe because exported files are unencrypted and contain any notes you wrote.

Version 1 file-open records can migrate into the atlas, including preview version 0 snapshots without a revision. Earlier compatible packs preserve valid references and compatible assessed outcomes. Answer history that contradicts the current check fails validation before replacement. Removed navigation references fall back to an available entry. Saved items retain their former ID and can be relinked. Future schemas and newer atlas or pack versions, including a newer minor or patch release, stay read-only. A failed reload preserves the active study and editor draft. Confirmed replacements hold the dialog open until the operation settles. Malformed records are isolated under a quarantine key until explicit replacement or reset. If browser storage is unavailable for 4.5 seconds at startup, the workbench continues in memory. A late database connection cannot replace the active session. Storage denial or quota failure also leaves the tab usable in memory. Export before leaving that tab. A memory-only reset cannot erase inaccessible records in browser storage.

## Addresses and history

These examples open in the web edition. To use one locally, paste the part beginning with `#/` into the search box in your running app.

- [NTDLL in the overview](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/explore/component.ntdll?workflow=workflow.windows&view=layer.overview)
- [Virtualization article](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/article/workflow.virtualization)
- [ReadFile parameter](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/api/workflow.windows?part=1)
- [File-open lesson](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/learn/workflow.file-open)

Activities can open directly from the chain icon beside **Close**. Select **Copy address** or **Copy fragment**. If clipboard access is unavailable the text is selected for manual copying. These links use published IDs. They exclude queries, notes, answers, results, file paths and draft text. Timelines include the current step and view. Programs and examples specify a language. Local edits in a receiving tab take priority. The link opens its activity once, then the browser shows the underlying workbench address. Copy with the chain icon to preserve the activity itself.

| Destination | Local link |
| --- | --- |
| Investigation | [Why did 256 bytes return only 96?](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/investigate/windows) |
| Story scene | [The Open dialog](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/story/open.dialogs.filter-list) |
| Same scene on the workstation | [Follow a task](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/task/open.dialogs.filter-list) |
| Workstation component | [NTDLL](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/system/windows.ntdll) |
| Office scenario | [DNS zone](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/office/lookup.a.dns-zone) |
| Experiment | [Draw on the grid](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/experiment/pen) |
| Multi-call program | [The file cursor in Python](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/program/windows.python) |
| Complete example | [ReadFile in Rust](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/example/windows.rust) |
| Timeline | [System call handoff](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/timeline/windows.ntdll.handoff) |

An example location is `#/explore/component.io-manager?workflow=workflow.file-open&view=graph.sources&step=7&lesson=learning.file-open.kernel-io`. The route can encode the entity, workflow, projection, tab, event number and lesson. A component entry can also name an inspected item and a comparison topic. An API link can name an argument. Use **Local link** to copy a fragment in the portable edition without including the local file path. The parser rejects unknown parameters, duplicates and unresolved IDs. Invalid routes offer a return to the known workflow. Browser history state carries only an opaque, randomly generated local entry ID. Up to 80 corresponding context snapshots stay in memory. An explicit trace dossier selection creates a return point. Playback ticks and manual steps within a pane update the existing entry. A rejected history write leaves editing and local saving available, with a notice that the address may be stale. Editing a note or draft creates no entry.

## Verification scope

Production fixtures use the actual application, strict response headers, local assets and isolated browser profiles. Tests cover reproducible content compilation, dependency direction, the simulator import closure, grammar mutation, visual and semantic parity, keyboard use, accessible names, missing libraries, local egress, navigation, progress and transaction failure. The pinned React Flow declarations conflict with TypeScript's exact optional property checking. The browser project skips third-party declaration body checks while retaining strict checking, exact optional properties and indexed access checks for project source. The Node project continues to check its dependency declarations.

For a manual release pass, use physical touch input, a Windows screen reader with Chromium, current Firefox and native Safari, Windows forced colors, real 200% and 400% browser zoom and reduced motion. Confirm a learner can find evidence, describe the boundary, change sharing, recover after a failed edit, complete a check and return to saved work. Device, participant and independent review findings must be recorded as observed. Automated browser fixtures are supplementary evidence.
