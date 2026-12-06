//! Thin C-ABI boundary for Swift (iOS/macOS), Kotlin/JNI (Android), and native desktop shells.

use std::ffi::{CStr, CString};
use std::os::raw::c_char;

use crate::GardenCore;

/// Create a new `GardenCore` handle (free with `garden_core_free`).
#[unsafe(no_mangle)]
pub extern "C" fn garden_core_new() -> *mut GardenCore {
    Box::into_raw(Box::new(GardenCore::in_memory()))
}

/// Destroy a `GardenCore` handle created by `garden_core_new`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn garden_core_free(handle: *mut GardenCore) {
    if !handle.is_null() {
        drop(unsafe { Box::from_raw(handle) });
    }
}

/// Invoke any `CoreRequest` JSON method and return a heap-allocated C string (free with `garden_string_free`).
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
#[unsafe(no_mangle)]
pub unsafe extern "C" fn garden_string_free(ptr: *mut c_char) {
    if !ptr.is_null() {
        drop(unsafe { CString::from_raw(ptr) });
    }
}
