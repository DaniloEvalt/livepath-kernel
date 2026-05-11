import { useEffect, useRef, useState, useCallback } from "react";

interface UseWebSocketOptions {
  onMessage?: (data: string) => void;
  reconnectInterval?: number;
}

export function useWebSocket(url: string | null, options?: UseWebSocketOptions) {
  const [connected, setConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const connect = useCallback(() => {
    if (!url) return;

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = url.startsWith("ws") ? url : `${protocol}//${window.location.host}${url}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);

    ws.onmessage = (event) => {
      setLastMessage(event.data);
      options?.onMessage?.(event.data);
    };

    ws.onclose = () => {
      setConnected(false);
      if (options?.reconnectInterval) {
        reconnectTimer.current = setTimeout(connect, options.reconnectInterval);
      }
    };

    ws.onerror = () => ws.close();
  }, [url, options?.onMessage, options?.reconnectInterval]);

  useEffect(() => {
    connect();
    return () => {
      clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const send = useCallback((data: string) => {
    wsRef.current?.send(data);
  }, []);

  return { connected, lastMessage, send };
}
