use windows_sys::Win32::Storage::FileSystem::{
    CreateFileW, FILE_ATTRIBUTE_NORMAL, FILE_SHARE_READ, OPEN_EXISTING
};
use windows_sys::Win32::Foundation::GENERIC_READ;
use windows_sys::core::w;
use std::ptr::{null, null_mut};

let file = unsafe {
    CreateFileW(
        w!("C:/Atlas/notes.txt"), GENERIC_READ, FILE_SHARE_READ,
        null(), OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL, null_mut()
    )
};
