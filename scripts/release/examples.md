# Windows call examples

These are the complete source listings in Encyclopedia Microsoftica. The collection covers 48 Windows APIs and concepts in C++17, C#, Rust, Python and PowerShell. Each of the 240 files is a small standalone console program. No executable, installer, build script or compiler is included. You can read every example in the atlas without installing any tools.

## Start with a short read

Open **Guided labs → Complete examples** in the atlas. Choose **ReadFile** and a language. Compare the four steps with `windows` in that language's folder. A program asks for 256 bytes from a 96-byte message. How many can it actually use?

Choose **Compare languages** and then **Find call**. Compare which argument receives the count in each program. **Swap languages** changes which language the simulator will use. To see the setup and cleanup around the highlighted step, choose **Full programs**.

Choose **Try 256 bytes** and **Simulate**. The model reads a file. The standalone example reads an anonymous pipe. Both demonstrate how to count the bytes returned. Only the file has a position. Use the comparison notes in [Examples.md](../../content/packs/windows/listings.json) to check what each program demonstrates.

## What you can compare

| Question | Programs |
| --- | --- |
| Can the next call read the same bytes? | `windows` reads, while `ipc` peeks at the same message three times. |
| Does changing the order matter? | `wait-array` swaps two signaled events. `file-times` keeps the second argument fixed at noon. |
| How long is a string? | `unicode`, `normalization` and `bstr` expose different units and termination rules. |
| Where does the path begin or end? | `combine-path`, `find-extension` and `unc-share` operate on text without opening a file. |
| What does a shape contain? | `point-hit` tests an edge. `gdi-combine` and `gdi-box` compare filled area with the surrounding rectangle. |
| Does parsing require a connection? | `addressing`, `format-address`, `url-parts` and `rpc-binding` use local data. |
| How does the caller know what to release? | `counted-text` borrows a buffer. `native-conversion` compares caller storage with an allocation from NTDLL. |
| Can two handles mean one object? | `handles` compares flags. `handle-identity` asks Windows whether each pair refers to the same event. |
| Where does another byte go? | `io-buffers` counts the pages touched by a range. `etw-payload` computes byte offsets from three descriptors without emitting events. |
| Why do two windows have ID 101? | `window-controls` looks inside a particular panel. `window-parent` and `window-ancestors` distinguish ownership from containment. |

## Optional local use

Read the source first. Extract to a new folder you control, separate from project files. Use an ordinary Windows x64 user session. Only choose a language whose tools are already available to you. Keep your machine's normal script and application policies in place. If local execution is restricted, stay with the reader and recorded output.

Many programs make Windows calls when run outside the atlas. The driver macro example uses a local calculation. The event descriptor and status examples identify which versions use an SDK helper. All use prepared inputs.

The window and message examples create hidden windows on the current thread. Run them separately in a new console process. The settings example briefly sets a process-local variable called `SHELF` and stops if either sample name is already in use. Leave any existing names in place and read the recorded example in that case.

The recorded programs used x64 Windows build 10.0.26300 and Windows SDK 10.0.26100.0. The two NTDLL examples use the SDK import library for native builds. The handle identity sample uses OneCore.lib on that SDK. Hardware, locale, Windows version and toolchain differences can affect results.

The C++ and Rust commands write build files. The .NET SDK and PowerShell can also write temporary or build files. Toolchains may check their own configuration or package sources.

These commands use PowerShell syntax. Start each row in the folder shown. Run only one example at a time. Choose a different file by replacing `windows` with its name from [Examples.md](../../content/packs/windows/listings.json). Use a fresh session for each PowerShell example.

| Folder | Environment | First program |
| --- | --- | --- |
| `python` | [Python 3](https://docs.python.org/3/using/cmdline.html) with ctypes | `python -I -B .\windows.py` |
| `cpp` | [x64 Developer PowerShell with MSVC and Windows SDK](https://learn.microsoft.com/en-us/cpp/build/walkthrough-compiling-a-native-cpp-program-on-the-command-line?view=msvc-170) | `cl /nologo /std:c++17 /permissive- /EHsc /W4 /WX windows.cpp` then `.\windows.exe` if compilation succeeded |
| `csharp` | [.NET 10 SDK file-based apps](https://learn.microsoft.com/en-us/dotnet/core/sdk/file-based-apps) | `dotnet run --file .\windows.cs` |
| `rust` | [Rust 2024 with the Windows MSVC target and linker](https://doc.rust-lang.org/rustc/command-line-arguments.html) | `rustc --edition=2024 -D warnings windows.rs` then `.\windows.exe` if compilation succeeded |
| `powershell` | [PowerShell 7](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.core/about/about_pwsh?view=powershell-7.5) with Add-Type available | `pwsh -NoProfile -NonInteractive -File .\windows.ps1` |

Compare the result to the output below the example in [Examples.md](../../content/packs/windows/listings.json). A failed build, a missing DLL, a blocked script or an error from the API means the example could not finish in that environment. Check the compiler or runtime message before continuing.

## Reading the evidence

In `unc-compare`, the third pair shares the same server and share, with no suffix on the first path. [Microsoft Learn](https://learn.microsoft.com/en-us/windows/win32/api/shlwapi/nf-shlwapi-pathissamerootw#return-value) specifies FALSE for that pair. The simulator follows the reference. The five programs returned TRUE on the recorded build. Test the case on each Windows version you intend to support.

All five programs for each call produced the same printed lines in a Windows x64 run. The C# check used the SDK's Roslyn compiler and .NET runtime directly. The table uses the SDK's convenient single-file command. [observed.json](../../content/packs/windows/observed.json) records the exact tools, output, check times and SHA-256 of every source file using UTF-8, LF line endings and one trailing newline. The checks compare standard output after normalizing line endings and removing trailing whitespace. A matching result supports the specific case only. See the linked API references for conditions and limits.
