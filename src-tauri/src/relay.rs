use dashmap::DashMap;
use futures_util::{SinkExt, StreamExt};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Arc;
use tauri::ipc::{Channel, InvokeResponseBody};
use tokio::sync::mpsc;
use tokio_tungstenite::tungstenite::Message;

/// Frame type prefix on every payload pushed to the frontend channel.
const FRAME_TEXT: u8 = 0;
const FRAME_BINARY: u8 = 1;
const FRAME_CLOSED: u8 = 2;
const FRAME_ERROR: u8 = 3;

pub struct RelayState {
    next_id: AtomicU32,
    senders: DashMap<u32, mpsc::UnboundedSender<Message>>,
}

impl RelayState {
    pub fn new() -> Self {
        Self {
            next_id: AtomicU32::new(1),
            senders: DashMap::new(),
        }
    }
}

impl Default for RelayState {
    fn default() -> Self {
        Self::new()
    }
}

fn frame(kind: u8, payload: &[u8]) -> InvokeResponseBody {
    let mut buf = Vec::with_capacity(payload.len() + 1);
    buf.push(kind);
    buf.extend_from_slice(payload);
    InvokeResponseBody::Raw(buf)
}

/// Opens a WebSocket to `url` and relays both directions.
///
/// The webview runs in a secure context, which blocks plain `ws://` as mixed
/// content; proxying through the Rust side keeps public HTTP-only receivers
/// reachable without weakening the webview's own policy.
#[tauri::command]
pub async fn relay_connect(
    state: tauri::State<'_, Arc<RelayState>>,
    url: String,
    on_frame: Channel<InvokeResponseBody>,
) -> Result<u32, String> {
    if !url.starts_with("ws://") && !url.starts_with("wss://") {
        return Err("Only ws:// and wss:// URLs are allowed".into());
    }

    let connect = tokio_tungstenite::connect_async(&url);
    let (stream, _) = tokio::time::timeout(std::time::Duration::from_secs(12), connect)
        .await
        .map_err(|_| "Connection timed out — the receiver may be offline".to_string())?
        .map_err(|e| format!("Could not reach receiver: {e}"))?;

    let id = state.next_id.fetch_add(1, Ordering::Relaxed);
    let (mut write, mut read) = stream.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<Message>();
    state.senders.insert(id, tx);

    // Outbound: queued commands from the frontend to the receiver.
    let state_writer = state.inner().clone();
    tokio::spawn(async move {
        while let Some(msg) = rx.recv().await {
            if write.send(msg).await.is_err() {
                break;
            }
        }
        let _ = write.close().await;
        // A write failure retires the connection; leaving the sender registered
        // would make later sends look as though they had succeeded.
        state_writer.senders.remove(&id);
    });

    // Inbound: receiver frames forwarded to the frontend channel.
    let state_inner = state.inner().clone();
    tokio::spawn(async move {
        while let Some(result) = read.next().await {
            let send_result = match result {
                Ok(Message::Binary(data)) => on_frame.send(frame(FRAME_BINARY, &data)),
                Ok(Message::Text(text)) => on_frame.send(frame(FRAME_TEXT, text.as_bytes())),
                Ok(Message::Close(_)) => break,
                Ok(_) => Ok(()),
                Err(e) => {
                    let _ = on_frame.send(frame(FRAME_ERROR, e.to_string().as_bytes()));
                    break;
                }
            };
            if send_result.is_err() {
                break;
            }
        }
        let _ = on_frame.send(frame(FRAME_CLOSED, b""));
        state_inner.senders.remove(&id);
    });

    Ok(id)
}

#[tauri::command]
pub fn relay_send(
    state: tauri::State<'_, Arc<RelayState>>,
    id: u32,
    message: String,
) -> Result<(), String> {
    let sender = state
        .senders
        .get(&id)
        .ok_or_else(|| "Connection is no longer open".to_string())?;
    sender
        .send(Message::Text(message.into()))
        .map_err(|_| "Connection is no longer open".to_string())
}

#[tauri::command]
pub fn relay_close(state: tauri::State<'_, Arc<RelayState>>, id: u32) {
    if let Some((_, sender)) = state.senders.remove(&id) {
        let _ = sender.send(Message::Close(None));
    }
}
