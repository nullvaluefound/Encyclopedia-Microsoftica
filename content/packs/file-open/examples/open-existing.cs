using System;
using System.Runtime.InteropServices;

[DllImport("kernel32.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
static extern IntPtr CreateFileW(string path, uint access, uint share,
    IntPtr security, uint disposition, uint flags, IntPtr template);

IntPtr file = CreateFileW(
    path: "C:/Atlas/notes.txt", access: 0x80000000, share: 1,
    security: IntPtr.Zero, disposition: 3,
    flags: 128, template: IntPtr.Zero
);
