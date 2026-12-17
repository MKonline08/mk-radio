//! Protocol probe: connects to a public KiwiSDR and reports what frames arrive.
//! Run with: cargo run --example probe_kiwi -- <host> <port> <freq_khz> <mode>

use futures_util::{SinkExt, StreamExt};
use std::collections::HashMap;
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tokio_tungstenite::tungstenite::Message;

#[tokio::main]
async fn main() {
    let args: Vec<String> = std::env::args().collect();
    let host = args.get(1).cloned().unwrap_or_else(|| "kiwisdr.sk3w.se".into());
    let port: u16 = args.get(2).and_then(|s| s.parse().ok()).unwrap_or(8073);
    let freq: f64 = args.get(3).and_then(|s| s.parse().ok()).unwrap_or(4625.0);
    let mode = args.get(4).cloned().unwrap_or_else(|| "usb".into());

    let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs();
    let url = format!("ws://{host}:{port}/kiwi/{stamp}/SND");
    println!("--> connecting {url}");

    let connect = tokio_tungstenite::connect_async(&url);
    let (stream, _) = match tokio::time::timeout(Duration::from_secs(12), connect).await {
        Err(_) => {
            println!("TIMEOUT: no response within 12s");
            return;
        }
        Ok(Err(e)) => {
            println!("CONNECT FAILED: {e}");
            return;
        }
        Ok(Ok(v)) => v,
    };
    println!("--> websocket open");

    let (mut write, mut read) = stream.split();

    for cmd in [
        "SET auth t=kiwi p=".to_string(),
        "SET AR OK in=12000 out=48000".to_string(),
        "SET squelch=0 max=0".to_string(),
        "SET agc=1 hang=0 thresh=-100 slope=6 decay=1000 manGain=50".to_string(),
        "SET compression=1".to_string(),
        format!("SET mod={mode} low_cut=300 high_cut=2700 freq={freq:.2}"),
    ] {
        println!("--> {cmd}");
        if let Err(e) = write.send(Message::Text(cmd.into())).await {
            println!("SEND FAILED: {e}");
            return;
        }
    }

    let mut snd_frames = 0usize;
    let mut other_tags: HashMap<String, usize> = HashMap::new();
    let mut total_audio_bytes = 0usize;
    let mut smeter_samples: Vec<f64> = Vec::new();
    let mut first_frame_dump = false;

    let deadline = tokio::time::Instant::now() + Duration::from_secs(15);

    loop {
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        if remaining.is_zero() {
            break;
        }
        let next = tokio::time::timeout(remaining, read.next()).await;
        let msg = match next {
            Err(_) => break,
            Ok(None) => {
                println!("<-- stream ended");
                break;
            }
            Ok(Some(Err(e))) => {
                println!("<-- read error: {e}");
                break;
            }
            Ok(Some(Ok(m))) => m,
        };

        match msg {
            Message::Text(t) => {
                let t = t.to_string();
                if t.len() > 200 {
                    println!("<-- MSG {}…", &t[..200]);
                } else {
                    println!("<-- {t}");
                }
            }
            Message::Binary(b) => {
                if b.len() < 3 {
                    continue;
                }
                let tag = String::from_utf8_lossy(&b[0..3]).to_string();
                if tag == "SND" {
                    snd_frames += 1;
                    if b.len() >= 10 {
                        let raw = (((b[8] as u16) << 8) | b[9] as u16) & 0x0fff;
                        smeter_samples.push(raw as f64 / 10.0 - 127.0);
                        total_audio_bytes += b.len() - 10;
                    }
                    if !first_frame_dump {
                        first_frame_dump = true;
                        let head: Vec<String> =
                            b.iter().take(16).map(|x| format!("{x:02x}")).collect();
                        println!(
                            "<-- first SND frame: len={} head=[{}]",
                            b.len(),
                            head.join(" ")
                        );
                    }
                } else {
                    *other_tags.entry(tag).or_insert(0) += 1;
                }
            }
            _ => {}
        }
    }

    println!("\n===== RESULT =====");
    println!("SND frames:        {snd_frames}");
    println!("audio payload:     {total_audio_bytes} bytes");
    if !smeter_samples.is_empty() {
        let avg: f64 = smeter_samples.iter().sum::<f64>() / smeter_samples.len() as f64;
        let min = smeter_samples.iter().cloned().fold(f64::MAX, f64::min);
        let max = smeter_samples.iter().cloned().fold(f64::MIN, f64::max);
        println!("S-meter dBm:       avg {avg:.1}  min {min:.1}  max {max:.1}");
    }
    for (tag, n) in &other_tags {
        println!("other tag {tag:?}: {n}");
    }
    if snd_frames > 0 {
        // 12 kHz ADPCM at 2 samples/byte over the capture window.
        let secs = total_audio_bytes as f64 * 2.0 / 12000.0;
        println!("≈ {secs:.1}s of 12 kHz audio decoded");
        println!("VERDICT: audio stream OK");
    } else {
        println!("VERDICT: no audio frames received");
    }
}
