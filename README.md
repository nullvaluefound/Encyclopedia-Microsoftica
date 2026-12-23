<p align="center">
  <a href="https://nullvaluefound.github.io/Encyclopedia-Microsoftica/"><img src="docs/images/cover.svg" width="100%" alt="Encyclopedia Microsoftica — Trace a call from code to hardware"></a>
</p>

<p align="center">
  <strong><a href="https://nullvaluefound.github.io/Encyclopedia-Microsoftica/">Open the live atlas ↗</a></strong>
  &nbsp; · &nbsp; <a href="https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/investigate/windows">Try a first investigation</a>
  &nbsp; · &nbsp; <a href="docs/visual-guide.md">Take the illustrated tour</a>
  &nbsp; · &nbsp; <a href="BUILD.md">Build locally</a>
</p>

**Encyclopedia Microsoftica** is an independent, open-source guide to the architecture of Microsoft Windows. Start with a line of code, follow its path through the operating system, then change an input and see which part of the explanation changes. It runs in your browser on any desktop OS, with no installation or account required.

[![The interactive atlas showing a ReadFile call, the file system on the layered map, and a short read of 96 bytes in the Python playground.](docs/screenshots/atlas.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/)

<p align="center">
  <strong>376 topic maps</strong> &nbsp; · &nbsp; <strong>2,092 components</strong> &nbsp; · &nbsp; <strong>3,641 connections</strong> &nbsp; · &nbsp; <strong>5 languages</strong>
</p>

## Why did Windows return only 96 bytes?

A program asks for 256 bytes. The call succeeds, but the buffer receives only 96. Where did the other 160 go?

1. [Open Architecture Explorer](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/). In the playground choose **256 bytes**, then **Simulate**. On a phone, open **Simulator** first.
2. Select **Animate result**. Compare a 32-byte request with a 256-byte request. The model starts each run at the same position in a 96-byte file.
3. [Follow the handoff](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/timeline/windows.ntdll.handoff) from NTDLL into the system call boundary. Step forward and open the evidence for each stop.
4. [Try three consecutive reads](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/program/windows.python). Put a breakpoint before line 3. The file position is now 9 in a different, 12-byte example. How many bytes can the next call return?

<details>
<summary><strong>Check your prediction</strong></summary>

The request sets an upper bound. In the first model there are only 96 bytes left to return. In the second, the first two calls have consumed five and four bytes. Asking for six more yields the last three, <code>ICA</code>. The next read starts at the end of the file.

[![The simulation debugger paused before the third Python ReadFile call, with the file offset at 9 and three bytes left.](docs/screenshots/debugger.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/program/windows.python)

</details>

## Explore Windows from different starting points

| Start with a question | Open an activity | What to look for |
| :--- | :--- | :--- |
| What happens when I open a document? | [Follow the story](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/story/open.dialogs.filter-list) | Move from the file picker to the underlying calls. |
| Where does user mode end? | [Inspect NTDLL](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/system/windows.ntdll) | Switch between a workstation, a layered map and an entry with sources. |
| Must the computer contact a DNS server? | [Walk through a lookup](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/office/lookup.a.dns-server) | Compare a cache hit with a trip across the network. |
| What happens when two threads are ready? | [Change the schedule](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/experiment/cpu) | Step through a timeline and watch which thread runs. |
| How does a line of code become a drawing? | [Draw on a grid](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/experiment/pen) | Change a coordinate and replay the drawing calls. |
| Can a pending read beat cancellation? | [Race two events](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/experiment/io) | Change their order and inspect the final completion. |

### From one machine to a network

[![The system view connects a workstation illustration to Windows components, topic maps, code and lessons.](docs/screenshots/system.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/system/windows.ntdll)

Select a part of the workstation to find its maps. Use **Layers**, **Graph**, **Matrix** or **Outline** to examine the same relationships. Then open **Infrastructure** to explore 12 scenarios in a fictional office, including DNS, file sharing, remote sessions and web requests.

[![An animated DNS lookup in the office network, with the path from the PC to the configured server highlighted.](docs/screenshots/network.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/office/lookup.a.dns-server)

### From one call to a program

The playground has **1,880 editable examples** across Python, C/C++, C#, Rust and PowerShell. Compare language bindings, step through a call or use one of **48 multi-call labs** to watch handles, buffers and positions change. The [complete examples](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/example/windows.rust) pair 240 standalone listings with [recorded Windows output](content/packs/windows/observed.json).

[![The Python file cursor lab shows three editable calls alongside a byte-by-byte visualization and the result of each read.](docs/screenshots/python.png)](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/program/windows.python)

> [!NOTE]
> **The browser simulates supported code.** It parses the teaching examples and computes results from explicit models. It never runs arbitrary learner code or calls your operating system. Traces illustrate possible paths through Windows. Source links, model assumptions and separately recorded results help you check where the examples apply.

### Learn at your own pace

- Press **Ctrl+K** and try `User mode vs kernel mode`, `Read a file in Rust` or an API name. Press **?** for keyboard help.
- Follow a [guided investigation](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/#/investigate/windows), work through a lesson, bookmark a step or write a note. Use a link beside an activity to share its starting point.
- **Save before you leave.** The public site keeps study data in the current tab. Choose **Save / load** or **Export changes** → **Export JSON** before reloading or closing. Import the file when you return. The export includes private notes, so keep it private. Copy code drafts separately.

## Run it on your computer

Use Node.js **24.11.1** and npm **11.6.2** with the supplied lockfile.

```sh
git clone https://github.com/nullvaluefound/Encyclopedia-Microsoftica.git
cd Encyclopedia-Microsoftica
npm ci
npm start
```

Open `http://127.0.0.1:4173/`. This edition saves progress in your browser when storage is available. For a single HTML file you can open offline, run `npm run package:portable` and open the generated HTML in `releases/`.

| For readers | For contributors |
| --- | --- |
| [Ten illustrated exercises](docs/visual-guide.md) | [Build and test](BUILD.md) |
| [Workbench, shortcuts and backups](docs/workbench.md) | [Write or correct an entry](docs/content-packs.md) |
| [Local and offline editions](docs/deployment.md#local-edition) | [How GitHub Pages is built](docs/deployment.md#github-pages) |

## Help improve the encyclopedia

Found a misleading arrow, a version-specific result or an example that needs a clearer explanation? [Open an issue](https://github.com/nullvaluefound/Encyclopedia-Microsoftica/issues/new) with the activity link, what you expected and a reference. [Contributions](CONTRIBUTING.md) are welcome. Automated checks cover consistency and behavior. Independent technical review of the whole catalog remains open.

## License and independence

[MIT](LICENSE) covers the project's original code, teaching materials, illustrations and screenshots. [Third-party packages](https://nullvaluefound.github.io/Encyclopedia-Microsoftica/THIRD-PARTY-NOTICES.txt) retain their licenses. Linked documentation belongs to its respective owners.

Encyclopedia Microsoftica is an independent educational project. It is not affiliated with, sponsored by or endorsed by Microsoft. Microsoft and Windows are trademarks of the Microsoft group of companies.

<p align="center"><a href="https://nullvaluefound.github.io/Encyclopedia-Microsoftica/"><strong>Explore Encyclopedia Microsoftica ↗</strong></a></p>
