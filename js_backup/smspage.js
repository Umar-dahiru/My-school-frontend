import { boot } from './app.js';
import { get, post } from './api.js';
import { esc, $, toast, safe, table, pager, modal, confirmBox, fmt, debounce } from './utils.js';
import { smsInfo, MAX_SMS_CHARS } from './sms.js';
import { naira } from './channels.js';
import { when } from './workflow.js';

const PAGE_SIZE = 10;
const LEVELS = ['Nursery', 'Primary', 'JSS', 'SSS'];


// The SMS page: wallet, everything TextFlow tells us, sending, and history.
boot('sms', ['admin'], async (main) => {
  const classes = (await get('/classes')).data;
  let account = null;   // what /sms/account returned
  let estimate = null;  // the last cost estimate for the message being written
  let page = 1;

  main.innerHTML = `
    <div class="bar">
      <h2>SMS</h2>
      <span class="sp"></span>
      <button class="btn ghost" id="refresh" data-busy="Refreshing...">Refresh</button>
    </div>

    <div id="hero"></div>

    <div class="sms-cols">
      <div class="panel" id="account"></div>
      <div class="panel" id="pricing"></div>
    </div>

    <div class="panel" id="sendPanel" style="margin-bottom:14px">
      <h3>Send an SMS</h3>
      <label>To
        <select id="target">
          <option value="parents_all">All parents</option>
          <option value="parents_level">Parents of one level</option>
          <option value="parents_class">Parents of one class</option>
          <option value="numbers">Specific phone numbers</option>
        </select>
      </label>
      <div id="levelBox" hidden><label>Level<select id="level">${LEVELS.map((l) => `<option>${l}</option>`).join('')}</select></label></div>
      <div id="classBox" hidden><label>Class<select id="classId">${classes.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label></div>
      <div id="numbersBox" hidden>
        <label>Phone numbers
          <textarea id="numbers" rows="3" placeholder="One per line, or separated by commas&#10;08031234567&#10;0813 123 4567"></textarea>
        </label>
      </div>

      <label>Message
        <textarea id="message" rows="4" maxlength="${MAX_SMS_CHARS}" placeholder="Type your message"></textarea>
      </label>
      <p class="mu small" id="count" style="margin:-6px 0 4px"></p>
      <p class="small" id="plan" style="margin:0 0 8px"></p>
      <div id="walletWarn"></div>
      <button class="btn" id="send" data-busy="Sending...">Send SMS</button>
    </div>

    <div id="stats"></div>

    <div class="panel" id="historyPanel">
      <h3>Sent messages</h3>
      <div id="history"></div>
    </div>`;


  // ---------- Wallet ----------
  function drawHero() {
    const hero = $('#hero');

    if (!account.configured) {
      hero.innerHTML = `
        <div class="wallet unknown">
          <div class="wallet-label">Wallet balance</div>
          <div class="wallet-amount">SMS is not set up</div>
          <div class="wallet-sub">Create an API token in your TextFlow dashboard (Developers), add
            <b>TEXTFLOW_API_TOKEN</b> to the .env file, then restart the server.</div>
          <div class="wallet-actions"><a class="btn" href="https://textflow.ng/register" target="_blank" rel="noopener">Open TextFlow</a></div>
        </div>`;
      return;
    }

    const balance = account.balance;
    const price = account.pricing.pricePerPage;
    const pages = balance ? Math.floor(balance.amount / price) : null;
    const low = balance && balance.amount < price * 100; // under the smallest purchase (100 SMS)

    hero.innerHTML = `
      <div class="wallet${low ? ' low' : ''}${balance ? '' : ' unknown'}">
        <div class="wallet-label">Wallet balance ${low ? '<span class="tag no">Running low</span>' : ''}</div>
        <div class="wallet-amount">${balance ? naira(balance.amount) : '\u2014'}</div>
        <div class="wallet-sub">${balance
          ? `Enough for about <b>${pages.toLocaleString()}</b> SMS pages at ${naira(price)} each`
          : esc(account.errors.balance || 'The balance could not be read.')}</div>
        <div class="wallet-actions">
          <a class="btn" href="${esc(account.pricing.fundUrl)}" target="_blank" rel="noopener">Fund wallet</a>
          <span class="small">Updated ${esc(new Date(account.fetchedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }))}</span>
        </div>
      </div>
      ${account.tokenValid === false ? `<div class="banner bad"><p><b>TextFlow refused the API token.</b> ${esc(account.errors.account || '')}</p></div>` : ''}`;
  }


  // ---------- Everything TextFlow tells us ----------
  function drawAccount() {
    const box = $('#account');

    if (!account.configured) {
      box.innerHTML = '<h3>TextFlow account</h3><p class="mu small" style="margin:0">Nothing to show until the token is added.</p>';
      return;
    }

    const row = (label, value) => `<div class="kv"><span>${label}</span><b>${value}</b></div>`;

    const token = account.tokenValid === true ? '<span class="tag ok">Valid</span>'
      : account.tokenValid === false ? '<span class="tag no">Refused</span>'
      : '<span class="tag muted">Not checked</span>';

    const senderStatus = account.senderIds.length === 0 ? '<span class="tag muted">Not checked</span>'
      : account.senderApproved ? '<span class="tag ok">Approved</span>' : '<span class="tag no">Not approved</span>';

    box.innerHTML = `
      <h3>TextFlow account</h3>
      ${row('Account name', esc(account.account?.name || '\u2014'))}
      ${row('Account email', esc(account.account?.email || '\u2014'))}
      ${row('API token', token)}
      ${row('Currency', esc(account.balance?.currency || 'NGN'))}
      ${row('Sender name in use', `${esc(account.senderInUse)} ${senderStatus}`)}
      ${row('Sending speed', `${account.rateLimitPerMinute} requests a minute`)}

      ${!account.senderApproved && account.senderIds.length ? `<div class="banner warn" style="margin-top:10px"><p>The sender name <b>${esc(account.senderInUse)}</b> is not on your approved list, so sending will be refused. Set <b>TEXTFLOW_SENDER_ID</b> in .env to one of the names below.</p></div>` : ''}

      <h4 style="margin:14px 0 6px">Sender names</h4>
      ${table(
        [
          ['Name', (s) => esc(s.name)],
          ['Status', (s) => `<span class="tag ${s.status === 'active' || s.status === 'approved' ? 'ok' : 'warn'}">${esc(s.status)}</span>`],
          ['Default', (s) => (s.isDefault ? 'Yes' : '')],
        ],
        account.senderIds,
        'No sender names were returned.'
      )}
      ${Object.keys(account.errors).length ? `<p class="mu small">${Object.entries(account.errors).map(([key, text]) => `${esc(key)}: ${esc(text)}`).join('<br>')}</p>` : ''}`;
  }

  function drawPricing() {
    const p = account.pricing;

    $('#pricing').innerHTML = `
      <h3>Prices</h3>
      ${table(
        [
          ['Number of SMS', (t) => `${t.from.toLocaleString()} \u2013 ${t.to.toLocaleString()}`],
          ['Price per SMS', (t) => naira(t.price)],
        ],
        p.tiers
      )}
      <ul class="small" style="padding-left:18px;margin:10px 0 0">
        <li>One page is ${p.charactersPerPage} characters (${p.unicodeCharactersPerPage} with Arabic or special letters). Longer messages use more pages.</li>
        <li>Unused wallet money never expires.</li>
        <li>This app estimates with <b>${naira(p.pricePerPage)}</b> a page (set <b>SMS_PRICE_PER_PAGE</b> in .env).</li>
      </ul>
      <p style="margin:10px 0 0"><a href="${esc(p.pricingUrl)}" target="_blank" rel="noopener">See the current prices on textflow.ng</a></p>`;
  }

  const loadAccount = safe(async () => {
    account = await get('/sms/account');
    drawHero();
    drawAccount();
    drawPricing();
    checkPlan(); // the wallet warning depends on the balance
  });


  // ---------- What was sent ----------
  const loadStats = safe(async () => {
    const stats = await get('/sms/stats');
    const cards = [
      [stats.month.sent, 'Sent this month'],
      [naira(stats.month.cost), 'Spent this month'],
      [stats.month.failed, 'Failed this month'],
      [stats.all.sent, 'Sent in all'],
    ];

    $('#stats').innerHTML = `<div class="sumcards">${cards.map(([n, label]) => `<div><b>${n}</b><span>${label}</span></div>`).join('')}</div>`;
  });


  const loadHistory = safe(async () => {
    const result = await get('/sms/history', { page, limit: PAGE_SIZE });

    $('#history').innerHTML = table(
      [
        ['When', (m) => esc(fmt(m.createdAt))],
        ['Message', (m) => `${esc((m.message || '').slice(0, 90))}${(m.message || '').length > 90 ? '\u2026' : ''}<br><span class="mu small">${m.kind === 'sms' ? 'From this page' : 'From an announcement'} \u00B7 ${esc(m.createdByName)}</span>`],
        ['Sent', (m) => `<span class="tag ok">${m.sent}</span>`],
        ['Failed', (m) => (m.failed ? `<span class="tag no">${m.failed}</span>` : 0)],
        ['Waiting', (m) => m.pending],
        ['Cost', (m) => (m.cost ? naira(m.cost) : '\u2014')],
        ['', (m) => `<button class="btn ghost sm" data-open="${m.id}">Details</button>`],
      ],
      result.data,
      'Nothing has been sent by SMS yet.'
    ) + pager(result.total, page, PAGE_SIZE);
  });


  // ---------- One message ----------
  const openMessage = safe(async (id) => {
    const data = await get(`/sms/messages/${id}`);
    const { message, recipients } = data;
    const count = (status) => recipients.filter((r) => r.status === status).length;

    const dialog = modal(
      'SMS details',
      `<div>
        <blockquote style="margin:0 0 10px;padding:8px 12px;border-left:3px solid var(--pr);background:var(--soft)">${esc(message.message)}</blockquote>
        <p class="mu small" style="margin:0 0 8px">${esc(fmt(message.createdAt))} \u00B7 ${esc(message.createdByName)}</p>
        <p>${count('sent')} sent, ${count('pending')} waiting, ${count('failed')} failed.
          ${recipients.reduce((sum, r) => sum + r.cost, 0) ? `Cost: <b>${naira(recipients.reduce((sum, r) => sum + r.cost, 0))}</b>.` : ''}</p>
        ${message.note ? `<div class="banner warn"><p>${esc(message.note)}</p></div>` : ''}
        <div class="bar">
          <button type="button" class="btn ghost" id="retry" data-busy="Sending...">Send / retry what is left</button>
          <button type="button" class="btn ghost" id="status" data-busy="Checking...">Check TextFlow status</button>
          <button type="button" class="btn ghost" id="reload">Refresh</button>
        </div>
        ${table(
          [
            ['Number', (r) => esc(r.phone)],
            ['Name', (r) => esc(r.name || '\u2014')],
            ['Status', (r) => `<span class="tag ${r.status === 'sent' ? 'ok' : r.status === 'failed' ? 'no' : ''}"${r.error ? ` title="${esc(r.error)}"` : ''}>${esc(r.status)}</span>${r.error ? `<br><span class="mu small">${esc(r.error)}</span>` : ''}`],
            ['Cost', (r) => (r.cost ? naira(r.cost) : '')],
          ],
          recipients
        )}
      </div>`
    );

    dialog.el.onclick = safe(async (event) => {
      const button = event.target.closest('button');

      if (!button) return;

      if (button.id === 'retry') {
        const result = await post(`/sms/messages/${id}/retry`, {});

        toast(result.running ? 'Already sending. Refresh in a minute.' : 'Sending started. Refresh in a minute.');
      } else if (button.id === 'status') {
        const result = await get(`/sms/messages/${id}/status`);

        toast(result.batches.length
          ? result.batches.map((b) => `Batch ${b.ref}: ${b.status} (${b.phones})`).join(' \u00B7 ')
          : 'Nothing has been sent to TextFlow yet.');
      } else if (button.id === 'reload') {
        dialog.close();
        openMessage(id);
      }
    });
  });


  // ---------- Writing and sending ----------
  const target = $('#target');
  const message = $('#message');

  function readForm() {
    return {
      target: target.value,
      level: target.value === 'parents_level' ? $('#level').value : undefined,
      classId: target.value === 'parents_class' ? $('#classId').value : undefined,
      numbers: target.value === 'numbers' ? $('#numbers').value : undefined,
      message: message.value.trim(),
    };
  }

  function showTarget() {
    $('#levelBox').hidden = target.value !== 'parents_level';
    $('#classBox').hidden = target.value !== 'parents_class';
    $('#numbersBox').hidden = target.value !== 'numbers';
  }

  function drawCount() {
    const info = smsInfo(message.value);

    $('#count').textContent = info.units === 0
      ? ''
      : `${info.units} characters \u00B7 ${info.pages} page(s)${info.unicode ? ' (special or Arabic letters use 70 characters a page)' : ''}`;
  }

  // The wallet warning uses the last estimate and the last known balance.
  function checkPlan() {
    const warn = $('#walletWarn');
    const balance = account?.balance?.amount;

    if (estimate && balance != null && estimate.cost > balance) {
      warn.innerHTML = `<div class="banner bad"><p>Your wallet has <b>${naira(balance)}</b> but this needs about <b>${naira(estimate.cost)}</b>.
        <a href="${esc(account.pricing.fundUrl)}" target="_blank" rel="noopener">Fund the wallet</a>, then send.</p></div>`;
    } else {
      warn.innerHTML = '';
    }
  }

  const updatePlan = debounce(async () => {
    const form = readForm();
    const ready = form.message && (form.target !== 'numbers' || form.numbers.trim());

    if (!ready) {
      estimate = null;
      $('#plan').textContent = '';
      checkPlan();
      return;
    }

    try {
      estimate = await post('/sms/estimate', form);

      const invalid = estimate.invalid.length
        ? ` \u00B7 ${estimate.invalid.length} not valid (${esc(estimate.invalid.slice(0, 3).join(', '))})`
        : '';

      $('#plan').innerHTML = `Reaches <b>${estimate.recipients}</b> number(s)${invalid} \u00B7 about <b>${naira(estimate.cost)}</b>`;
    } catch (error) {
      estimate = null;
      $('#plan').textContent = error.message;
    }

    checkPlan();
  }, 350);

  target.onchange = () => { showTarget(); updatePlan(); };

  for (const id of ['level', 'classId', 'numbers']) $('#' + id).addEventListener('input', updatePlan);

  message.addEventListener('input', () => { drawCount(); updatePlan(); });

  const send = safe(async () => {
    const form = readForm();

    if (!form.message) throw new Error('Write the message first.');

    if (!estimate || estimate.recipients === 0) {
      throw new Error('Nobody would receive this. Check the recipients.');
    }

    if (!(await confirmBox(`Send this SMS to ${estimate.recipients} number(s)? It will cost about ${naira(estimate.cost)}.`))) return;

    const result = await post('/sms/send', form);

    toast(`${result.queued} SMS message(s) are being sent.${result.invalid.length ? ` ${result.invalid.length} invalid number(s) were skipped.` : ''}`);

    message.value = '';
    $('#numbers').value = '';
    estimate = null;
    drawCount();
    $('#plan').textContent = '';
    page = 1;

    loadHistory();
    loadStats();
    setTimeout(loadAccount, 3000); // TextFlow takes the cost from the wallet as soon as it accepts the batch
  });


  // ---------- Buttons ----------
  main.onclick = safe(async (event) => {
    const button = event.target.closest('button, [data-p]');

    if (!button) return;

    if (button.dataset.p) {
      page = Number(button.dataset.p);
      return loadHistory();
    }

    if (button.dataset.open) return openMessage(button.dataset.open);

    if (button.id === 'send') return send();

    if (button.id === 'refresh') {
      await Promise.all([loadAccount(), loadStats(), loadHistory()]);
      toast('Updated.');
    }
  });

  showTarget();
  loadAccount();
  loadStats();
  loadHistory();
});
