# Ten ways into Windows

[Open Encyclopedia Microsoftica](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/) · [Workbench controls](workbench.md) · [Build an offline copy](deployment.md#portable-edition)

Choose a question and follow its link. Each opens a working activity. If you already have a study session open, copy the part starting with `#/` into **Ctrl+K** in that tab. On the web, export any progress you want to keep before reloading. Code drafts stay in memory.

[![The layered map, component details, code editor and simulated read in one workspace.](screenshots/atlas.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/)

## 1. Follow a call into Windows

[Open the handoff at NTDLL](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/timeline/windows.ntdll.handoff). Start at Applications and follow the numbered stops. Read the record for the Win32 API, then select **NTDLL**. What changes when the trace crosses the purple system call boundary?

Use **Previous** and **Next** to examine one transition at a time. The trace is an illustration of one path. A cache hit or a network file can change the work below it.

[![NTDLL hands off toward the system call boundary at step three of the timeline.](screenshots/timeline.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/timeline/windows.ntdll.handoff)

## 2. Predict a short read

[Make a prediction](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/investigate/windows). The file has 96 bytes. Request 95, 96 and 97 bytes in separate simulations. Which two requests produce the same number of bytes? Which one counts as a short read?

In the playground, choose **256 bytes** and **Simulate**. Use **Animate result** to compare with 32. Return to the investigation to recall the path and test your explanation.

[![The investigation asks for a prediction, then offers practice, recall and a quiz.](screenshots/investigation.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/investigate/windows)

## 3. Carry state between calls

[Open the file cursor in Python](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/program/windows.python). This lab starts with a fresh 12-byte message. Run the starter program. Watch the position move from 0 to 5, then to 9 and finally to 12. The result on line 3 depends on both earlier reads.

[![Three consecutive calls read MICRO, SOFT and ICA from the simulated file.](screenshots/python.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/program/windows.python)

Choose **Debug**, set a breakpoint before line 3 and press **Continue**. Inspect the file offset and explain why only three bytes remain. Try changing a count, then compare runs. Changing languages preserves supported values.

[![A breakpoint pauses the model before the final read. The watch panel shows the position after each earlier call.](screenshots/debugger.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/program/windows.python)

## 4. Start with a return value

[Investigate a Registry read](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/investigate/registry) or search for `ERROR_MORE_DATA` and choose **Lab results**. Under **Registry**, compare two bytes of space with four. Look at the required size before deciding how to retry. The model uses a fictional value and has no access to your Registry.

## 5. Fix the order of two calls

[Open the process handle lab](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/program/process-handles.c). Choose **Read the ID** in the call palette and append it to the starter. Predict which line will fail and simulate. Select **Line 4**, move it up once, then repeat. Compare who owns the handle when the program asks for its ID.

## 6. Follow a lookup through the office

[Reach the configured DNS server](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/office/lookup.a.dns-server). Compare **Server needed** and **Cache hit**. Both paths can yield two candidates. Identify the machine and steps that a cache hit avoids, then use **Related code** to inspect the separate address-family exercise.

[![The office diagram highlights the PC and DNS server in a name lookup.](screenshots/network.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/office/lookup.a.dns-server)

For a different result, [fill a web request queue](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/office/web.b.app-pool) and compare **Room to wait** with **Queue full**. The office is an interactive model. The app sends no requests to the pictured machines.

## 7. Make a drawing from calls

[Open the GDI drawing board](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/experiment/pen). Choose **Blank**, use **Move** at (1, 7), then **Line** at (4, 1), (7, 7) and (1, 7). Use the arrow keys and Enter or enter coordinates. Choose **Read position**. Follow the three `LineTo` calls, then try **House** and locate the moves that draw nothing.

## 8. Send a key to a window

[Open the message loop](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/experiment/messages). With **Translate keys** on, send **Key A** and step to the queued character. Compare the current message and the queue. Repeat with translation off. Which action generated `WM_CHAR`? Turn off the automatic repaint and compare the app’s data with its display before choosing **Repaint**.

## 9. Race a pending read against cancellation

[Open the overlapped I/O experiment](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/experiment/io). Choose **Read wins**. At 10 ms a cancellation request is accepted. At 18 ms the read succeeds. In this model cancellation would have taken effect at 22 ms. Follow **Signal**, **Result** and **Retire**. Compare **Cancel wins** and explain why the caller needs a completion result in both cases.

## 10. Compare complete Windows programs

[Read the Rust example](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/example/windows.rust), then choose **Compare languages**. Use **Find call** and **Full programs** to see where each program allocates the buffer, receives the count and closes the handle. **Windows output** shows recorded runs of fixed examples. **Try 256 bytes** opens a separate browser exercise. The program uses a pipe and the teaching model uses a file.

For a disagreement worth examining, open [the UNC root comparison](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/example/unc-compare.c). In **Bare first** the model follows the [documented rule](https://learn.microsoft.com/en-us/windows/win32/api/shlwapi/nf-shlwapi-pathissamerootw#return-value). The [recorded programs](../content/packs/windows/observed.json) produced a different result on the tested build. Check the inputs, version and scope before applying either result elsewhere.

## Where to go next

[![A workstation drawing groups the desktop, processor, storage, network and other Windows topics.](screenshots/system.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/system/windows.ntdll)

[Pick a part of the workstation](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/system/windows.ntdll), [schedule two threads](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/experiment/cpu), [touch a memory page](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/experiment/memory) or [open a document](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/story/open.dialogs.filter-list). Use **Sources** to check a claim, and **Saved notes** to record what changed and why.

<details>
<summary>See the phone layout</summary>

[![A narrow system view with a touch-friendly grid of parts below the illustration.](screenshots/mobile.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/system/windows.ntdll)

</details>
