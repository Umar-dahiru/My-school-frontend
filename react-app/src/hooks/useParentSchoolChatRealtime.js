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
 * Prefer the Durable Object relay for immediate delivery. Poll every 20 seconds
 * without a socket and every 30 seconds as a visible-tab safety net while connected.
 * Stop polling while hidden; merge by message ID to suppress repeated messages.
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
    let lastMessageId = null;
    let lastMessageAt = 0;
    const updateCursor = message => {
      const createdAt = new Date(message?.createdAt).getTime();
      if (!message?.id || !Number.isFinite(createdAt)) return;
      if (createdAt > lastMessageAt || (createdAt === lastMessageAt && String(message.id) > String(lastMessageId || ''))) {
        lastMessageAt = createdAt;
        lastMessageId = message.id;
      }
    };

    const stopPolling = () => {
      if (pollTimer) clearInterval(pollTimer);
      pollTimer = null;
    };
    const pollOnce = async () => {
      if (disposed || document.hidden) return;
      try {
        const result = await fetchMessages(lastMessageId);
        if (!disposed) {
          const rows = result.data || [];
          mergeMessages(setMessages, rows);
          if (rows.length) updateCursor(rows[rows.length - 1]);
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
          heartbeatTimer = setInterval(() => {
            if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }));
          }, 25000);
        };
        socket.onmessage = event => {
          let payload;
          try { payload = JSON.parse(String(event.data)); } catch { return; }
          if (payload?.type === 'message' && payload.conversationId === conversationId && payload.message) {
            mergeMessages(setMessages, [payload.message]);
            updateCursor(payload.message);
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
