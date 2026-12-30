import { useEffect } from 'react';
import { API_URL } from '../../../js/config.js';

function mergeMessages(setMessages, incoming) {
  if (!Array.isArray(incoming) || !incoming.length) return;
  setMessages(current => {
    const byId = new Map((current || []).map(item => [String(item.id), item]));
    for (const item of incoming) if (item?.id) byId.set(String(item.id), item);
    return [...byId.values()].sort((a, b) => {
      const time = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return time || String(a.id).localeCompare(String(b.id));
    });
  });
}

/**
 * Prefer the Durable Object relay. Poll every 20 seconds only while visible
 * and only when the socket is unavailable. Re-fetch after reconnect to catch
 * messages sent during a network gap; merge by message ID to suppress repeats.
 */
export function useParentSchoolChatRealtime({ schoolId, conversationId, getToken, fetchMessages, markRead, setMessages }) {
  useEffect(() => {
    if (!schoolId || !conversationId) return undefined;
    let disposed = false;
    let socket = null;
    let pollTimer = null;
    let reconnectTimer = null;
    let heartbeatTimer = null;
    let socketReady = false;
    let connecting = false;

    const stopPolling = () => {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
    };
    const pollOnce = async () => {
      if (disposed || document.hidden) return;
      try {
        const result = await fetchMessages();
        if (!disposed) {
          mergeMessages(setMessages, result.data || []);
          await markRead?.();
        }
      } catch {}
    };
    const startPolling = () => {
      if (disposed || document.hidden) return;
      if (pollTimer) clearInterval(pollTimer);
      pollOnce();
      pollTimer = setInterval(pollOnce, socketReady ? 30000 : 20000);
    };
    const stopHeartbeat = () => {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    };
    const connect = async () => {
      if (disposed || connecting || socketReady || document.hidden) return;
      connecting = true;
      try {
        const result = await getToken();
        if (disposed) return;
        const url = API_URL.replace(/^http/, 'ws') + '/parent-school-chat/realtime?token=' + encodeURIComponent(result.token);
        socket = new WebSocket(url);
        socket.onopen = () => {
          if (disposed) return socket.close();
          connecting = false;
          socketReady = true;
          startPolling();
          pollOnce();
          markRead?.().catch(() => {});
          heartbeatTimer = setInterval(() => {
            if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }));
          }, 25000);
        };
        socket.onmessage = event => {
          let payload;
          try { payload = JSON.parse(String(event.data)); } catch { return; }
          if (payload?.type === 'message' && payload.conversationId === conversationId && payload.message) {
            mergeMessages(setMessages, [payload.message]);
            markRead?.().catch(() => {});
          }
        };
        socket.onclose = () => {
          connecting = false;
          socketReady = false;
          stopHeartbeat();
          if (disposed) return;
          startPolling();
          if (!document.hidden && !reconnectTimer) reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connect();
          }, 5000);
        };
        socket.onerror = () => socket?.close();
      } catch {
        connecting = false;
        startPolling();
        if (!disposed && !document.hidden && !reconnectTimer) reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          connect();
        }, 10000);
      }
    };
    const onVisibility = () => {
      if (document.hidden) {
        stopPolling();
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = null;
      } else if (!socketReady) {
        startPolling();
        connect();
      } else {
        startPolling();
        pollOnce();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    pollOnce();
    connect();

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibility);
      stopPolling();
      stopHeartbeat();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socket) {
        socket.onclose = null;
        socket.onerror = null;
        socket.onmessage = null;
        socket.close();
      }
    };
  }, [schoolId, conversationId, getToken, fetchMessages, markRead, setMessages]);
}
