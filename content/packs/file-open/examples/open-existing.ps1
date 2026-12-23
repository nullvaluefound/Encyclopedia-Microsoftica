$path = "C:/Atlas/notes.txt"
$access = 2147483648
$share = 1
$file = [Atlas.Native]::CreateFileW(
    $path, $access, $share, [IntPtr]::Zero,
    3, 128, [IntPtr]::Zero
)
