import { boot } from './app.js';
import { get, post, del, apiUpload, apiBlob } from './api.js';
import { esc, $, fmtD, modal, confirmBox, toast, field, select, safe, table, pager, debounce } from './utils.js';
import { renderRich, toWhatsAppText } from './richtext.js';
import { editorHtml, attachmentsHtml, setupEditor, fmtSize } from './editor.js';

const PAGE_SIZE = 10;

const AUDIENCES = [
  ['staff', 'All staff (admins and teachers)'],
  ['teachers', 'Teachers only'],
  ['admins', 'Admins only'],
  ['parents_all', 'All parents'],
  ['parents_level', 'Parents of one level'],
  ['parents_class', 'Parents of one class'],
];

const LEVELS = ['Nursery', 'Primary', 'JSS', 'SSS'];


boot('announcements', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';
  const classes = isAdmin ? (await get('/classes')).data : [];
  let page = 1;

  main.innerHTML = `
    <div class="bar">
      <h2>Announcements</h2>
      <span class="sp"></span>
      ${isAdmin ? '<button class="btn" id="new" data-ic="plus">New announcement</button>' : ''}
    </div>
    <div id="list"></div>`;


  // ---------- One announcement ----------
  function card(a) {
    const target = a.className ? ` (${esc(a.className)})` : a.level ? ` (${esc(a.level)})` : '';
    const forParents = a.audience.startsWith('parents_');

    return `
      <div class="panel" style="margin-bottom:12px">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <h3 style="margin:0;flex:1">${esc(a.title)}</h3>
          ${a.pinned ? '<span class="tag ok">Pinned</span>' : ''}
          ${a.unread ? '<span class="tag">New</span>' : ''}
          ${a.expired ? '<span class="tag no">Expired</span>' : ''}
        </div>

        <p class="mu small" style="margin:4px 0 8px">
          For: ${esc(a.audienceLabel)}${target} &middot; ${esc(a.createdByName)} &middot; ${fmtD(a.createdAt)}
          ${a.expiresAt ? ` &middot; ends ${fmtD(a.expiresAt)}` : ''}
        </p>

        <div class="rich" style="margin:0 0 10px">${renderRich(a.body)}</div>

        ${a.attachments?.length ? `
          <div class="attach-list" style="margin:0 0 10px">
            ${a.attachments.map((f) => `
              <button type="button" class="chip" data-a="file" data-id="${a.id}" data-file="${f.id}" data-name="${esc(f.filename)}" title="Download">
                &#128206; ${esc(f.filename)} <span class="mu small">${fmtSize(f.size)}</span>
              </button>`).join('')}
          </div>` : ''}

        ${isAdmin ? `
          <div class="bar" style="margin:0">
            ${forParents ? `<button class="btn ghost sm" data-a="delivery" data-id="${a.id}" data-ic="students">Parents, WhatsApp and email</button>` : ''}
            <button class="btn dn sm" data-a="delete" data-id="${a.id}" data-ic="trash">Delete</button>
          </div>` : ''}
      </div>`;
  }


  const load = safe(async () => {
    const result = await get('/announcements', { page, limit: PAGE_SIZE });

    $('#list').innerHTML = result.data.length
      ? result.data.map(card).join('') + pager(result.total, page, PAGE_SIZE)
      : '<div class="empty">No announcements yet.</div>';

    // Showing them counts as reading them.
    const unreadIds = result.data.filter((a) => a.unread).map((a) => a.id);

    if (unreadIds.length > 0) {
      post('/announcements/read', { ids: unreadIds }).catch(() => {});
    }
  });


  // ---------- New announcement ----------
  function openForm() {
    const files = []; // images and PDFs chosen for this announcement

    const form = modal(
      'New announcement',
      field('Title', 'title') +
        select('Send to', 'audience', AUDIENCES, 'staff') +
        '<div><div class="msg-label">Message</div>' + editorHtml() +
        '<textarea name="body" rows="6" style="width:100%" placeholder="Type your message. Use the buttons above for bold, lists, tables and more."></textarea>' +
        '<div id="preview" class="rich preview" hidden></div>' +
        attachmentsHtml() + '</div>' +
        `<div id="levelBox" style="display:none">${select('Level', 'level', LEVELS.map((l) => [l, l]))}</div>` +
        `<div id="classBox" style="display:none">${select('Class', 'classId', classes.map((c) => [c.id, c.name]))}</div>` +
        field('Hide after (optional)', 'expiresAt', '', 'date') +
        '<label style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" name="pinned"> Pin to the top</label>' +
        `<div id="emailBox" style="display:none">
          <label style="flex-direction:row;gap:8px;align-items:center">
            <input type="checkbox" name="sendEmail"> Also email the parents who have an email address (files are attached)
          </label>
          <p class="mu small" style="margin:0">WhatsApp links are available after posting.</p>
        </div>`,
      async (data) => {
        const audience = data.audience;
        const wantsEmail = data.sendEmail === 'on' && audience.startsWith('parents_');
        const hasFiles = files.length > 0;

        const result = await post('/announcements', {
          title: data.title,
          body: data.body,
          audience,
          level: audience === 'parents_level' ? data.level : null,
          classId: audience === 'parents_class' ? data.classId : null,
          pinned: data.pinned === 'on',
          expiresAt: data.expiresAt || null,
          // With files, the email starts only after they are saved (below).
          sendEmail: wantsEmail && !hasFiles,
        });

        let queued = null;

        if (hasFiles) {
          let current = '';

          try {
            for (const file of files) {
              current = file.name;
              await apiUpload(`/announcements/${result.id}/attachments`, file, { name: file.name });
            }
          } catch (error) {
            // Do not leave half an announcement behind: remove it so the form can be sent again.
            await del('/announcements/' + result.id).catch(() => {});
            throw new Error(`Could not attach "${current}": ${error.message}`);
          }

          if (wantsEmail) {
            try {
              queued = (await post(`/announcements/${result.id}/email`, {})).queued;
            } catch (error) {
              toast(`Posted, but the email was not sent: ${error.message}`, true);
            }
          }
        }

        if (result.recipients) {
          const r = result.recipients;
          const emails = hasFiles && wantsEmail ? (queued ?? 0) : r.emails;

          toast(`Posted for ${r.parents} parent(s). ${emails} email(s) queued, ${r.withoutEmail} without an email address.`);
        } else {
          toast('Announcement posted.');
        }

        page = 1;
        load();
      },
      { ok: 'Post' }
    );

    // Show only the options that match the chosen audience.
    const audienceSelect = form.el.querySelector('[name=audience]');

    const sync = () => {
      const value = audienceSelect.value;

      $('#levelBox', form.el).style.display = value === 'parents_level' ? 'block' : 'none';
      $('#classBox', form.el).style.display = value === 'parents_class' ? 'block' : 'none';
      $('#emailBox', form.el).style.display = value.startsWith('parents_') ? 'block' : 'none';
    };

    audienceSelect.onchange = sync;
    sync();

    // Live preview of the formatted message
    const bodyBox = form.el.querySelector('[name=body]');
    const preview = $('#preview', form.el);

    const showPreview = () => {
      const text = bodyBox.value.trim();

      preview.hidden = !text;
      preview.innerHTML = text ? renderRich(text) : '';
    };

    bodyBox.addEventListener('input', debounce(showPreview, 200));

    setupEditor(form.el, bodyBox, files);
  }


  // ---------- Parents, WhatsApp and email status ----------
  const openDelivery = safe(async (id) => {
    const data = await get(`/announcements/${id}/recipients`);
    const { announcement, summary, parents } = data;

    const message = toWhatsAppText(announcement.title, announcement.body);
    const whatsAppLink = (number) => `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
    const groupLink = `https://wa.me/?text=${encodeURIComponent(message)}`;

    const statusTag = (parent) => {
      const css = parent.emailStatus === 'sent' ? 'ok' : parent.emailStatus === 'failed' ? 'no' : '';
      const note = parent.emailError ? ` title="${esc(parent.emailError)}"` : '';

      return `<span class="tag ${css}"${note}>${esc(parent.emailStatus)}</span>`;
    };

    // One row per email block (up to 100 parents each), with a retry button
    const blocksTable = data.blocks.length
      ? table(
          [
            ['Block', (b) => `Block ${b.batch}`],
            ['Emails', (b) => b.total],
            ['Sent', (b) => `<span class="tag ok">${b.sent}</span>`],
            ['Failed', (b) => (b.failed ? `<span class="tag no">${b.failed}</span>` : 0)],
            ['Waiting', (b) => b.pending],
            ['', (b) => (b.failed || b.pending
              ? `<button type="button" class="btn ghost sm" data-batch="${b.batch}" data-busy="Sending...">Send / retry</button>`
              : '<span class="tag ok">Done</span>')],
          ],
          data.blocks
        )
      : '<p class="mu small">No emails have been queued yet.</p>';

    const dialog = modal(
      announcement.title,
      `<div>
        <p>${summary.parents} parent(s). Email: ${summary.sent} sent, ${summary.pending} waiting,
           ${summary.failed} failed, ${summary.withoutEmail} with no email address.</p>

        <div class="bar">
          <a class="btn" href="${groupLink}" target="_blank" rel="noopener">Share to a WhatsApp group</a>
          <button type="button" class="btn ghost" id="copy">Copy message</button>
          ${data.emailConfigured
            ? '<button type="button" class="btn ghost" id="mail" data-busy="Sending...">Send all blocks</button><button type="button" class="btn ghost" id="refresh">Refresh status</button>'
            : '<span class="mu small">Email is not set up on the server.</span>'}
        </div>

        <h4 style="margin:8px 0">Email blocks <span class="mu small">(up to ${data.blockSize} parents per block, sent as one email each)</span></h4>
        ${blocksTable}

        <h4 style="margin:16px 0 8px">Parents</h4>
        ${table(
          [
            ['Parent', (p) => `${esc(p.guardianName || '-')}<br><span class="mu small">${esc(p.students.join(', '))}</span>`],
            ['WhatsApp', (p) => p.whatsapp
              ? `<a class="btn ghost sm" href="${whatsAppLink(p.whatsapp)}" target="_blank" rel="noopener">Message</a>`
              : '<span class="tag no">No valid number</span>'],
            ['Email', (p) => statusTag(p)],
          ],
          parents,
          'No active students in this audience.'
        )}
      </div>`
    );

    dialog.el.onclick = safe(async (event) => {
      const button = event.target.closest('button');

      if (!button) return;

      if (button.id === 'copy') {
        await navigator.clipboard.writeText(message);
        toast('Message copied.');
      }

      if (button.id === 'refresh') {
        dialog.close();
        return openDelivery(id);
      }

      if (button.id === 'mail' || button.dataset.batch) {
        const batch = button.dataset.batch ? Number(button.dataset.batch) : undefined;
        const result = await post(`/announcements/${id}/email`, batch ? { batch } : {});

        toast(`${result.queued} email(s) are being sent. Tap Refresh in a minute to see progress.`);
      }
    });
  });


  // ---------- Download an attached file ----------
  const downloadFile = safe(async (announcementId, fileId, name) => {
    const blob = await apiBlob(`/announcements/${announcementId}/attachments/${fileId}`);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });


  // ---------- Buttons ----------
  main.onclick = async (event) => {
    const button = event.target.closest('button');

    if (!button) return;

    if (button.dataset.p) {
      page = Number(button.dataset.p);
      return load();
    }

    if (button.id === 'new') return openForm();
    if (button.dataset.a === 'delivery') return openDelivery(button.dataset.id);
    if (button.dataset.a === 'file') return downloadFile(button.dataset.id, button.dataset.file, button.dataset.name);

    if (button.dataset.a === 'delete') {
      const sure = await confirmBox('Delete this announcement? Parents who already received it keep their copy.');

      if (sure) {
        await safe(async () => {
          await del('/announcements/' + button.dataset.id);
          toast('Announcement deleted.');
          load();
        })();
      }
    }
  };

  // "Post announcement" quick access from the dashboard
  if (isAdmin && new URLSearchParams(location.search).get('new')) openForm();

  load();
});
