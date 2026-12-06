import Darwin
import Foundation

/// Thin Swift dynamic bridge to `libgarden_ffi.dylib` (`garden_core_open`, `garden_invoke`,
/// `garden_string_free`, `garden_core_free`). Mirrors `bitos-pocketzap`'s `GARDEN_CORE_LIB` loader.
public final class GardenCoreClient {
    private typealias OpenFn = @convention(c) (UnsafePointer<CChar>?) -> UnsafeMutableRawPointer?
    private typealias FreeFn = @convention(c) (UnsafeMutableRawPointer?) -> Void
    private typealias InvokeFn = @convention(c) (UnsafeMutableRawPointer?, UnsafePointer<CChar>?) -> UnsafeMutablePointer<CChar>?
    private typealias StringFreeFn = @convention(c) (UnsafeMutablePointer<CChar>?) -> Void

    private let dylib: UnsafeMutableRawPointer
    private let handle: UnsafeMutableRawPointer
    private let freeFn: FreeFn
    private let invokeFn: InvokeFn
    private let stringFreeFn: StringFreeFn

    public enum BridgeError: Error, CustomStringConvertible {
        case libraryLoadFailed(String)
        case symbolMissing(String)
        case coreOpenFailed

        public var description: String {
            switch self {
            case .libraryLoadFailed(let msg): return "Failed to load libgarden_ffi.dylib: \(msg)"
            case .symbolMissing(let name): return "Missing FFI symbol: \(name)"
            case .coreOpenFailed: return "garden_core_open returned null"
            }
        }
    }

    public init(libraryPath: String, dbPath: String? = nil) throws {
        guard let lib = dlopen(libraryPath, RTLD_NOW) else {
            let err = dlerror().map { String(cString: $0) } ?? "unknown dlopen error"
            throw BridgeError.libraryLoadFailed(err)
        }
        self.dylib = lib

        guard let openSym = dlsym(lib, "garden_core_open") else { throw BridgeError.symbolMissing("garden_core_open") }
        guard let freeSym = dlsym(lib, "garden_core_free") else { throw BridgeError.symbolMissing("garden_core_free") }
        guard let invokeSym = dlsym(lib, "garden_invoke") else { throw BridgeError.symbolMissing("garden_invoke") }
        guard let strFreeSym = dlsym(lib, "garden_string_free") else { throw BridgeError.symbolMissing("garden_string_free") }

        let openFn = unsafeBitCast(openSym, to: OpenFn.self)
        self.freeFn = unsafeBitCast(freeSym, to: FreeFn.self)
        self.invokeFn = unsafeBitCast(invokeSym, to: InvokeFn.self)
        self.stringFreeFn = unsafeBitCast(strFreeSym, to: StringFreeFn.self)

        let configJson: String = dbPath.map { "{\"dbPath\":\"\($0)\"}" } ?? "{}"
        guard let core = configJson.withCString({ openFn($0) }) else {
            dlclose(lib)
            throw BridgeError.coreOpenFailed
        }
        self.handle = core
    }

    deinit {
        freeFn(handle)
        dlclose(dylib)
    }

    public func invoke(json: String) -> String {
        let ptr = json.withCString { invokeFn(handle, $0) }
        guard let ptr else {
            return "{\"status\":\"err\",\"error\":\"null response\"}"
        }
        defer { stringFreeFn(ptr) }
        return String(cString: ptr)
    }
}
