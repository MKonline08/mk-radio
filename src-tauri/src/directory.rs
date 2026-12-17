use serde::Serialize;
use std::time::Duration;

const DIRECTORY_URL: &str = "http://rx.linkfanel.net/kiwisdr_com.js";

#[derive(Serialize, Clone)]
pub struct DirectoryEntry {
    pub id: String,
    pub name: String,
    pub host: String,
    pub port: u16,
    pub location: String,
    pub lat: f64,
    pub lon: f64,
    pub users: u32,
    pub users_max: u32,
    pub bands: String,
    pub antenna: String,
    pub snr: u32,
}

/// Parses `"(lat, lon)"` as published in the directory's `gps` field.
fn parse_gps(raw: &str) -> Option<(f64, f64)> {
    let trimmed = raw.trim().trim_start_matches('(').trim_end_matches(')');
    let (a, b) = trimmed.split_once(',')?;
    let lat = a.trim().parse::<f64>().ok()?;
    let lon = b.trim().parse::<f64>().ok()?;
    if lat == 0.0 && lon == 0.0 {
        return None;
    }
    if !(-90.0..=90.0).contains(&lat) || !(-180.0..=180.0).contains(&lon) {
        return None;
    }
    Some((lat, lon))
}

/// `bands` is published in Hz, e.g. `"0-30000000"`.
fn format_bands(raw: &str) -> String {
    match raw.split_once('-') {
        Some((lo, hi)) => match (lo.trim().parse::<f64>(), hi.trim().parse::<f64>()) {
            (Ok(lo), Ok(hi)) => format!("{:.0}-{:.0} kHz", lo / 1000.0, hi / 1000.0),
            _ => String::new(),
        },
        None => String::new(),
    }
}

fn first_number(raw: &str) -> u32 {
    raw.split(',')
        .next()
        .and_then(|s| s.trim().parse::<u32>().ok())
        .unwrap_or(0)
}

fn to_entry(v: &serde_json::Value) -> Option<DirectoryEntry> {
    let get = |k: &str| v.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();

    if get("offline") != "no" || get("status") != "active" {
        return None;
    }

    let url = get("url");
    if url.is_empty() {
        return None;
    }

    // The directory publishes bare `http://host[:port]` with no path.
    let without_scheme = url.strip_prefix("http://").or_else(|| url.strip_prefix("https://"))?;
    let authority = without_scheme.split('/').next()?;
    let (host, port) = match authority.rsplit_once(':') {
        Some((h, p)) => (h.to_string(), p.parse::<u16>().unwrap_or(80)),
        None => (authority.to_string(), 80),
    };
    if host.is_empty() {
        return None;
    }

    let users = get("users").parse::<u32>().unwrap_or(0);
    let users_max = get("users_max").parse::<u32>().unwrap_or(0);
    if users_max == 0 {
        return None;
    }

    let (lat, lon) = parse_gps(&get("gps"))?;

    Some(DirectoryEntry {
        id: get("id"),
        name: get("name"),
        host,
        port,
        location: get("loc"),
        lat,
        lon,
        users,
        users_max,
        bands: format_bands(&get("bands")),
        antenna: get("antenna"),
        snr: first_number(&get("snr")),
    })
}

/// Fetches the public KiwiSDR directory.
///
/// The published file is a JS assignment wrapping a JSON array that carries
/// trailing commas, so the array is sliced out and the commas stripped before
/// parsing.
#[tauri::command]
pub async fn fetch_directory() -> Result<Vec<DirectoryEntry>, String> {
    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(30))
        .user_agent("MKRadio/0.1")
        .build()
        .map_err(|e| e.to_string())?;

    let body = client
        .get(DIRECTORY_URL)
        .send()
        .await
        .map_err(|e| format!("Could not reach the receiver directory: {e}"))?
        .text()
        .await
        .map_err(|e| format!("Could not read the receiver directory: {e}"))?;

    let start = body.find('[').ok_or("Directory response was not in the expected format")?;
    let end = body.rfind(']').ok_or("Directory response was truncated")?;
    if end <= start {
        return Err("Directory response was not in the expected format".into());
    }

    let mut json = String::with_capacity(end - start + 1);
    let slice = &body[start..=end];
    let bytes = slice.as_bytes();
    let mut i = 0;
    let mut in_string = false;
    let mut escaped = false;

    while i < bytes.len() {
        let c = bytes[i] as char;

        if in_string {
            json.push(c);
            if escaped {
                escaped = false;
            } else if c == '\\' {
                escaped = true;
            } else if c == '"' {
                in_string = false;
            }
            i += 1;
            continue;
        }

        if c == '"' {
            in_string = true;
            json.push(c);
            i += 1;
            continue;
        }

        if c == ',' {
            // Drop the comma when the next non-space character closes a container.
            let mut j = i + 1;
            while j < bytes.len() && (bytes[j] as char).is_whitespace() {
                j += 1;
            }
            if j < bytes.len() && (bytes[j] == b']' || bytes[j] == b'}') {
                i += 1;
                continue;
            }
        }

        json.push(c);
        i += 1;
    }

    let parsed: Vec<serde_json::Value> =
        serde_json::from_str(&json).map_err(|e| format!("Could not parse the directory: {e}"))?;

    let mut entries: Vec<DirectoryEntry> = parsed.iter().filter_map(to_entry).collect();

    // Receivers with free slots first, then by reported signal-to-noise.
    entries.sort_by(|a, b| {
        let a_free = a.users < a.users_max;
        let b_free = b.users < b.users_max;
        b_free.cmp(&a_free).then(b.snr.cmp(&a.snr))
    });

    Ok(entries)
}
