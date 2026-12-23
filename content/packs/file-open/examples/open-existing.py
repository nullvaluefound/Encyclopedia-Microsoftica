import ctypes as ct
from ctypes import wintypes as wt

open_file = ct.WinDLL("kernel32", use_last_error=True).CreateFileW
open_file.argtypes = [wt.LPCWSTR, wt.DWORD, wt.DWORD,
                      wt.LPVOID, wt.DWORD, wt.DWORD, wt.HANDLE]
open_file.restype = wt.HANDLE
path = "C:/Atlas/notes.txt"
file = open_file(path, 0x80000000, 1, None, 3, 128, None)
print(file)
