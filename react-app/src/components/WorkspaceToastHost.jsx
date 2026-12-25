import { useEffect } from 'react';

const SVG = {
  success: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m8 12 2.6 2.6L16.5 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  error: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 7.5v5.3m0 3.7h.01" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  warning: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 4.6 2.9 17.4A1.8 1.8 0 0 0 4.5 20h15a1.8 1.8 0 0 0 1.6-2.6L13.7 4.6a2 2 0 0 0-3.4 0Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9v4.5m0 3h.01" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 10.8v5m0-8h.01" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
};

function getKind(source, message) {
  const hint = (source.className?.baseVal || source.className || '').toString().toLowerCase();
  if (source.getAttribute('role') === 'alert') return 'error';
  if (/warning|attention|caution|failed|missing|expired/i.test(message) || /amber|yellow|warning/.test(hint)) return 'warning';
  if (/blue|info/.test(hint)) return 'info';
  return 'success';
}

export default function WorkspaceToastHost() {
  useEffect(() => {
    const root = document.getElementById('root');
    if (!root) return undefined;
    const timers = new WeakMap();
    let container = null;
    let currentToast = null;

    function ensureContainer() {
      if (container?.isConnected) return container;
      container = document.createElement('div');
      container.className = 'workspace-toast-region';
      container.setAttribute('aria-label', 'Notifications');
      document.body.append(container);
      return container;
    }

    function show(source) {
      if (!(source instanceof HTMLElement) || source.classList.contains('workspace-progress-status')) return;
      const message = (source.innerText || source.textContent || '').trim();
      if (!message || /^(loading|checking|preparing|generating|saving|downloading)\b/i.test(message)) return;
      if (source.dataset.workspaceToastSource === 'true' && currentToast?.dataset.source === String(source)) return;
      source.dataset.workspaceToastSource = 'true';
      source.style.display = 'none';

      if (currentToast) {
        const oldSource = currentToast._source;
        if (oldSource && oldSource !== source) oldSource.style.display = '';
        currentToast.remove();
        if (currentToast._timer) window.clearTimeout(currentToast._timer);
      }

      const kind = getKind(source, message);
      const toast = document.createElement('div');
      toast.className = 'workspace-toast workspace-toast-' + kind;
      toast.setAttribute('role', source.getAttribute('role') === 'alert' ? 'alert' : 'status');
      toast.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');
      toast._source = source;
      const icon = document.createElement('span');
      icon.className = 'workspace-toast-icon';
      icon.innerHTML = SVG[kind] || SVG.info;
      const text = document.createElement('span');
      text.className = 'workspace-toast-copy';
      text.textContent = message;
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'workspace-toast-close';
      close.setAttribute('aria-label', 'Dismiss notification');
      close.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
      close.addEventListener('click', () => dismiss(toast));
      const timer = document.createElement('span');
      timer.className = 'workspace-toast-timer';
      toast.append(icon, text, close, timer);
      ensureContainer().append(toast);
      currentToast = toast;
      toast._timer = window.setTimeout(() => dismiss(toast), 5000);
    }

    function dismiss(toast) {
      if (!toast?.isConnected) return;
      if (toast._timer) window.clearTimeout(toast._timer);
      if (toast._source?.isConnected) toast._source.style.display = '';
      toast.remove();
      if (currentToast === toast) currentToast = null;
      if (container && !container.childElementCount) {
        container.remove();
        container = null;
      }
    }

    function scan(node) {
      if (!(node instanceof HTMLElement)) return;
      if (node.matches('[role="alert"], [role="status"]')) show(node);
      node.querySelectorAll?.('[role="alert"], [role="status"]').forEach(show);
    }

    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData') scan(record.target.parentElement);
        else record.addedNodes.forEach(scan);
      }
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    scan(root);
    return () => {
      observer.disconnect();
      if (currentToast) dismiss(currentToast);
      container?.remove();
    };
  }, []);

  return null;
}
