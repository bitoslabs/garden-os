import Foundation

/// Swift mirror of `garden_contract::WeatherProviderKind`.
public enum WeatherProviderKind: String, Codable, Sendable {
    case openMeteo = "open-meteo"
    case custom
}

/// Swift mirror of `garden_contract::WeatherSettings`.
///
/// `apiKey` and `iotToken` are device-local secrets: keep them in the
/// Keychain/Keystore and never publish them to relays or backups.
public struct WeatherSettings: Codable, Sendable, Equatable {
    public var provider: WeatherProviderKind
    public var customUrl: String
    public var apiKey: String
    public var refreshMinutes: UInt32
    public var showOnDashboard: Bool
    public var iotEnabled: Bool
    public var iotUrl: String
    public var iotToken: String

    public init(
        provider: WeatherProviderKind = .openMeteo,
        customUrl: String = "",
        apiKey: String = "",
        refreshMinutes: UInt32 = 20,
        showOnDashboard: Bool = true,
        iotEnabled: Bool = false,
        iotUrl: String = "",
        iotToken: String = ""
    ) {
        self.provider = provider
        self.customUrl = customUrl
        self.apiKey = apiKey
        self.refreshMinutes = refreshMinutes
        self.showOnDashboard = showOnDashboard
        self.iotEnabled = iotEnabled
        self.iotUrl = iotUrl
        self.iotToken = iotToken
    }

    var wireValue: [String: Any] {
        [
            "provider": provider.rawValue,
            "customUrl": customUrl,
            "apiKey": apiKey,
            "refreshMinutes": refreshMinutes,
            "showOnDashboard": showOnDashboard,
            "iotEnabled": iotEnabled,
            "iotUrl": iotUrl,
            "iotToken": iotToken
        ]
    }
}

/// Swift mirror of `garden_contract::WeatherReading`.
public struct WeatherReading: Codable, Sendable, Equatable {
    public var temperatureC: Double?
    public var humidityPct: Double?
    public var windSpeedKmh: Double?
    public var precipitationMm: Double?
    public var weatherCode: UInt16?
    public var soilMoisturePct: Double?
}

public enum WeatherBridgeError: Error, CustomStringConvertible {
    case core(String)
    case malformedResponse

    public var description: String {
        switch self {
        case .core(let message): return "GardenCore weather error: \(message)"
        case .malformedResponse: return "Malformed GardenCore weather response"
        }
    }
}

private struct FFIEnvelope<T: Decodable>: Decodable {
    let status: String
    let data: T?
    let error: String?
}

public extension GardenCoreClient {
    /// Fetch the canonical default settings from `garden-contract`.
    func weatherDefaults() throws -> WeatherSettings {
        try weatherCall(method: "weather_defaults", params: nil)
    }

    /// Resolve the current-conditions URL for the configured provider.
    func weatherBuildUrl(_ settings: WeatherSettings, lat: Double, lng: Double) throws -> String {
        try weatherCall(
            method: "weather_build_url",
            params: ["settings": settings.wireValue, "lat": lat, "lng": lng]
        )
    }

    /// Normalize an Open-Meteo or generic provider JSON payload.
    func weatherNormalize(payloadJSON: String) throws -> WeatherReading {
        try weatherCall(method: "weather_normalize", params: ["payload_json": payloadJSON])
    }

    /// Normalize a local IoT gateway JSON payload.
    func iotNormalize(payloadJSON: String) throws -> WeatherReading {
        try weatherCall(method: "iot_normalize", params: ["payload_json": payloadJSON])
    }

    private func weatherCall<T: Decodable>(method: String, params: [String: Any]?) throws -> T {
        var payload: [String: Any] = ["method": method]
        if let params { payload["params"] = params }

        let requestData = try JSONSerialization.data(withJSONObject: payload)
        let requestJSON = String(decoding: requestData, as: UTF8.self)
        let responseJSON = invoke(json: requestJSON)

        let envelope = try JSONDecoder().decode(
            FFIEnvelope<T>.self,
            from: Data(responseJSON.utf8)
        )
        if envelope.status == "ok", let data = envelope.data {
            return data
        }
        throw WeatherBridgeError.core(envelope.error ?? "unknown error")
    }
}
