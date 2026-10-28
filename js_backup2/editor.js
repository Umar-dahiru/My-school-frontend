/**
 * Visual message editor for announcements.
 *
 * People write in a normal-looking box and use the toolbar buttons (Bold,
 * colours, alignment, lists, tables, links ...). They never see or type any
 * formatting symbols. The box produces HTML, which is cleaned by
 * js/richhtml.js before it is sent (and again by the server).
 *
 * Also handles the images and PDFs that can be attached to the announcement.
 */
import { esc, toast } from './utils.js';
import { sanitizeHtml, visibleText } from './richhtml.js';

export const MAX_FILES = 3;
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const FILE_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/gif', 'image/webp'];

export const fmtSize = (bytes) => (bytes >= 1048576
  ? `${(bytes / 1048576).toFixed(1)} MB`
  : `${Math.max(1, Math.round(bytes / 1024))} KB`);

const TEXT_COLOURS = ['#0f6b5c', '#b3261e', '#c8620a', '#a16207', '#1a56db', '#7e3af2', '#0e7490', '#62726c'];
const HIGHLIGHTS = ['#fff3a3', '#c9f2dc', '#ffd6e0', '#d6e4ff', '#e9ddff'];

const svg = (inner) =>
  `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const lines = (...rows) => svg(rows.map(([x1, x2, y]) => `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}"/>`).join(''));

// [tool, label, icon]. A null entry is a divider between groups.
const TOOLS = [
  ['undo', 'Undo', svg('<polyline points="1 4 1 10 7 10"/><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>')],
  ['redo', 'Redo', svg('<polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>')],
  null,
  ['bold', 'Bold', '<span style="font-weight:800">B</span>'],
  ['italic', 'Italic', '<span style="font-style:italic;font-family:Georgia,serif">I</span>'],
  ['underline', 'Underline', '<span style="text-decoration:underline">U</span>'],
  ['strike', 'Strikethrough', '<span style="text-decoration:line-through">S</span>'],
  ['colour', 'Text colour and highlight', '<span style="font-weight:800;border-bottom:3px solid #b3261e;line-height:1.1">A</span>'],
  null,
  ['heading', 'Heading', '<span style="font-weight:700">H</span>'],
  ['left', 'Align left', lines([4, 20, 6], [4, 14, 10], [4, 20, 14], [4, 14, 18])],
  ['center', 'Align centre', lines([4, 20, 6], [7, 17, 10], [4, 20, 14], [7, 17, 18])],
  ['right', 'Align right', lines([4, 20, 6], [10, 20, 10], [4, 20, 14], [10, 20, 18])],
  null,
  ['bullet', 'Bullet list', svg('<line x1="9" y1="6" x2="21" y2="6"/><line x1="9" y1="12" x2="21" y2="12"/><line x1="9" y1="18" x2="21" y2="18"/><line x1="4" y1="6" x2="4.01" y2="6"/><line x1="4" y1="12" x2="4.01" y2="12"/><line x1="4" y1="18" x2="4.01" y2="18"/>')],
  ['number', 'Numbered list', '<span style="font-weight:700;font-size:13px">1.</span>'],
  ['table', 'Table', svg('<rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>')],
  ['divider', 'Divider line', svg('<line x1="4" y1="12" x2="20" y2="12"/>')],
  ['link', 'Link', svg('<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>')],
  ['clear', 'Clear formatting', '<span style="font-size:13px;font-weight:700">T<sub style="font-size:9px">x</sub></span>'],
  null,
  ['attach', 'Attach image or PDF', svg('<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/>')],
];

// Buttons whose "on" state follows the text under the cursor.
const STATE_COMMANDS = {
  bold: 'bold',
  italic: 'italic',
  underline: 'underline',
  strike: 'strikeThrough',
  left: 'justifyLeft',
  center: 'justifyCenter',
  right: 'justifyRight',
  bullet: 'insertUnorderedList',
  number: 'insertOrderedList',
};

const swatch = (kind, colour) =>
  `<button type="button" class="swatch" data-${kind}="${colour}" style="background:${colour}" title="${colour}" aria-label="${kind} ${colour}"></button>`;


export function editorHtml() {
  const buttons = TOOLS.map((tool) => {
    if (!tool) return '<span class="tb-sep"></span>';

    const [name, label, icon] = tool;

    return `<button type="button" class="tb" data-tool="${name}" title="${esc(label)}" aria-label="${esc(label)}">${icon}</button>`;
  }).join('');

  return `
    <div class="editor-bar" role="toolbar" aria-label="Formatting">
      ${buttons}
      <span class="tb-group" data-role="tableTools" hidden>
        <span class="tb-sep"></span>
        <button type="button" class="tb tb-text" data-tool="addRow" title="Add a row below">+ Row</button>
        <button type="button" class="tb tb-text" data-tool="addCol" title="Add a column to the right">+ Column</button>
        <button type="button" class="tb tb-text" data-tool="delTable" title="Delete this table">Delete table</button>
      </span>
    </div>

    <div class="tb-pop" data-role="colourPop" hidden>
      <p class="mu small" style="margin:0 0 6px">Text colour</p>
      <div class="swatches">${TEXT_COLOURS.map((c) => swatch('colour', c)).join('')}</div>
      <p class="mu small" style="margin:10px 0 6px">Highlight</p>
      <div class="swatches">${HIGHLIGHTS.map((c) => swatch('highlight', c)).join('')}</div>
      <p class="mu small" style="margin:10px 0 0">To go back to normal text, select it and use Clear formatting.</p>
    </div>

    <div class="tb-pop" data-role="linkPop" hidden>
      <div class="tb-pop-row">
        <input type="url" data-role="linkUrl" placeholder="https://example.com or an email address" style="flex:1;min-width:200px">
        <button type="button" class="btn sm" data-role="linkApply">Apply</button>
        <button type="button" class="btn ghost sm" data-role="linkRemove">Remove link</button>
        <button type="button" class="btn ghost sm" data-role="linkCancel">Cancel</button>
      </div>
    </div>

    <div class="tb-pop" data-role="tablePop" hidden>
      <div class="tb-pop-row">
        <label>Columns <input type="number" data-role="cols" min="1" max="6" value="3"></label>
        <label>Rows <input type="number" data-role="rows" min="2" max="15" value="3"></label>
        <button type="button" class="btn sm" data-role="tableInsert">Insert table</button>
        <button type="button" class="btn ghost sm" data-role="tableCancel">Cancel</button>
      </div>
      <p class="mu small" style="margin:0">The first row is the heading row. Tap inside the table to type. Use + Row and + Column to grow it.</p>
    </div>

    <div class="rte" data-role="area" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Message"
         data-placeholder="Type your message here. Use the buttons above to format it."></div>

    <input type="file" data-role="file" accept="application/pdf,image/png,image/jpeg,image/gif,image/webp" multiple hidden>`;
}


export const attachmentsHtml = () => `
  <div class="attach-list" data-role="files"></div>
  <p class="mu small" style="margin:4px 0 0">Attach up to ${MAX_FILES} images or PDFs (${fmtSize(MAX_FILE_BYTES)} each). They are sent with the email and can be downloaded in the app. WhatsApp links send the text only.</p>`;


/** A link the editor accepts, or null. */
export function cleanUrl(text) {
  const value = String(text || '').trim();

  if (/^(https?:\/\/|mailto:|tel:)\S+$/i.test(value)) return value;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return `mailto:${value}`;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(value)) return `https://${value}`;

  return null;
}


/** The HTML of a new table. The first row is the heading row. */
export function tableHtml(columns, rows) {
  const head = Array.from({ length: columns }, (_, i) => `<th>Heading ${i + 1}</th>`).join('');
  const cells = Array.from({ length: columns }, () => '<td><br></td>').join('');
  const body = Array.from({ length: rows - 1 }, () => `<tr>${cells}</tr>`).join('');

  return `<table data-new="1"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table><p><br></p>`;
}


/**
 * Wire the editor inside `root`.
 * `files` is an array this function adds to and removes from.
 * Returns { getHtml(), isEmpty() }.
 */
export function setupEditor(root, files) {
  const part = (name) => root.querySelector(`[data-role=${name}]`);
  const area = part('area');
  const bar = root.querySelector('.editor-bar');
  const clamp = (value, low, high) => Math.min(high, Math.max(low, Math.round(Number(value)) || low));
  const pops = ['colourPop', 'linkPop', 'tablePop'].map(part);

  // ----- Remember where the cursor is, because tapping a button can move focus away -----
  let saved = null;

  const insideArea = (node) => Boolean(node) && area.contains(node);

  const cellOf = () => {
    const selection = window.getSelection();
    const node = selection && selection.anchorNode;
    const element = node && (node.nodeType === 1 ? node : node.parentElement);

    return insideArea(element) ? element.closest('td,th') : null;
  };

  const refresh = () => {
    const selection = window.getSelection();

    if (selection && selection.rangeCount && insideArea(selection.anchorNode)) {
      saved = selection.getRangeAt(0).cloneRange();
    }

    for (const [tool, command] of Object.entries(STATE_COMMANDS)) {
      let on = false;

      try { on = document.queryCommandState(command); } catch { /* not supported */ }

      bar.querySelector(`[data-tool=${tool}]`)?.classList.toggle('on', on && insideArea(selection?.anchorNode));
    }

    let block = '';

    try { block = String(document.queryCommandValue('formatBlock')).toLowerCase(); } catch { /* ignore */ }

    bar.querySelector('[data-tool=heading]')?.classList.toggle('on', block === 'h3' && insideArea(selection?.anchorNode));
    part('tableTools').hidden = !cellOf();
    area.classList.toggle('is-empty', area.textContent.trim() === '' && !area.querySelector('table,hr,li'));
  };

  const onSelectionChange = () => {
    if (!area.isConnected) {
      document.removeEventListener('selectionchange', onSelectionChange);
      return;
    }

    refresh();
  };

  document.addEventListener('selectionchange', onSelectionChange);
  area.addEventListener('input', refresh);
  area.addEventListener('keyup', refresh);

  const restore = () => {
    area.focus({ preventScroll: true });

    if (saved) {
      const selection = window.getSelection();

      selection.removeAllRanges();
      selection.addRange(saved);
    }
  };

  const run = (command, value = null) => {
    restore();

    try { document.execCommand('styleWithCSS', false, true); } catch { /* ignore */ }

    document.execCommand(command, false, value);
    refresh();
  };

  const closePops = (except) => pops.forEach((pop) => { if (pop !== except) pop.hidden = true; });

  const togglePop = (pop) => {
    closePops(pop);
    pop.hidden = !pop.hidden;

    return !pop.hidden;
  };


  // ----- Plain text only when pasting or dropping, so no strange styles come in -----
  area.addEventListener('paste', (event) => {
    event.preventDefault();

    const text = (event.clipboardData || window.clipboardData).getData('text/plain');

    if (text) document.execCommand('insertText', false, text);
  });

  area.addEventListener('drop', (event) => event.preventDefault());


  // ----- Tables: Tab moves between cells -----
  const newCell = (tag, text = '') => {
    const cell = document.createElement(tag);

    if (text) cell.textContent = text; else cell.innerHTML = '<br>';

    return cell;
  };

  const focusCell = (cell) => {
    const range = document.createRange();

    range.selectNodeContents(cell);

    // A heading that still says "Heading 1" is selected, so typing replaces it.
    if (!(cell.tagName === 'TH' && /^Heading( \d+)?$/.test(cell.textContent.trim()))) range.collapse(true);

    const selection = window.getSelection();

    selection.removeAllRanges();
    selection.addRange(range);
    refresh();
  };

  const addRow = (cell) => {
    const row = cell.parentElement;
    const table = row.closest('table');

    if (table.rows.length >= 21) return toast('A table can have up to 20 rows.', true);

    const next = document.createElement('tr');

    for (let index = 0; index < row.cells.length; index += 1) next.append(newCell('td'));

    if (row.parentElement.tagName === 'THEAD') {
      (table.tBodies[0] || table.appendChild(document.createElement('tbody'))).prepend(next);
    } else {
      row.after(next);
    }

    focusCell(next.cells[0]);
    area.dispatchEvent(new Event('input', { bubbles: true }));
  };

  const addColumn = (cell) => {
    const table = cell.closest('table');

    if (table.rows[0].cells.length >= 8) return toast('A table can have up to 8 columns.', true);

    const index = cell.cellIndex;

    for (const row of table.rows) {
      const isHead = row.parentElement.tagName === 'THEAD';
      const added = newCell(isHead ? 'th' : 'td', isHead ? 'Heading' : '');

      if (row.cells[index]) row.cells[index].after(added); else row.append(added);
    }

    focusCell(cell.nextElementSibling);
    area.dispatchEvent(new Event('input', { bubbles: true }));
  };

  area.addEventListener('keydown', (event) => {
    if (event.key !== 'Tab') return;

    const cell = cellOf();

    if (!cell) return;

    event.preventDefault();

    const cells = [...cell.closest('table').querySelectorAll('th,td')];
    const index = cells.indexOf(cell) + (event.shiftKey ? -1 : 1);

    if (index >= cells.length) addRow(cell.parentElement.lastElementChild);
    else if (index >= 0) focusCell(cells[index]);
  });


  // ----- Colour popover -----
  part('colourPop').addEventListener('click', (event) => {
    const colour = event.target.closest('[data-colour]');
    const highlight = event.target.closest('[data-highlight]');

    if (colour) run('foreColor', colour.dataset.colour);
    else if (highlight) run('hiliteColor', highlight.dataset.highlight);
    else return;

    closePops();
  });


  // ----- Link popover -----
  const linkUrl = part('linkUrl');

  const applyLink = () => {
    const url = cleanUrl(linkUrl.value);

    if (!url) return toast('Type a web address (like example.com) or an email address.', true);

    restore();

    if (window.getSelection().isCollapsed) {
      document.execCommand('insertHTML', false, `<a href="${esc(url)}">${esc(linkUrl.value.trim())}</a>`);
    } else {
      document.execCommand('createLink', false, url);
    }

    closePops();
    refresh();
  };

  part('linkApply').onclick = applyLink;
  part('linkCancel').onclick = () => closePops();
  part('linkRemove').onclick = () => { run('unlink'); closePops(); };

  // Pressing Enter in these boxes must not post the whole announcement.
  root.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.target === area || !event.target.matches('input')) return;

    event.preventDefault();

    if (event.target === linkUrl) applyLink();
    else if (event.target.closest('[data-role=tablePop]')) part('tableInsert').click();
  });


  // ----- Table popover -----
  part('tableInsert').onclick = () => {
    const columns = clamp(part('cols').value, 1, 6);
    const rows = clamp(part('rows').value, 2, 15);

    restore();
    document.execCommand('insertHTML', false, tableHtml(columns, rows));

    const created = area.querySelector('table[data-new]');

    if (created) {
      created.removeAttribute('data-new');
      focusCell(created.rows[0].cells[0]);
    }

    closePops();
    refresh();
  };

  part('tableCancel').onclick = () => closePops();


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
  // Keep the cursor in the message when a button is pressed.
  bar.addEventListener('mousedown', (event) => event.preventDefault());

  const COMMANDS = {
    undo: () => run('undo'),
    redo: () => run('redo'),
    bold: () => run('bold'),
    italic: () => run('italic'),
    underline: () => run('underline'),
    strike: () => run('strikeThrough'),
    left: () => run('justifyLeft'),
    center: () => run('justifyCenter'),
    right: () => run('justifyRight'),
    bullet: () => run('insertUnorderedList'),
    number: () => run('insertOrderedList'),
    divider: () => run('insertHorizontalRule'),
    clear: () => { run('removeFormat'); run('unlink'); },
    heading: () => {
      restore();

      const block = String(document.queryCommandValue('formatBlock')).toLowerCase();

      run('formatBlock', block === 'h3' ? '<p>' : '<h3>');
    },
    attach: () => fileInput.click(),
    colour: () => togglePop(part('colourPop')),
    link: () => {
      if (togglePop(part('linkPop'))) {
        const anchor = saved && saved.startContainer
          ? (saved.startContainer.nodeType === 1 ? saved.startContainer : saved.startContainer.parentElement)?.closest('a')
          : null;

        linkUrl.value = anchor ? anchor.getAttribute('href') : '';
        linkUrl.focus();
      }
    },
    table: () => togglePop(part('tablePop')),
    addRow: () => { const cell = cellOf() || (restore(), cellOf()); if (cell) addRow(cell); },
    addCol: () => { const cell = cellOf() || (restore(), cellOf()); if (cell) addColumn(cell); },
    delTable: () => {
      const cell = cellOf() || (restore(), cellOf());

      if (!cell) return;

      const table = cell.closest('table');
      const after = table.nextElementSibling;

      table.remove();
      area.dispatchEvent(new Event('input', { bubbles: true }));
      refresh();
      if (after) focusCell(after);
    },
  };

  bar.addEventListener('click', (event) => {
    const button = event.target.closest('[data-tool]');

    if (!button) return;

    const tool = button.dataset.tool;

    if (!['colour', 'link', 'table'].includes(tool)) closePops();

    COMMANDS[tool]?.();
  });

  drawFiles();
  refresh();

  return {
    /** Put a saved message back into the box (used when the recipients are changed). */
    setHtml: (html) => { area.innerHTML = sanitizeHtml(html); refresh(); },

    /** The finished message as clean HTML. */
    getHtml: () => sanitizeHtml(area.innerHTML),
    isEmpty: () => visibleText(sanitizeHtml(area.innerHTML)) === '',
  };
}
