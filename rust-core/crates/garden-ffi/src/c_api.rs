//! Thin C-ABI boundary for Swift (iOS/macOS), Kotlin/JNI (Android), and native desktop shells.

use std::ffi::{CStr, CString};
use std::os::raw::c_char;

use crate::{CoreConfig, GardenCore};

/// Create a new in-memory `GardenCore` handle (free with `garden_core_free`).
#[unsafe(no_mangle)]
pub extern "C" fn garden_core_new() -> *mut GardenCore {
    Box::into_raw(Box::new(GardenCore::in_memory()))
}

/// Open a `GardenCore` handle with a JSON `CoreConfig` (e.g. `{"dbPath":"/path/to/garden.db"}`).
/// Returns null if opening SQLite fails.
///
/// # Safety
/// `config_json` must be null or a valid NUL-terminated UTF-8 C string.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn garden_core_open(config_json: *const c_char) -> *mut GardenCore {
    if config_json.is_null() {
        return garden_core_new();
    }
    let raw = match unsafe { CStr::from_ptr(config_json) }.to_str() {
        Ok(s) => s,
        Err(_) => return std::ptr::null_mut(),
    };
    let config: CoreConfig = match serde_json::from_str(raw) {
        Ok(c) => c,
        Err(_) => return std::ptr::null_mut(),
    };
    match GardenCore::open(config) {
        Ok(core) => Box::into_raw(Box::new(core)),
        Err(_) => std::ptr::null_mut(),
    }
}

/// Destroy a `GardenCore` handle created by `garden_core_new` or `garden_core_open`.
///
/// # Safety
/// `handle` must be null or a pointer previously returned by `garden_core_new`/`garden_core_open` and not yet freed.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn garden_core_free(handle: *mut GardenCore) {
    if !handle.is_null() {
        drop(unsafe { Box::from_raw(handle) });
    }
}

/// Invoke any `CoreRequest` JSON method and return a heap-allocated C string (free with `garden_string_free`).
///
/// # Safety
/// `handle` must be a valid `GardenCore` pointer and `request_json` must be a valid NUL-terminated UTF-8 C string.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn garden_invoke(
    handle: *mut GardenCore,
    request_json: *const c_char,
) -> *mut c_char {
    if handle.is_null() || request_json.is_null() {
        return CString::new("{\"status\":\"err\",\"error\":\"null pointer\"}")
            .unwrap()
            .into_raw();
    }
    let core = unsafe { &*handle };
    let input = match unsafe { CStr::from_ptr(request_json) }.to_str() {
        Ok(s) => s,
        Err(_) => {
            return CString::new("{\"status\":\"err\",\"error\":\"invalid utf-8\"}")
                .unwrap()
                .into_raw();
        }
    };
    let output = core.invoke_json(input);
    CString::new(output)
        .unwrap_or_else(|_| CString::new("{\"status\":\"err\",\"error\":\"nul byte\"}").unwrap())
        .into_raw()
}

/// Free a string returned by `garden_invoke`.
///
/// # Safety
/// `ptr` must be null or a pointer previously returned by `garden_invoke` and not yet freed.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn garden_string_free(ptr: *mut c_char) {
    if !ptr.is_null() {
        drop(unsafe { CString::from_raw(ptr) });
    }
}
