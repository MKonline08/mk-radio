import { invoke, Channel } from '@tauri-apps/api/core';

const FRAME_TEXT = 0;
const FRAME_BINARY = 1;
const FRAME_CLOSED = 2;
const FRAME_ERROR = 3;

export interface RelayHandlers {
  onText?: (text: string) => void;
  onBinary?: (data: Uint8Array) => void;
  onClose?: () => void;
  onError?: (message: string) => void;
}

/**
 * WebSocket-shaped wrapper over the Rust relay commands.
 *
 * Connections run in the Rust process rather than the webview, so plain `ws://`
 * receivers stay reachable from the app's secure-context origin.
 */
export class RelaySocket {
  private id: number | null = null;
  private handlers: RelayHandlers;
  private closed = false;
  private decoder = new TextDecoder();

  constructor(handlers: RelayHandlers) {
    this.handlers = handlers;
  }

  get isOpen(): boolean {
    return this.id !== null && !this.closed;
  }

  async connect(url: string): Promise<void> {
    const channel = new Channel<ArrayBuffer | number[]>();

    channel.onmessage = (payload) => {
      if (this.closed) return;

      const bytes = payload instanceof ArrayBuffer
        ? new Uint8Array(payload)
        : new Uint8Array(payload as number[]);
      if (bytes.length === 0) return;

      const kind = bytes[0];
      const body = bytes.subarray(1);

      switch (kind) {
        case FRAME_BINARY:
          this.handlers.onBinary?.(body);
          break;
        case FRAME_TEXT:
          this.handlers.onText?.(this.decoder.decode(body));
          break;
        case FRAME_CLOSED:
          if (!this.closed) {
            this.closed = true;
            this.id = null;
            this.handlers.onClose?.();
          }
          break;
        case FRAME_ERROR:
          this.handlers.onError?.(this.decoder.decode(body));
          break;
      }
    };

    this.id = await invoke<number>('relay_connect', { url, onFrame: channel });
    this.closed = false;
  }

  send(message: string): void {
    if (this.id === null || this.closed) return;
    void invoke('relay_send', { id: this.id, message }).catch(() => {
      /* connection dropped — the close frame reports it */
    });
  }

  close(): void {
    if (this.id === null) {
      this.closed = true;
      return;
    }
    const id = this.id;
    this.closed = true;
    this.id = null;
    void invoke('relay_close', { id }).catch(() => {});
  }
}
