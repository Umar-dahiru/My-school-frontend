/**
 * Formatting toolbar and file attachments for the announcement message box.
 * Buttons write the simple formatting marks for the user, so nobody has to
 * type symbols. See js/richtext.js for how the marks are displayed.
 *
 * The functions that change text are pure (no page needed) so they are easy to test.
 */
import { esc, toast } from './utils.js';

export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp'];

export const fmtSize = (bytes) => (bytes >= 1048576
  ? `${(bytes / 1048576).toFixed(1)} MB`
  : `${Math.max(1, Math.round(bytes / 1024))} KB`);


// ---------------------------------------------------------------
// Text changes. Each returns { text, start, end } (the new text and selection).
// ---------------------------------------------------------------

/** Put marks around the selection (or around a placeholder). Tapping again removes them. */
export function wrapSelection(value, start, end, before, after, placeholder) {
  const alreadyWrapped =
    start >= before.length &&
    value.slice(start - before.length, start) === before &&
    value.slice(end, end + after.length) === after;

  if (alreadyWrapped) {
    return {
      text: value.slice(0, start - before.length) + value.slice(start, end) + value.slice(end + after.length),
      start: start - before.length,
      end: end - before.length,
    };
  }

  const selected = value.slice(start, end) || placeholder;

  return {
    text: value.slice(0, start) + before + selected + after + value.slice(end),
    start: start + before.length,
    end: start + before.length + selected.length,
  };
}


const LINE_KIND = {
  heading: /^\s*#{1,2}\s+/,
  bullet: /^\s*[-*]\s+/,
  number: /^\s*\d+[.)]\s+/,
};
const ANY_MARK = /^\s*(#{1,2}\s+|[-*]\s+|\d+[.)]\s+)/;

/** Turn the selected lines into a heading, bullet list or numbered list. Tapping again removes it. */
export function prefixLines(value, start, end, kind) {
  const lineStart = value.lastIndexOf('\n', start - 1) + 1;
  let lineEnd = value.indexOf('\n', end);

  if (lineEnd === -1) lineEnd = value.length;

  const lines = value.slice(lineStart, lineEnd).split('\n');
  const filled = lines.filter((line) => line.trim() !== '');
  const remove = filled.length > 0 && filled.every((line) => LINE_KIND[kind].test(line));
  let number = 0;

  const changed = lines.map((line) => {
    const bare = line.replace(ANY_MARK, '');

    if (remove) return bare;
    if (line.trim() === '' && lines.length > 1) return line;

    number += 1;

    return (kind === 'heading' ? '## ' : kind === 'bullet' ? '- ' : `${number}. `) + bare;
  });

  const block = changed.join('\n');
  const single = lines.length === 1;

  return {
    text: value.slice(0, lineStart) + block + value.slice(lineEnd),
    start: single ? lineStart + block.length : lineStart,
    end: lineStart + block.length,
  };
}


/** Insert a block (table, divider) on its own lines at the cursor. */
export function insertBlock(value, start, end, block) {
  const before = value.slice(0, start);
  const after = value.slice(end);
  const lead = before === '' || before.endsWith('\n') ? '' : '\n';
  const trail = after.startsWith('\n') || after === '' ? '' : '\n';
  const text = before + lead + block + trail + after;
  const caret = (before + lead + block).length;

  return { text, start: caret, end: caret };
}


/** Rows of cells (first row = heading) to the table text the message uses. */
export function tableMarkdown(rows) {
  const clean = (cell) => String(cell ?? '').replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const cleaned = rows.map((row) => row.map(clean));
  const line = (row) => `| ${row.map((cell) => cell || ' ').join(' | ')} |`;

  return [
    line(cleaned[0]),
    `|${cleaned[0].map(() => '---').join('|')}|`,
    ...cleaned.slice(1).map(line),
  ].join('\n');
}


// ---------------------------------------------------------------
// The toolbar on the page
// ---------------------------------------------------------------
const svg = (inner) =>
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const TOOLS = [
  ['bold', 'Bold', '<span style="font-weight:800">B</span>'],
  ['italic', 'Italic', '<span style="font-style:italic;font-family:Georgia,serif">I</span>'],
  ['underline', 'Underline', '<span style="text-decoration:underline">U</span>'],
  ['heading', 'Heading', '<span style="font-weight:700">H</span>'],
  ['bullet', 'Bullet list', svg('<line x1="9" y1="6" x2="21" y2="6"/><line x1="9" y1="12" x2="21" y2="12"/><line x1="9" y1="18" x2="21" y2="18"/><line x1="4" y1="6" x2="4.01" y2="6"/><line x1="4" y1="12" x2="4.01" y2="12"/><line x1="4" y1="18" x2="4.01" y2="18"/>')],
  ['number', 'Numbered list', '<span style="font-weight:700;font-size:13px">1.</span>'],
  ['table', 'Table', svg('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>')],
  ['divider', 'Divider line', svg('<line x1="4" y1="12" x2="20" y2="12"/>')],
  ['attach', 'Attach image or PDF', svg('<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>')],
];

export function editorHtml() {
  const buttons = TOOLS.map(([tool, label, icon]) => `
    ${tool === 'attach' ? '<span class="tb-sep"></span>' : ''}
    <button type="button" class="tb" data-tool="${tool}" title="${esc(label)}" aria-label="${esc(label)}">${icon}</button>`).join('');

  return `
    <div class="editor-bar" role="toolbar" aria-label="Formatting">${buttons}</div>

    <div class="tb-pop" data-role="tablePop" hidden>
      <div class="tb-pop-row">
        <label>Columns <input type="number" data-role="cols" min="1" max="6" value="3"></label>
        <label>Rows <input type="number" data-role="rows" min="2" max="15" value="3"></label>
      </div>
      <p class="mu small" style="margin:0 0 6px">The first row is the heading row.</p>
      <div class="tgrid-wrap"><div class="tgrid" data-role="grid"></div></div>
      <div class="tb-pop-row" style="justify-content:flex-end;margin-top:8px">
        <button type="button" class="btn ghost sm" data-role="tableCancel">Cancel</button>
        <button type="button" class="btn sm" data-role="tableInsert">Insert table</button>
      </div>
    </div>

    <input type="file" data-role="file" accept="application/pdf,image/png,image/jpeg,image/gif,image/webp" multiple hidden>`;
}

export const attachmentsHtml = () => `
  <div class="attach-list" data-role="files"></div>
  <p class="mu small" style="margin:4px 0 0">Attach up to ${MAX_FILES} images or PDFs (${fmtSize(MAX_FILE_BYTES)} each). They are sent with the email and can be downloaded in the app. WhatsApp links send the text only.</p>`;


/**
 * Wire the toolbar inside `root` to the message box.
 * `files` is an array this function adds to and removes from.
 */
export function setupEditor(root, textarea, files) {
  const part = (name) => root.querySelector(`[data-role=${name}]`);
  const bar = root.querySelector('.editor-bar');

  const apply = (result) => {
    textarea.value = result.text;
    textarea.focus();
    textarea.setSelectionRange(result.start, result.end);
    textarea.dispatchEvent(new Event('input', { bubbles: true })); // refreshes the preview
  };

  const selection = () => [textarea.selectionStart, textarea.selectionEnd];


  // ----- Table builder: a grid of boxes, so no symbols are typed -----
  const pop = part('tablePop');
  const colsInput = part('cols');
  const rowsInput = part('rows');
  const grid = part('grid');
  const clamp = (value, low, high) => Math.min(high, Math.max(low, Math.round(Number(value)) || low));

  const readGrid = () => [...grid.querySelectorAll('input')].map((input) => input.value);

  const drawGrid = () => {
    const columns = clamp(colsInput.value, 1, 6);
    const rows = clamp(rowsInput.value, 2, 15);
    const oldValues = readGrid();
    const oldColumns = Number(grid.dataset.cols) || columns;

    grid.dataset.cols = columns;
    grid.style.gridTemplateColumns = `repeat(${columns}, minmax(96px, 1fr))`;

    let html = '';

    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const old = oldValues[row * oldColumns + column] ?? '';

        html += `<input type="text" value="${esc(old)}" placeholder="${row === 0 ? `Heading ${column + 1}` : ''}" class="${row === 0 ? 'th' : ''}" aria-label="Row ${row + 1}, column ${column + 1}">`;
      }
    }

    grid.innerHTML = html;
  };

  const insertTable = () => {
    const columns = Number(grid.dataset.cols) || 1;
    const values = readGrid();
    const rows = [];

    for (let index = 0; index < values.length; index += columns) {
      rows.push(values.slice(index, index + columns));
    }

    if (!rows[0] || rows[0].every((cell) => cell.trim() === '')) {
      toast('Type at least one heading in the first row.', true);
      return;
    }

    const [start, end] = selection();

    apply(insertBlock(textarea.value, start, end, tableMarkdown(rows)));
    pop.hidden = true;
  };

  colsInput.onchange = drawGrid;
  rowsInput.onchange = drawGrid;
  part('tableCancel').onclick = () => { pop.hidden = true; };
  part('tableInsert').onclick = insertTable;

  // Enter inside the table boxes must not post the whole announcement.
  pop.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') event.preventDefault();
  });


  // ----- Attached files -----
  const fileInput = part('file');
  const fileList = part('files');

  const drawFiles = () => {
    fileList.innerHTML = files.map((file, index) => `
      <span class="chip">${esc(file.name)} <span class="mu small">${fmtSize(file.size)}</span>
        <button type="button" data-remove="${index}" aria-label="Remove ${esc(file.name)}" title="Remove">&times;</button>
      </span>`).join('');
  };

  fileInput.onchange = () => {
    for (const file of fileInput.files) {
      if (!FILE_TYPES.includes(file.type)) {
        toast(`${file.name}: only PDF, PNG, JPG, GIF or WEBP files can be attached.`, true);
      } else if (file.size > MAX_FILE_BYTES) {
        toast(`${file.name} is larger than ${fmtSize(MAX_FILE_BYTES)}.`, true);
      } else if (files.length >= MAX_FILES) {
        toast(`You can attach up to ${MAX_FILES} files.`, true);
        break;
      } else if (!files.some((f) => f.name === file.name && f.size === file.size)) {
        files.push(file);
      }
    }

    fileInput.value = '';
    drawFiles();
  };

  fileList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove]');

    if (!button) return;

    files.splice(Number(button.dataset.remove), 1);
    drawFiles();
  });


  // ----- Toolbar buttons -----
  // Keep the cursor and selection in the message box when a button is pressed.
  bar.addEventListener('mousedown', (event) => event.preventDefault());

  bar.addEventListener('click', (event) => {
    const button = event.target.closest('[data-tool]');

    if (!button) return;

    const [start, end] = selection();
    const value = textarea.value;
    const tool = button.dataset.tool;

    if (tool === 'bold') apply(wrapSelection(value, start, end, '**', '**', 'bold text'));
    else if (tool === 'italic') apply(wrapSelection(value, start, end, '_', '_', 'italic text'));
    else if (tool === 'underline') apply(wrapSelection(value, start, end, '++', '++', 'underlined text'));
    else if (tool === 'heading') apply(prefixLines(value, start, end, 'heading'));
    else if (tool === 'bullet') apply(prefixLines(value, start, end, 'bullet'));
    else if (tool === 'number') apply(prefixLines(value, start, end, 'number'));
    else if (tool === 'divider') apply(insertBlock(value, start, end, '---'));
    else if (tool === 'attach') fileInput.click();
    else if (tool === 'table') {
      pop.hidden = !pop.hidden;

      if (!pop.hidden) {
        drawGrid();
        grid.querySelector('input')?.focus();
      }
    }
  });

  drawFiles();
}
