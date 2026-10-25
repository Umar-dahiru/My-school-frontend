import { boot } from './app.js';
import { get, post, del, apiUpload, apiBlob } from './api.js';
import { esc, $, fmtD, modal, confirmBox, toast, field, safe, table, pager } from './utils.js';
import { renderBody, whatsAppText } from './richtext.js';
import { htmlToText } from './richhtml.js';
import { editorHtml, attachmentsHtml, setupEditor, fmtSize } from './editor.js';
import { AUDIENCES, chooseChannels, isParents, loadChannelInfo, naira } from './channels.js';
import { smsInfo, smsCost, draftSms, MAX_SMS_CHARS } from './sms.js';
import { saveBlob, when } from './workflow.js';

const PAGE_SIZE = 10;
const AUDIENCE_NAME = Object.fromEntries(AUDIENCES);


boot('announcements', ['admin', 'teacher'], async (main, user) => {
  const isAdmin = user.role === 'admin';
  const classes = isAdmin ? (await get('/classes')).data : [];
  let page = 1;

  main.innerHTML = `
    <div class="bar">
      <h2>Announcements</h2>
      <span class="sp"></span>
      ${isAdmin ? '<button class="btn ghost" id="messaging" title="Email provider, daily limit and a test email">Email settings</button><button class="btn" id="new" data-ic="plus">New announcement</button>' : ''}
    </div>
    <div id="list"></div>`;


  // ---------- One announcement ----------
  function channelTags(a) {
    if (!isAdmin) return '';

    const tags = [];

    if (a.emailRequested) tags.push(`<span class="tag info" title="Emails sent">Email ${a.emailSent}/${a.emailTotal}</span>`);
    if (a.smsRequested) tags.push(`<span class="tag info" title="SMS messages accepted by TextFlow">SMS ${a.smsSent}/${a.smsTotal}</span>`);

    return tags.join(' ');
  }

  function card(a) {
    const target = a.className ? ` (${esc(a.className)})` : a.level ? ` (${esc(a.level)})` : '';
    const anyChannel = a.emailRequested || a.smsRequested;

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
          ${channelTags(a) ? `<br>${channelTags(a)}` : ''}
        </p>

        <div class="rich" style="margin:0 0 10px">${renderBody(a)}</div>

        ${a.attachments?.length ? `
          <div class="attach-list" style="margin:0 0 10px">
            ${a.attachments.map((f) => `
              <button type="button" class="chip" data-a="file" data-id="${a.id}" data-file="${f.id}" data-name="${esc(f.filename)}" title="Download">
                &#128206; ${esc(f.filename)} <span class="mu small">${fmtSize(f.size)}</span>
              </button>`).join('')}
          </div>` : ''}

        ${isAdmin ? `
          <div class="bar" style="margin:0">
            <button class="btn ghost sm" data-a="delivery" data-id="${a.id}" data-ic="students">${anyChannel || a.audience.startsWith('parents_') ? 'Delivery and parents' : 'Delivery'}</button>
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


  // ---------- New announcement: step 1 (who and how), step 2 (write it) ----------
  const startNew = safe(async (previous = null, draft = null) => {
    const info = await loadChannelInfo();
    const choice = await chooseChannels({ classes, info, previous });

    if (choice) openForm(choice, info, draft);
  });


  function openForm(choice, info, draft) {
    const files = [];       // images and PDFs chosen for this announcement
    let editor = null;      // the visual message editor, set up below
    let smsTouched = Boolean(draft?.smsTouched);

    const { channels } = choice;
    const parents = isParents(choice.audience);
    const phones = choice.preview?.withPhone ?? 0;
    const price = info?.sms?.pricePerPage ?? 0;

    const where = choice.audience === 'parents_class'
      ? `Parents of ${classes.find((c) => c.id === choice.classId)?.name || 'one class'}`
      : choice.audience === 'parents_level' ? `Parents of ${choice.level}` : AUDIENCE_NAME[choice.audience];

    const via = [
      channels.email && 'Email',
      channels.sms && 'SMS',
    ].filter(Boolean);

    const form = modal(
      'New announcement',
      `<div class="to-line">
          <span><b>To:</b> ${esc(where)}${choice.preview ? ` (${choice.preview.people})` : ''}<br>
          <span class="mu small">In the app${via.length ? ` + ${esc(via.join(' + '))}` : ''}</span></span>
          <button type="button" class="btn ghost sm" id="changeTo">Change</button>
        </div>` +
        field('Title', 'title', draft?.title || '') +
        '<div><div class="msg-label">Message</div>' + editorHtml() + attachmentsHtml() + '</div>' +

        (channels.sms ? `
          <div id="smsBox">
            <label>SMS text
              <textarea name="smsText" rows="3" style="width:100%" maxlength="${MAX_SMS_CHARS}" placeholder="A short message for phones"></textarea>
            </label>
            <p class="mu small" id="smsCount" style="margin:-6px 0 0"></p>
            <p style="margin:6px 0 0"><button type="button" class="btn ghost sm" id="smsRebuild">Write it from my message</button></p>
          </div>` : '') +

        field('Hide after (optional)', 'expiresAt', '', 'date') +
        '<label style="flex-direction:row;gap:8px;align-items:center"><input type="checkbox" name="pinned"> Pin to the top</label>',

      async (data) => {
        if (editor.isEmpty()) {
          throw new Error('Write a message first.');
        }

        if (channels.sms && !data.smsText.trim()) {
          throw new Error('Write the SMS text.');
        }

        const anyChannel = channels.email || channels.sms;

        const result = await post('/announcements', {
          title: data.title,
          body: editor.getHtml(),
          bodyFormat: 'html',
          audience: choice.audience,
          level: choice.level,
          classId: choice.classId,
          pinned: data.pinned === 'on',
          expiresAt: data.expiresAt || null,
          channels,
          smsText: channels.sms ? data.smsText.trim() : '',
          // Files are saved first; then sending starts (below).
          deferSend: true,
        });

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

        let sent = {};

        if (anyChannel) {
          try {
            sent = await post(`/announcements/${result.id}/send`, {});
          } catch (error) {
            toast(`Posted, but sending did not start: ${error.message}`, true);
          }
        }

        const parts = [];

        if (sent.email != null) parts.push(`${sent.email} email(s)`);
        if (sent.sms != null) parts.push(`${sent.sms} SMS`);

        toast(parts.length
          ? `Posted. Queued: ${parts.join(', ')}. Open "Delivery" to follow progress.`
          : 'Announcement posted.');

        page = 1;
        load();
      },
      { ok: 'Post' }
    );

    const root = form.el;

    editor = setupEditor(root, files);

    if (draft?.html) editor.setHtml(draft.html);

    // ----- go back and change who/how, keeping what was typed -----
    $('#changeTo', root).onclick = () => {
      const saved = {
        title: root.querySelector('[name=title]').value,
        html: editor.getHtml(),
        smsTouched,
      };

      form.close();
      startNew(choice, saved);
    };

    // ----- SMS text: counter, cost estimate and an automatic first draft -----
    if (channels.sms) {
      const box = root.querySelector('[name=smsText]');
      const titleBox = root.querySelector('[name=title]');

      const update = () => {
        const info2 = smsInfo(box.value);
        const cost = price && phones ? ` \u00B7 about ${naira(smsCost(info2.pages, phones, price))} for ${phones} number(s)` : '';

        $('#smsCount', root).textContent =
          `${info2.units} characters \u00B7 ${info2.pages} page(s)${info2.unicode ? ' (special or Arabic letters use 70 characters a page)' : ''}${cost}`;
      };

      const rebuild = () => {
        box.value = draftSms(titleBox.value.trim(), htmlToText(editor.getHtml()), 160);
        update();
      };

      box.addEventListener('input', () => { smsTouched = true; update(); });

      root.addEventListener('input', (event) => {
        if (!smsTouched && (event.target === titleBox || event.target.matches('[data-role=area]'))) rebuild();
      });

      $('#smsRebuild', root).onclick = () => { smsTouched = false; rebuild(); };

      rebuild();
    }
  }


  // ---------- Send the same message by SMS to parents whose email did not arrive ----------
  const openFallback = safe(async (id, phone = null, done = () => {}) => {
    const plan = await get(`/announcements/${id}/sms-fallback`);
    const single = Boolean(phone);
    const count = single ? 1 : plan.recipients;

    if (!plan.configured) {
      throw new Error('SMS is not set up yet. Add the TextFlow token in .env and restart the server.');
    }

    if (count === 0) {
      toast('Nobody is left to text. Everyone has the email, already has an SMS, or has no valid mobile number.', true);
      return;
    }

    const dialog = modal(
      single ? 'Send this parent an SMS' : 'Send the message by SMS',
      `<div>
        <p>${single ? 'This parent will get the same message by SMS.' : `<b>${count}</b> parent(s) will get the message by SMS.`}</p>
        ${single ? '' : `<p class="mu small">${plan.noEmail} have no email address and ${plan.failedEmail} had a failed email.
          Left out: ${plan.noPhone} with no valid mobile number, ${plan.alreadyTexted} who already have an SMS.</p>`}
        ${plan.textLocked
          ? `<p class="mu small" style="margin-bottom:4px">The SMS already written for this announcement will be used:</p>
             <blockquote style="margin:0 0 8px;padding:8px 12px;border-left:3px solid var(--pr);background:var(--soft)">${esc(plan.text)}</blockquote>`
          : `<label>SMS text
               <textarea name="text" rows="3" style="width:100%" maxlength="${plan.maxChars}">${esc(plan.text)}</textarea>
             </label>`}
        <p class="mu small" id="fbCost" style="margin:0"></p>
        ${plan.walletShort ? '<div class="banner bad" style="margin-top:8px"><p>Your SMS wallet looks too low for this. <a href="sms.html">Fund it on the SMS page</a>, then send.</p></div>' : ''}
      </div>`,
      async (data) => {
        await post(`/announcements/${id}/sms-fallback`, {
          ...(plan.textLocked ? {} : { text: data.text }),
          ...(single ? { phone } : {}),
        });

        toast(`SMS is being sent to ${count} parent(s). Tap Refresh in a minute to see progress.`);
        done();
      },
      { ok: 'Send SMS' }
    );

    const box = dialog.el.querySelector('[name=text]');

    const update = () => {
      const info = smsInfo(box ? box.value : plan.text);
      const cost = smsCost(info.pages, count, plan.pricePerPage);

      $('#fbCost', dialog.el).textContent =
        `${info.units} characters \u00B7 ${info.pages} page(s) \u00B7 about ${naira(cost)} for ${count} parent(s)${info.unicode ? ' (special or Arabic letters use 70 characters a page)' : ''}`;
    };

    if (box) box.addEventListener('input', update);

    update();
  });


  // ---------- Delivery: how each channel is doing ----------
  const openDelivery = safe(async (id) => {
    const data = await get(`/announcements/${id}/recipients`);
    const { announcement, summary, parents } = data;
    const forParents = data.kind === 'parents';

    const message = whatsAppText(announcement);
    const whatsAppLink = (number) => `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
    const groupLink = `https://wa.me/?text=${encodeURIComponent(message)}`;

    const tag = (status, error) => {
      const css = status === 'sent' ? 'ok' : status === 'failed' ? 'no' : '';
      const note = error ? ` title="${esc(error)}"` : '';

      return `<span class="tag ${css}"${note}>${esc(status)}</span>`;
    };

    const blocks = (rows, attribute, empty) => (rows.length
      ? table(
          [
            ['Block', (b) => `Block ${b.batch}`],
            ['Total', (b) => b.total],
            ['Sent', (b) => `<span class="tag ok">${b.sent}</span>`],
            ['Failed', (b) => (b.failed ? `<span class="tag no">${b.failed}</span>` : 0)],
            ['Waiting', (b) => b.pending],
            ['', (b) => (b.failed || b.pending
              ? `<button type="button" class="btn ghost sm" ${attribute}="${b.batch}" data-busy="Sending...">Send / retry</button>`
              : '<span class="tag ok">Done</span>')],
          ],
          rows
        )
      : `<p class="mu small">${empty}</p>`);

    const note = (text) => (text ? `<div class="banner warn" style="margin:8px 0"><p>${esc(text)}</p></div>` : '');

    // ----- Email -----
    // Parents whose email did not arrive (failed, or no address on file) can be texted instead.
    const emailProblems = summary.failed + summary.withoutEmail;

    const recommendSms = forParents && announcement.emailRequested && data.smsConfigured && emailProblems > 0
      ? `<div class="banner warn" style="margin:8px 0">
          <p><b>Recommended:</b> ${emailProblems} parent(s) did not get the email
            (${summary.failed} failed, ${summary.withoutEmail} with no email address). Send them the same message by SMS.</p>
          <button type="button" class="btn" id="smsFallback">Send by SMS</button>
        </div>`
      : '';

    const emailSection = (announcement.emailRequested || summary.sent || summary.failed || summary.pending) ? `
      <div class="chan-box">
        <h4>Email</h4>
        <p>${summary.sent} sent, ${summary.pending} waiting, ${summary.failed} failed, ${summary.withoutEmail} with no email address.</p>
        ${note(announcement.emailNote)}
        ${recommendSms}
        <div class="bar">
          ${data.emailConfigured
            ? '<button type="button" class="btn ghost" id="mail" data-busy="Sending...">Send / retry all</button>'
            : '<span class="mu small">Email is not set up on the server.</span>'}
        </div>
        ${blocks(data.blocks, 'data-batch', 'No emails have been queued yet.')}
      </div>` : '';

    // ----- SMS -----
    const sms = summary.sms;
    const smsSection = announcement.smsRequested ? `
      <div class="chan-box">
        <h4>SMS</h4>
        <p>${sms.sent} sent, ${sms.pending} waiting, ${sms.failed} failed, ${summary.withoutPhone} with no valid mobile number.
           ${sms.cost ? `Cost so far: <b>${naira(sms.cost)}</b>.` : ''}</p>
        <p class="mu small" style="margin-top:0">&ldquo;${esc(announcement.smsText)}&rdquo;</p>
        ${note(announcement.smsNote)}
        <div class="bar">
          ${data.smsConfigured
            ? '<button type="button" class="btn ghost" id="smsAll" data-busy="Sending...">Send / retry all</button><button type="button" class="btn ghost" id="smsStatus" data-busy="Checking...">Check TextFlow status</button>'
            : '<span class="mu small">SMS is not set up on the server.</span>'}
        </div>
        ${blocks(data.smsBlocks, 'data-smsbatch', 'No SMS messages have been queued yet.')}
        <p class="mu small">&ldquo;Sent&rdquo; means TextFlow accepted the message. Parents' phones receive it within moments.</p>
      </div>` : '';

    const dialog = modal(
      announcement.title,
      `<div>
        <p>${summary.parents} ${forParents ? 'parent(s)' : 'staff member(s)'} in this audience.</p>

        <div class="bar">
          ${forParents ? `<a class="btn" href="${groupLink}" target="_blank" rel="noopener">Share to a WhatsApp group</a>` : ''}
          <button type="button" class="btn ghost" id="copy">Copy message</button>
          <button type="button" class="btn ghost" id="refresh">Refresh status</button>
        </div>

        ${emailSection}${smsSection}
        ${!emailSection && !smsSection ? '<p class="mu small">This announcement is only shown in the app.</p>' : ''}

        <h4 style="margin:16px 0 8px">${forParents ? 'Parents' : 'People'}</h4>
        ${table(
          [
            [forParents ? 'Parent' : 'Name', (p) => `${esc(p.guardianName || '-')}<br><span class="mu small">${esc(p.students.join(', '))}</span>`],
            ...(forParents ? [['WhatsApp', (p) => p.whatsapp
              ? `<a class="btn ghost sm" href="${whatsAppLink(p.whatsapp)}" target="_blank" rel="noopener">Message</a>`
              : '<span class="tag no">No valid number</span>']] : []),
            ['Email', (p) => tag(p.emailStatus, p.emailError)],
            ...(forParents && announcement.smsRequested ? [['SMS', (p) => tag(p.smsStatus, p.smsError)]] : []),
            ...(forParents && announcement.emailRequested && data.smsConfigured ? [['', (p) => (
              (p.emailStatus === 'failed' || p.emailStatus === 'no email') && p.sms && !['sent', 'pending'].includes(p.smsStatus)
                ? `<button type="button" class="btn ghost sm" data-smsone="${esc(p.sms)}">Send SMS</button>`
                : '')]] : []),
          ],
          parents,
          'Nobody is in this audience.'
        )}
      </div>`
    );

    dialog.el.onclick = safe(async (event) => {
      const button = event.target.closest('button');

      if (!button) return;

      const reopen = () => { dialog.close(); return openDelivery(id); };

      if (button.id === 'copy') {
        await navigator.clipboard.writeText(message);
        toast('Message copied.');
      } else if (button.id === 'refresh') {
        return reopen();
      } else if (button.id === 'mail' || button.dataset.batch) {
        const batch = button.dataset.batch ? Number(button.dataset.batch) : undefined;
        const result = await post(`/announcements/${id}/email`, batch ? { batch } : {});

        toast(`${result.queued} email(s) are being sent. Tap Refresh in a minute to see progress.`);
      } else if (button.id === 'smsAll' || button.dataset.smsbatch) {
        const batch = button.dataset.smsbatch ? Number(button.dataset.smsbatch) : undefined;
        const result = await post(`/announcements/${id}/sms`, batch ? { batch } : {});

        toast(result.running ? 'SMS messages are already being sent.' : `${result.queued} SMS message(s) are being sent. Tap Refresh in a minute.`);
      } else if (button.id === 'smsFallback') {
        return openFallback(id, null, reopen);
      } else if (button.dataset.smsone) {
        return openFallback(id, button.dataset.smsone, reopen);
      } else if (button.id === 'smsStatus') {
        const result = await get(`/announcements/${id}/sms-status`);

        toast(result.batches.length
          ? result.batches.map((b) => `Batch ${b.ref}: ${b.status} (${b.phones} number(s))`).join(' \u00B7 ')
          : 'Nothing has been sent to TextFlow yet.');
      }
    });
  });


  // ---------- Email settings: what is set up, and a test ----------
  const openEmailSettings = safe(async () => {
    const info = await get('/announcements/channels');
    const email = info.email;

    const dialog = modal(
      'Email settings',
      `<div>
        <div class="chan-box">
          <h4>Email ${email.configured ? '<span class="tag ok">ready</span>' : '<span class="tag no">not set up</span>'}</h4>
          <p class="small" style="margin:0">Provider: <b>${email.provider === 'brevo' ? 'Brevo' : 'Gmail'}</b>
            ${email.from ? `&middot; sender: ${esc(email.from)}` : ''}
            ${email.dailyLimit ? `<br>Daily limit: ${email.dailyLimit} &middot; left in the last 24 hours: <b>${email.left ?? 'unlimited'}</b>` : ''}</p>
          ${email.configured ? '<p style="margin:8px 0 0"><button type="button" class="btn ghost sm" id="testEmail" data-busy="Sending...">Send a test email to me</button></p>'
            : '<p class="mu small" style="margin:8px 0 0">Add the email settings to .env (see .env.example), then restart the server.</p>'}
        </div>
        <p class="mu small">SMS has its own page, with the wallet balance and your TextFlow account: open <a href="sms.html">SMS</a> in the menu.</p>
      </div>`
    );

    dialog.el.onclick = safe(async (event) => {
      if (event.target.closest('#testEmail')) {
        const result = await post('/announcements/email-test', {});

        toast(`Test email sent to ${result.sentTo}. Check that inbox (and Spam).`);
      }
    });
  });


  // ---------- Download an attached file ----------
  const downloadFile = safe(async (announcementId, fileId, name) => {
    saveBlob(await apiBlob(`/announcements/${announcementId}/attachments/${fileId}`), name);
  });


  // ---------- Buttons ----------
  main.onclick = async (event) => {
    const button = event.target.closest('button');

    if (!button) return;

    if (button.dataset.p) {
      page = Number(button.dataset.p);
      return load();
    }

    if (button.id === 'new') return startNew();
    if (button.id === 'messaging') return openEmailSettings();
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
  if (isAdmin && new URLSearchParams(location.search).get('new')) startNew();

  load();
});
