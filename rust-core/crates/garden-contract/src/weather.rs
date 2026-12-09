//! Weather provider configuration and normalized live readings.
//!
//! This module is the single source of truth for how every platform resolves
//! the dashboard weather source: the built-in keyless Open-Meteo feed, a custom
//! Open-Meteo-compatible endpoint, or an optional local IoT sensor gateway.
//!
//! Secrets (`api_key`, `iot_token`) are device-local: they are never published
//! to Nostr relays or included in portable backups.

use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

/// Where live current-conditions data comes from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "kebab-case")]
#[ts(export)]
pub enum WeatherProviderKind {
    /// Built-in keyless global forecast (`api.open-meteo.com`).
    OpenMeteo,
    /// User-supplied Open-Meteo-compatible or generic JSON endpoint.
    Custom,
}

/// Per-device weather, auto-refresh, and IoT gateway configuration.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WeatherSettings {
    pub provider: WeatherProviderKind,
    /// Custom endpoint. Supports `{lat}`, `{lng}`/`{lon}` and `{key}` placeholders.
    pub custom_url: String,
    /// Optional API key, sent as `X-Api-Key` and substituted for `{key}`.
    pub api_key: String,
    /// Dashboard auto-refresh cadence in minutes.
    pub refresh_minutes: u32,
    /// Whether the dashboard renders the live weather strip.
    pub show_on_dashboard: bool,
    /// Overlay current conditions with a local HTTP JSON sensor gateway.
    pub iot_enabled: bool,
    pub iot_url: String,
    /// Optional gateway token, sent as `X-Api-Token`.
    pub iot_token: String,
}

impl Default for WeatherSettings {
    fn default() -> Self {
        Self {
            provider: WeatherProviderKind::OpenMeteo,
            custom_url: String::new(),
            api_key: String::new(),
            refresh_minutes: 20,
            show_on_dashboard: true,
            iot_enabled: false,
            iot_url: String::new(),
            iot_token: String::new(),
        }
    }
}

/// Errors raised while resolving a weather request URL.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
pub enum WeatherSettingsError {
    #[error("custom weather endpoint URL is not configured")]
    MissingCustomUrl,
    #[error("custom weather endpoint must start with http:// or https://")]
    InvalidScheme,
}

impl WeatherSettings {
    /// True when the IoT overlay is enabled and has a non-empty gateway URL.
    pub fn is_iot_ready(&self) -> bool {
        self.iot_enabled && !self.iot_url.trim().is_empty()
    }

    /// Resolve the current-conditions request URL for the given coordinates.
    ///
    /// Custom endpoints may embed `{lat}`, `{lng}`/`{lon}` and `{key}`
    /// placeholders. When no coordinate placeholder is present, `latitude` and
    /// `longitude` are appended as query parameters.
    pub fn build_url(&self, lat: f64, lng: f64) -> Result<String, WeatherSettingsError> {
        match self.provider {
            WeatherProviderKind::OpenMeteo => Ok(format!(
                "https://api.open-meteo.com/v1/forecast?latitude={lat:.4}&longitude={lng:.4}\
                 &current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m\
                 &daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max\
                 &timezone=auto&forecast_days=5"
            )),
            WeatherProviderKind::Custom => {
                let template = self.custom_url.trim();
                if template.is_empty() {
                    return Err(WeatherSettingsError::MissingCustomUrl);
                }
                if !(template.starts_with("http://") || template.starts_with("https://")) {
                    return Err(WeatherSettingsError::InvalidScheme);
                }

                let has_coords = template.contains("{lat}")
                    || template.contains("{lng}")
                    || template.contains("{lon}");
                let mut url = template
                    .replace("{lat}", &format!("{lat:.4}"))
                    .replace("{lng}", &format!("{lng:.4}"))
                    .replace("{lon}", &format!("{lng:.4}"))
                    .replace("{key}", self.api_key.trim());

                if !has_coords {
                    let separator = if url.contains('?') { '&' } else { '?' };
                    url.push(separator);
                    url.push_str(&format!("latitude={lat:.4}&longitude={lng:.4}"));
                }
                Ok(url)
            }
        }
    }
}

/// Normalized current conditions shared across platforms.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(export)]
pub struct WeatherReading {
    pub temperature_c: Option<f64>,
    pub humidity_pct: Option<f64>,
    pub wind_speed_kmh: Option<f64>,
    pub precipitation_mm: Option<f64>,
    pub weather_code: Option<u16>,
    pub soil_moisture_pct: Option<f64>,
}

const TEMP_KEYS: &[&str] = &[
    "temperature_2m",
    "temperature",
    "tempC",
    "temp_c",
    "temp",
    "main.temp",
];
const HUMIDITY_KEYS: &[&str] = &[
    "relative_humidity_2m",
    "humidity",
    "humidityPct",
    "rh",
    "relativeHumidity",
    "main.humidity",
];
const WIND_KEYS: &[&str] = &[
    "wind_speed_10m",
    "windSpeedKmh",
    "wind_speed",
    "windSpeed",
    "wind",
    "wind.speed",
];
const PRECIP_KEYS: &[&str] = &["precipitation", "precipMm", "precip", "rain", "rain.1h"];
const CODE_KEYS: &[&str] = &[
    "weather_code",
    "weatherCode",
    "weathercode",
    "code",
    "condition_code",
];
const SOIL_KEYS: &[&str] = &["soil_moisture", "soilMoisture", "soilMoisturePct", "soil"];

fn lookup<'a>(value: &'a Value, path: &str) -> Option<&'a Value> {
    let mut current = value;
    for part in path.split('.') {
        current = current.get(part)?;
    }
    Some(current)
}

fn as_number(value: &Value) -> Option<f64> {
    if let Some(n) = value.as_f64() {
        return Some(n);
    }
    value.as_str().and_then(|s| s.trim().parse::<f64>().ok())
}

fn first_number(sources: &[&Value], keys: &[&str]) -> Option<f64> {
    for source in sources {
        for key in keys {
            if let Some(value) = lookup(source, key)
                && let Some(n) = as_number(value)
            {
                return Some(n);
            }
        }
    }
    None
}

impl WeatherReading {
    /// Normalize an Open-Meteo response or a generic provider JSON payload.
    pub fn from_provider_json(raw: &str) -> Result<Self, serde_json::Error> {
        let root: Value = serde_json::from_str(raw)?;
        Ok(Self::from_value(&root))
    }

    /// Normalize a local IoT gateway payload.
    pub fn from_iot_json(raw: &str) -> Result<Self, serde_json::Error> {
        let root: Value = serde_json::from_str(raw)?;
        Ok(Self::from_value(&root))
    }

    fn from_value(root: &Value) -> Self {
        let mut sources = vec![root];
        for key in ["current", "observations", "data", "sensor", "main"] {
            if let Some(nested) = root.get(key)
                && nested.is_object()
            {
                sources.insert(0, nested);
            }
        }

        Self {
            temperature_c: first_number(&sources, TEMP_KEYS),
            humidity_pct: first_number(&sources, HUMIDITY_KEYS),
            wind_speed_kmh: first_number(&sources, WIND_KEYS),
            precipitation_mm: first_number(&sources, PRECIP_KEYS),
            weather_code: first_number(&sources, CODE_KEYS).map(|n| n.round().max(0.0) as u16),
            soil_moisture_pct: first_number(&sources, SOIL_KEYS),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_settings_build_open_meteo_url() {
        let url = WeatherSettings::default()
            .build_url(17.9757, 102.6331)
            .unwrap();
        assert!(url.starts_with("https://api.open-meteo.com/v1/forecast?"));
        assert!(url.contains("latitude=17.9757"));
        assert!(url.contains("longitude=102.6331"));
    }

    #[test]
    fn custom_settings_substitute_placeholders() {
        let settings = WeatherSettings {
            provider: WeatherProviderKind::Custom,
            custom_url: "https://api.example.com/w?lat={lat}&lon={lng}&key={key}".into(),
            api_key: "secret".into(),
            ..WeatherSettings::default()
        };
        let url = settings.build_url(1.5, 2.5).unwrap();
        assert_eq!(
            url,
            "https://api.example.com/w?lat=1.5000&lon=2.5000&key=secret"
        );
    }

    #[test]
    fn custom_settings_append_coords_when_missing() {
        let settings = WeatherSettings {
            provider: WeatherProviderKind::Custom,
            custom_url: "https://api.example.com/now".into(),
            ..WeatherSettings::default()
        };
        let url = settings.build_url(3.0, 4.0).unwrap();
        assert_eq!(
            url,
            "https://api.example.com/now?latitude=3.0000&longitude=4.0000"
        );
    }

    #[test]
    fn custom_settings_require_url() {
        let settings = WeatherSettings {
            provider: WeatherProviderKind::Custom,
            ..WeatherSettings::default()
        };
        assert_eq!(
            settings.build_url(1.0, 2.0),
            Err(WeatherSettingsError::MissingCustomUrl)
        );
    }

    #[test]
    fn normalize_open_meteo_payload() {
        let raw = r#"{
            "current": {
                "temperature_2m": 31.4,
                "relative_humidity_2m": 74,
                "precipitation": 0.2,
                "weather_code": 2,
                "wind_speed_10m": 9.1
            }
        }"#;
        let reading = WeatherReading::from_provider_json(raw).unwrap();
        assert_eq!(reading.temperature_c, Some(31.4));
        assert_eq!(reading.humidity_pct, Some(74.0));
        assert_eq!(reading.weather_code, Some(2));
    }

    #[test]
    fn normalize_generic_iot_payload() {
        let raw = r#"{ "tempC": "28.5", "humidity": 61, "wind": 4.2, "soil_moisture": 38 }"#;
        let reading = WeatherReading::from_iot_json(raw).unwrap();
        assert_eq!(reading.temperature_c, Some(28.5));
        assert_eq!(reading.humidity_pct, Some(61.0));
        assert_eq!(reading.wind_speed_kmh, Some(4.2));
        assert_eq!(reading.soil_moisture_pct, Some(38.0));
    }
}
