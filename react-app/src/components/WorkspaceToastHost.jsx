import { useEffect } from 'react';

const SVG = {
  success: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="m7.5 12.2 3 3 6-6.4" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  error: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="m9 9 6 6m0-6-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  warning: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 4.7 2.9 17.5A1.8 1.8 0 0 0 4.5 20h15a1.8 1.8 0 0 0 1.6-2.5L13.7 4.7a2 2 0 0 0-3.4 0Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9v4.2m0 3h.01" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 10.5v5m0-8h.01" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
};

function getKind(source, message) {
  const hint = (source.className?.baseVal || source.className || '').toString().toLowerCase();
  if (source.getAttribute('role') === 'alert' || /error|failed|invalid|unable|could not/i.test(message)) return 'error';
  if (/warning|attention|caution|missing|expired/i.test(message) || /amber|yellow|warning/.test(hint)) return 'warning';
  if (/blue|info|notice/.test(hint)) return 'info';
  return 'success';
}

export default function WorkspaceToastHost() {
  useEffect(() => {
    const root = document.getElementById('root');
    if (!root || !document.body) return undefined;

    const visibleForMs = 4800;
    const exitForMs = 240;
    let region = null;
    let activeToast = null;

    function getRegion() {
      if (region?.isConnected) return region;
      region = document.createElement('div');
      region.className = 'workspace-toast-region';
      region.setAttribute('aria-label', 'Notifications');
      document.body.append(region);
      return region;
    }

    function dismiss(toast) {
      if (!toast) return;
      window.clearTimeout(toast._timer);
      window.clearTimeout(toast._exitTimer);
      toast.remove();
      if (activeToast === toast) activeToast = null;
      if (region && !region.childElementCount) {
        region.remove();
        region = null;
      }
    }

    function show(source) {
      if (!(source instanceof HTMLElement) ||
          source.classList.contains('workspace-progress-status') ||
          source.classList.contains('workspace-toast-floating') ||
          source.closest('.workspace-toast-region')) return;

      const message = (source.innerText || source.textContent || '').trim();
      if (!message || /^(loading|checking|preparing|generating|saving|downloading)\b/i.test(message)) return;
      if (source.dataset.workspaceToastSource === 'true' &&
          activeToast?._source === source &&
          activeToast?._message === message) return;

      const kind = getKind(source, message);
      const toast = source.cloneNode(true);
      source.dataset.workspaceToastSource = 'true';
      source.style.setProperty('display', 'none', 'important');
      if (activeToast) dismiss(activeToast);

      toast.removeAttribute('id');
      toast.classList.add('workspace-toast-floating', `workspace-toast-kind-${kind}`);
      toast.setAttribute('role', source.getAttribute('role') === 'alert' ? 'alert' : 'status');
      toast.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');
      toast._source = source;
      toast._message = message;

      // Discard copied inline offsets/positioning from the original in-page alert.
      // The fixed bottom-right region owns all placement.
      toast.removeAttribute('style');

      const icon = document.createElement('span');
      icon.className = 'workspace-toast-svg-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.innerHTML = SVG[kind] || SVG.info;
      toast.insertBefore(icon, toast.firstChild);

      const timer = document.createElement('span');
      timer.className = 'workspace-toast-countdown';
      timer.setAttribute('aria-hidden', 'true');
      toast.append(timer);

      getRegion().append(toast);
      activeToast = toast;

      toast._timer = window.setTimeout(() => {
        if (!toast.isConnected) return;
        toast.classList.add('workspace-toast-leaving');
        toast._exitTimer = window.setTimeout(() => dismiss(toast), exitForMs);
      }, visibleForMs);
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

    // Include React portals, but ignore the floating copies created below.
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    scan(root);
    scan(document.body);

    return () => {
      observer.disconnect();
      if (activeToast) dismiss(activeToast);
      region?.remove();
    };
  }, []);

  return null;
}
