/**
 * Shows an announcement message with simple formatting.
 * The SAME patterns are turned into layout in the email by the backend
 * (src/services/emailTemplate.js), so keep the two files in step.
 *
 *   # Heading            large heading
 *   ## Subheading        smaller heading
 *   - item  or * item    bullet list
 *   1. item              numbered list
 *   | A | B |            table (first row is the header; a |---|---| line is optional)
 *   ---                  divider line
 *   **bold**             bold text
 *   _italic_             italic text
 *   ++underline++        underlined text
 *
 * Anything else is a normal paragraph (line breaks are kept).
 */
import { esc } from './utils.js';
import { sanitizeHtml, htmlToText } from './richhtml.js';

export const RICH_HINT =
  'Formatting: <code>## Heading</code> &middot; <code>- item</code> for a list &middot; ' +
  '<code>1. item</code> numbered &middot; <code>**bold**</code> &middot; <code>---</code> divider &middot; ' +
  'table: <code>| Class | Date |</code> then one row per line.';


const isBullet = (line) => /^\s*[-*]\s+\S/.test(line);
const isNumbered = (line) => /^\s*\d+[.)]\s+\S/.test(line);
const isTableRow = (line) => /^\s*\|.*\|\s*$/.test(line);
const isDivider = (line) => /^\s*-{3,}\s*$/.test(line);
const isSeparatorRow = (cells) => cells.every((cell) => /^:?-{2,}:?$/.test(cell));

const splitRow = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());

// _italic_ only counts at word edges, so snake_case_words are left alone.
const ITALIC = /(^|[^\w])_([^_\s](?:[^_]*[^_\s])?)_(?!\w)/g;
const UNDERLINE = /\+\+([^\s+](?:[^+]*[^\s+])?)\+\+/g;

// Escape first, then allow the formatting marks. Nothing typed can become a tag.
const inline = (text) => esc(text)
  .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  .replace(UNDERLINE, '<u>$1</u>')
  .replace(ITALIC, '$1<em>$2</em>');


export function parseBlocks(body) {
  const lines = String(body || '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let paragraph = [];
  let index = 0;

  const flush = () => {
    if (paragraph.length > 0) {
      blocks.push({ type: 'paragraph', lines: paragraph });
      paragraph = [];
    }
  };

  while (index < lines.length) {
    const line = lines[index];

    if (line.trim() === '') {
      flush();
      index += 1;
    } else if (isDivider(line)) {
      flush();
      blocks.push({ type: 'divider' });
      index += 1;
    } else if (/^\s*#{1,2}\s+\S/.test(line)) {
      flush();
      blocks.push({
        type: 'heading',
        level: line.trim().startsWith('##') ? 2 : 1,
        text: line.replace(/^\s*#{1,2}\s+/, '').trim(),
      });
      index += 1;
    } else if (isTableRow(line) && index + 1 < lines.length && isTableRow(lines[index + 1])) {
      flush();
      const rows = [];

      while (index < lines.length && isTableRow(lines[index])) {
        rows.push(splitRow(lines[index]));
        index += 1;
      }

      const hasSeparator = rows.length > 1 && isSeparatorRow(rows[1]);

      blocks.push({ type: 'table', head: rows[0], rows: rows.slice(hasSeparator ? 2 : 1) });
    } else if (isBullet(line) || isNumbered(line)) {
      flush();
      const ordered = isNumbered(line);
      const items = [];

      while (index < lines.length && (ordered ? isNumbered(lines[index]) : isBullet(lines[index]))) {
        items.push(lines[index].replace(/^\s*([-*]|\d+[.)])\s+/, '').trim());
        index += 1;
      }

      blocks.push({ type: 'list', ordered, items });
    } else {
      paragraph.push(line);
      index += 1;
    }
  }

  flush();

  return blocks;
}


/** HTML for the page (classes are styled in css/style.css under ".rich"). */
export function renderRich(body) {
  return parseBlocks(body).map((block) => {
    if (block.type === 'heading') return `<h4>${inline(block.text)}</h4>`;
    if (block.type === 'divider') return '<hr>';

    if (block.type === 'list') {
      const tag = block.ordered ? 'ol' : 'ul';

      return `<${tag}>${block.items.map((item) => `<li>${inline(item)}</li>`).join('')}</${tag}>`;
    }

    if (block.type === 'table') {
      const head = block.head.map((text) => `<th>${inline(text)}</th>`).join('');
      const rows = block.rows
        .map((row) => `<tr>${block.head.map((_, column) => `<td>${inline(row[column] ?? '')}</td>`).join('')}</tr>`)
        .join('');

      return `<div class="rt"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table></div>`;
    }

    return `<p>${block.lines.map(inline).join('<br>')}</p>`;
  }).join('');
}


/**
 * Text for WhatsApp and "Copy message": headings and bold use WhatsApp's *bold*,
 * lists stay as lists, and table rows are written one per line.
 */
export function toWhatsAppText(title, body) {
  // WhatsApp: *bold* and _italic_ work, underline does not exist (marks are dropped).
  const bold = (text) => String(text).replace(/\*\*(.+?)\*\*/g, '*$1*').replace(UNDERLINE, '$1');

  const parts = parseBlocks(body).map((block) => {
    if (block.type === 'heading') return `*${bold(block.text).replace(/\*/g, '')}*`;
    if (block.type === 'divider') return '----------';

    if (block.type === 'list') {
      return block.items.map((item, number) => `${block.ordered ? `${number + 1}.` : '-'} ${bold(item)}`).join('\n');
    }

    if (block.type === 'table') {
      const [head, ...rows] = [block.head, ...block.rows].map((row) => row.map(bold).join(' | '));

      return [`*${head.replace(/\*/g, '')}*`, ...rows].join('\n');
    }

    return block.lines.map(bold).join('\n');
  });

  return [`*${title}*`, ...parts].join('\n\n');
}


/**
 * An announcement's message ready to show. Messages written in the visual editor
 * are HTML (cleaned again here); older ones are text with simple marks.
 */
export function renderBody(announcement) {
  return announcement.bodyFormat === 'html'
    ? sanitizeHtml(announcement.body)
    : renderRich(announcement.body);
}


/** The same message as text for WhatsApp and "Copy message". */
export function whatsAppText(announcement) {
  return announcement.bodyFormat === 'html'
    ? `*${announcement.title}*\n\n${htmlToText(announcement.body, { whatsapp: true })}`
    : toWhatsAppText(announcement.title, announcement.body);
}
