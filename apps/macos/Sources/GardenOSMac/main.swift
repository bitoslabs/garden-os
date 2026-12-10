import Foundation

let envPath = ProcessInfo.processInfo.environment["GARDEN_CORE_LIB"]
let defaultPath = "../../rust-core/target/release/libgarden_ffi.dylib"
let libPath = (envPath?.isEmpty == false ? envPath! : defaultPath)

if FileManager.default.fileExists(atPath: libPath) {
    do {
        let client = try GardenCoreClient(libraryPath: libPath)
        let response = client.invoke(json: "{\"method\":\"scale_capabilities\",\"params\":{\"tier\":\"commercial\"}}")
        print("[GardenOS macOS] Rust Core FFI connected -> \(response)")
    } catch {
        fputs("[GardenOS macOS] FFI error: \(error)\n", stderr)
        exit(1)
    }
} else {
    print("[GardenOS macOS] Build dylib first with `make build-desktop`, then run with GARDEN_CORE_LIB=...")
}
