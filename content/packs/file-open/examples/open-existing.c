#include <windows.h>

HANDLE file = CreateFileW(
    L"C:/Atlas/notes.txt", GENERIC_READ, FILE_SHARE_READ,
    NULL, OPEN_EXISTING,
    FILE_ATTRIBUTE_NORMAL, NULL
);
