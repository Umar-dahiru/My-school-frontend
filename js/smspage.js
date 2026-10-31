import { boot } from './app.js';
import { get, post } from './api.js';
import { esc, $, toast, safe, table, pager, modal, confirmBox, fmt, debounce } from './utils.js';
import { smsInfo, MAX_SMS_CHARS } from './sms.js';
import { naira } from './channels.js';

const PAGE_SIZE = 10;
const LEVELS = ['Nursery', 'Primary', 'JSS', 'SSS'];

boot('sms', ['admin'], async (main) => {
  let classes = [];
  let account = null;
  let page = 1;
  let estimateId = 0;

  main.innerHTML =
    '<div class="bar"><h2>SMS centre</h2><span class="sp"></span>' +
      '<button class="btn ghost" id="refresh" data-busy="Refreshing...">Refresh</button>' +
      '<button class="btn ghost" id="testSms">Send test SMS</button></div>' +
    '<div id="smsAccount"><div class="empty">Loading TextFlow account...</div></div>' +
    '<div class="sms-cols">' +
      '<section class="panel"><h3>Compose and send SMS</h3>' +
        '<p class="mu small">Send a text message to parents or to a list of Nigerian mobile numbers.</p>' +
        '<label>Recipients<select id="smsTarget">' +
          '<option value="parents_all">All parents</option><option value="parents_level">Parents by education level</option>' +
          '<option value="parents_class">Parents by class</option><option value="numbers">Phone numbers I enter</option>' +
        '</select></label>' +
        '<label id="levelWrap" hidden>Education level<select id="smsLevel">' +
          LEVELS.map((v) => '<option>' + v + '</option>').join('') + '</select></label>' +
        '<label id="classWrap" hidden>Class<select id="smsClass"><option value="">Select class</option></select></label>' +
        '<label id="numbersWrap" hidden>Phone numbers<textarea id="smsNumbers" rows="4" placeholder="Enter one phone number per line, or separate numbers with commas"></textarea></label>' +
        '<label>Message<textarea id="smsMessage" rows="5" maxlength="' + MAX_SMS_CHARS + '" placeholder="Write your SMS message here..."></textarea></label>' +
        '<p class="mu small" id="smsCount">0 characters · 0 pages</p>' +
        '<div class="banner" id="smsEstimate"><p>Enter a message to calculate recipients and estimated cost.</p></div>' +
        '<button class="btn wide" id="sendSms" disabled data-busy="Queueing SMS...">Send SMS</button>' +
      '</section>' +
      '<section class="panel"><h3>Sending guide</h3>' +
        '<div class="kv"><span>Plain SMS page</span><b>160 characters</b></div>' +
        '<div class="kv"><span>Long plain SMS page</span><b>153 characters</b></div>' +
        '<div class="kv"><span>Unicode page</span><b>70 characters</b></div>' +
        '<div class="kv"><span>Maximum message length</span><b>' + MAX_SMS_CHARS + ' characters</b></div>' +
        '<p class="mu small">Special characters and emoji can change the message to Unicode encoding, reducing the characters per page. Every SMS page is charged separately for each recipient.</p>' +
        '<p class="mu small">Messages sent here appear in SMS history, not as normal announcements.</p>' +
      '</section>' +
    '</div>' +
    '<section class="panel"><div class="bar"><h3>SMS sending history</h3><span class="sp"></span><span class="mu small" id="historySummary"></span></div>' +
      '<div id="smsHistory"><div class="empty">Loading history...</div></div></section>';

  const classOptions = () => classes.map((c) => '<option value="' + esc(c.id) + '">' + esc(c.name) + '</option>').join('');
  const inputData = () => {
    const target = $('#smsTarget').value;
    return {
      target,
      ...(target === 'parents_level' ? { level: $('#smsLevel').value } : {}),
      ...(target === 'parents_class' ? { classId: $('#smsClass').value } : {}),
      ...(target === 'numbers' ? { numbers: $('#smsNumbers').value } : {}),
      message: $('#smsMessage').value.trim(),
    };
  };

  function updateTargetFields() {
    const target = $('#smsTarget').value;
    $('#levelWrap').hidden = target !== 'parents_level';
    $('#classWrap').hidden = target !== 'parents_class';
    $('#numbersWrap').hidden = target !== 'numbers';
    requestEstimate();
  }

  const requestEstimate = debounce(async () => {
    const input = inputData();
    const info = smsInfo(input.message);
    $('#smsCount').textContent = info.units + ' characters · ' + info.pages + ' page(s)' + (info.unicode ? ' · Unicode encoding' : '');

    if (!input.message || (input.target === 'parents_class' && !input.classId) ||
        (input.target === 'numbers' && !input.numbers.trim())) {
      $('#smsEstimate').innerHTML = '<p>Complete the recipient details and message to calculate the estimate.</p>';
      $('#sendSms').disabled = true;
      return;
    }

    const id = ++estimateId;
    $('#smsEstimate').innerHTML = '<p>Calculating recipients and cost...</p>';
    $('#sendSms').disabled = true;

    try {
      const result = await post('/sms/estimate', input);
      if (id !== estimateId) return;
      const invalid = result.invalid && result.invalid.length
        ? '<br><span class="err">' + result.invalid.length + ' invalid number(s) will be skipped.</span>' : '';
      $('#smsEstimate').innerHTML = '<p><b>' + result.recipients + ' recipient(s)</b> · ' + result.pages +
        ' page(s) per recipient · estimated cost <b>' + esc(naira(result.cost)) + '</b>' + invalid + '</p>';
      $('#sendSms').disabled = !account?.configured || result.recipients < 1;
    } catch (error) {
      if (id !== estimateId) return;
      $('#smsEstimate').innerHTML = '<p class="err">' + esc(error.message) + '</p>';
      $('#sendSms').disabled = true;
    }
  }, 350);

  async function loadAccount() {
    const results = await Promise.all([
      get('/sms/account'),
      get('/sms/stats').catch(() => null),
    ]);
    account = results[0];
    const stats = results[1];
    const balance = account.balance?.amount;
    const unknown = balance == null;
    const low = !unknown && Number(balance) < 500;
    const walletClass = unknown ? 'unknown' : low ? 'low' : '';
    const errors = Object.entries(account.errors || {}).map(([key, value]) =>
      '<p class="mu small">' + esc(key) + ': ' + esc(value) + '</p>').join('');

    $('#smsAccount').innerHTML =
      '<div class="wallet ' + walletClass + '">' +
        '<div class="wallet-label">TextFlow wallet balance</div>' +
        '<div class="wallet-amount">' + (unknown ? 'Unavailable' : esc(naira(balance))) + '</div>' +
        '<div class="wallet-sub">' + esc(account.account?.name || 'TextFlow account') + ' · ' +
          (account.configured ? (account.tokenValid === false ? 'API token rejected' : 'API configured') : 'API not configured') + '</div>' +
        '<div class="wallet-actions">' +
          (account.pricing?.fundUrl ? '<a class="btn" href="' + esc(account.pricing.fundUrl) + '" target="_blank" rel="noopener">Fund wallet</a>' : '') +
          (account.pricing?.pricingUrl ? '<a class="btn" href="' + esc(account.pricing.pricingUrl) + '" target="_blank" rel="noopener">SMS pricing</a>' : '') +
        '</div></div>' +
      '<div class="panel"><h3>Account information</h3>' +
        '<div class="kv"><span>Connection</span><b>' + (account.configured ? (account.tokenValid === false ? 'Token invalid' : 'Configured') : 'Not configured') + '</b></div>' +
        '<div class="kv"><span>Account email</span><b>' + esc(account.account?.email || 'Unavailable') + '</b></div>' +
        '<div class="kv"><span>Sender ID in use</span><b>' + esc(account.senderInUse || 'Not configured') + '</b></div>' +
        '<div class="kv"><span>Sender ID approval</span><b>' + (account.senderApproved ? 'Approved' : 'Not confirmed') + '</b></div>' +
        '<div class="kv"><span>Sent this month</span><b>' + (stats?.month?.sent ?? '—') + '</b></div>' +
        '<div class="kv"><span>Failed this month</span><b>' + (stats?.month?.failed ?? '—') + '</b></div>' +
        '<div class="kv"><span>Pending this month</span><b>' + (stats?.month?.pending ?? '—') + '</b></div>' +
        '<div class="kv"><span>SMS cost this month</span><b>' + (stats ? esc(naira(stats.month.cost)) : '—') + '</b></div>' +
        errors +
        (!account.configured ? '<p class="mu small">Configure TEXTFLOW_API_TOKEN and the sender ID in the backend environment, then restart the backend.</p>' : '') +
      '</div>';
  }

  async function loadHistory() {
    const result = await get('/sms/history', { page, limit: PAGE_SIZE });
    $('#historySummary').textContent = result.total + ' message(s)';
    $('#smsHistory').innerHTML = table([
      ['Message', (r) => '<b>' + esc(r.title || 'SMS') + '</b><br><span class="mu small">' + esc(r.message || '') + '</span>'],
      ['Recipients', (r) => r.total],
      ['Sent', (r) => '<span class="tag ok">' + r.sent + '</span>'],
      ['Failed', (r) => r.failed ? '<span class="tag no">' + r.failed + '</span>' : '0'],
      ['Waiting', (r) => r.pending],
      ['Cost', (r) => esc(naira(r.cost))],
      ['Date', (r) => fmt(r.createdAt)],
      ['', (r) => '<button class="btn ghost sm" data-details="' + esc(r.id) + '">Details</button>'],
    ], result.data, 'No SMS messages have been sent from this page yet.') + pager(result.total, page, PAGE_SIZE);
  }

  async function openDetails(id) {
    const data = await get('/sms/messages/' + encodeURIComponent(id));
    const message = data.message;
    const dialog = modal('SMS delivery details',
      '<p><b>' + esc(message.title) + '</b><br><span class="mu small">' + fmt(message.createdAt) + '</span></p>' +
      (message.note ? '<div class="banner warn"><p>' + esc(message.note) + '</p></div>' : '') +
      '<div class="bar"><button type="button" class="btn ghost sm" id="retrySms" data-busy="Queueing...">Retry failed / waiting</button>' +
      '<button type="button" class="btn ghost sm" id="checkSms">Check provider status</button></div>' +
      table([
        ['Recipient', (r) => esc(r.name || 'Parent') + '<br><span class="mu small">' + esc(r.phone) + '</span>'],
        ['Batch', (r) => r.batch],
        ['Status', (r) => r.status === 'sent' ? '<span class="tag ok">sent</span>' : r.status === 'failed' ? '<span class="tag no">failed</span>' : '<span class="tag">pending</span>'],
        ['Cost', (r) => esc(naira(r.cost))],
        ['Sent at', (r) => fmt(r.sentAt)],
        ['Error', (r) => esc(r.error || '—')],
      ], data.recipients, 'No recipients were found.'));
    dialog.el.addEventListener('click', safe(async (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.id === 'retrySms') {
        const result = await post('/sms/messages/' + encodeURIComponent(id) + '/retry', {});
        toast(result.running ? 'SMS sending is already running.' : 'Retry started.');
        await loadHistory();
      } else if (button.id === 'checkSms') {
        const result = await get('/sms/messages/' + encodeURIComponent(id) + '/status');
        toast(result.batches.length ? result.batches.map((b) => b.ref + ': ' + b.status).join(' · ') : 'No provider batch references are available yet.');
      }
    }));
  }

  async function sendMessage() {
    const input = inputData();
    if (!account?.configured) throw new Error('SMS is not configured on the backend.');
    if (!input.message) throw new Error('Write the SMS message first.');
    const estimate = await post('/sms/estimate', input);
    if (estimate.recipients < 1) throw new Error('No valid recipients were found.');
    const sure = await confirmBox('Send ' + estimate.pages + ' SMS page(s) to ' + estimate.recipients +
      ' recipient(s)? Estimated cost: ' + naira(estimate.cost) + '. This may charge the TextFlow wallet.');
    if (!sure) return;
    const result = await post('/sms/send', input);
    toast(result.queued + ' SMS message(s) queued for delivery.');
    $('#smsMessage').value = '';
    $('#smsNumbers').value = '';
    await Promise.all([loadHistory(), loadAccount()]);
    requestEstimate();
  }

  function openTestSms() {
    modal('Send a test SMS',
      '<p class="mu small">This sends one real SMS and may deduct the provider charge from the wallet.</p>' +
      '<label>Mobile number<input name="phone" type="tel" placeholder="08031234567" required></label>',
      async (data) => {
        const result = await post('/sms/test', { phone: data.phone });
        toast('Test SMS sent to ' + result.sentTo + '.');
        await loadAccount();
      }, { ok: 'Send test SMS' });
  }

  $('#smsTarget').onchange = updateTargetFields;
  $('#smsMessage').oninput = requestEstimate;
  $('#smsNumbers').oninput = requestEstimate;
  $('#smsLevel').onchange = requestEstimate;
  $('#smsClass').onchange = requestEstimate;

  main.onclick = safe(async (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.id === 'refresh') {
      await Promise.all([loadAccount(), loadHistory()]);
    } else if (button.id === 'testSms') {
      openTestSms();
    } else if (button.id === 'sendSms') {
      await sendMessage();
    } else if (button.dataset.details) {
      await openDetails(button.dataset.details);
    } else if (button.dataset.p) {
      page = Number(button.dataset.p);
      await loadHistory();
    }
  });

  classes = (await get('/classes')).data;
  $('#smsClass').innerHTML = '<option value="">Select class</option>' + classOptions();
  updateTargetFields();
  await Promise.all([loadAccount(), loadHistory()]);
});
