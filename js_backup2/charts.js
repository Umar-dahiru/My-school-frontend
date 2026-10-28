// Dependency-free SVG charts. They take plain data from the API and
// use CSS variables, so they follow the light and dark themes.
import { esc } from './utils.js';

export const PALETTE = ['#0f6b5c', '#c8962e', '#3b82c4', '#b3261e', '#7a5ac8', '#5a9e3d'];
export const GRADE_COLORS = { A: '#17703a', B: '#5a9e3d', C: '#c8962e', D: '#e08a2c', E: '#c4642c', F: '#b3261e' };

const noData = '<div class="empty">No data yet.</div>';


/**
 * Doughnut chart.  items = [{ label, value, color? }]
 */
export function donut(items) {
  const clean = items.filter((item) => item.value > 0);
  const total = clean.reduce((sum, item) => sum + item.value, 0);

  if (total === 0) {
    return noData;
  }

  let offset = 25; // start at the top
  let arcs = '';

  clean.forEach((item, index) => {
    const percent = (item.value / total) * 100;
    const color = item.color || PALETTE[index % PALETTE.length];

    arcs += `<circle r="15.9155" cx="21" cy="21" fill="none" stroke="${color}" stroke-width="6"
              stroke-dasharray="${percent} ${100 - percent}" stroke-dashoffset="${offset}">
              <title>${esc(item.label)}: ${item.value}</title></circle>`;

    offset -= percent;
  });

  const legend = clean
    .map((item, index) => {
      const color = item.color || PALETTE[index % PALETTE.length];

      return `<li><i style="background:${color}"></i>${esc(item.label)} <b>${item.value}</b></li>`;
    })
    .join('');

  return `
    <div class="donut">
      <svg viewBox="0 0 42 42" role="img" aria-label="Doughnut chart">
        <circle r="15.9155" cx="21" cy="21" fill="none" stroke="var(--bd)" stroke-width="6"/>
        ${arcs}
        <text x="21" y="23.4" text-anchor="middle" class="donut-total">${total}</text>
      </svg>
      <ul class="legend">${legend}</ul>
    </div>`;
}


/**
 * Vertical bar chart.  items = [{ label, value, color? }]
 * Many bars scroll sideways instead of squeezing together.
 */
export function bars(items, { height = 170 } = {}) {
  if (items.length === 0 || items.every((item) => item.value === 0)) {
    return noData;
  }

  const max = Math.max(1, ...items.map((item) => item.value));
  const barWidth = 26;
  const gap = 12;
  const padding = 24;
  const rotate = items.length > 8;
  const width = padding * 2 + items.length * (barWidth + gap);
  const totalHeight = height + 20 + (rotate ? 56 : 26);

  const columns = items
    .map((item, index) => {
      const x = padding + index * (barWidth + gap);
      const barHeight = (item.value / max) * height;
      const y = height - barHeight + 16;
      const color = item.color || PALETTE[0];
      const centre = x + barWidth / 2;
      const labelY = height + 34;

      const labelAttrs = rotate
        ? `text-anchor="end" transform="rotate(-50 ${centre} ${labelY - 10})"`
        : 'text-anchor="middle"';

      return `
        <rect x="${x}" y="${y}" width="${barWidth}" height="${barHeight}" rx="4" fill="${color}">
          <title>${esc(item.label)}: ${item.value}</title>
        </rect>
        <text x="${centre}" y="${y - 5}" class="bar-val">${item.value}</text>
        <text x="${centre}" y="${labelY - 10}" class="bar-lbl" ${labelAttrs}>${esc(item.label)}</text>`;
    })
    .join('');

  const sizing = items.length > 8 ? `min-width:${width}px` : 'width:100%;max-width:480px';

  return `
    <div class="chart-scroll">
      <svg viewBox="0 0 ${width} ${totalHeight}" style="${sizing}" role="img" aria-label="Bar chart">
        <line x1="${padding - 8}" y1="${height + 16}" x2="${width - padding + 8}" y2="${height + 16}" stroke="var(--bd)"/>
        ${columns}
      </svg>
    </div>`;
}
