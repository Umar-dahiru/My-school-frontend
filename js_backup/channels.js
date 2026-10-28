/**
 * Step 1 of a new announcement: who is it for, and how should it reach them?
 * Shows each way of sending (email and SMS) with what the school has set up,
 * and how many people it would reach.
 */
import { get } from './api.js';
import { esc, $, modal, select, field } from './utils.js';

export const AUDIENCES = [
  ['staff', 'All staff (admins and teachers)'],
  ['teachers', 'Teachers only'],
  ['admins', 'Admins only'],
  ['parents_all', 'All parents'],
  ['parents_level', 'Parents of one level'],
  ['parents_class', 'Parents of one class'],
];

export const LEVELS = ['Nursery', 'Primary', 'JSS', 'SSS'];

export const isParents = (audience) => audience.startsWith('parents_');

export const naira = (amount) => {
  const value = Number(amount);

  return `\u20A6${value.toLocaleString('en-NG', { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 })}`;
};

/** What the server has set up (email provider, SMS balance ...). null if it could not be read. */
export async function loadChannelInfo() {
  try {
    return await get('/announcements/channels');
  } catch {
    return null;
  }
}


function emailNote(info) {
  if (!info) return 'Could not check the email settings.';
  if (!info.email?.configured) return 'Not set up yet (see .env)';

  const provider = info.email.provider === 'brevo' ? 'Brevo' : 'Gmail';
  const left = info.email.left == null ? '' : ` \u00B7 ${info.email.left} left today`;

  return `${provider}${left}`;
}

function smsNote(info) {
  if (!info) return 'Could not check the SMS settings.';
  if (!info.sms?.configured) return 'Not set up yet (add the TextFlow token in .env)';

  return `TextFlow \u00B7 sender name "${info.sms.senderId}" \u00B7 wallet and account on the SMS page`;
}


/**
 * Ask who and how. Resolves with
 *   { audience, level, classId, channels: { email, sms }, preview }
 * or null when the window is closed.
 */
export function chooseChannels({ classes, info, previous = null }) {
  return new Promise((resolve) => {
    let finished = false;
    let preview = previous?.preview || null;

    const finish = (value) => {
      if (!finished) {
        finished = true;
        resolve(value);
      }
    };

    const emailOk = Boolean(info?.email?.configured);
    const smsOk = Boolean(info?.sms?.configured);

    const card = (key, title, note, disabled, checked) => `
      <label class="chan${disabled ? ' off' : ''}" data-chan="${key}">
        <input type="checkbox" name="ch_${key}"${checked ? ' checked' : ''}${disabled ? ' disabled' : ''}>
        <span class="chan-body">
          <b>${title}</b>
          <span class="mu small" data-role="note">${esc(note)}</span>
          <span class="small" data-role="count"></span>
        </span>
      </label>`;

    const body = `
      <div>
        <p class="mu small" style="margin-top:0">Choose who should get it and how. Everything is also kept on the Announcements page.</p>

        ${select('Who is it for?', 'audience', AUDIENCES, previous?.audience || 'parents_all')}
        <div id="levelBox" style="display:none">${select('Level', 'level', LEVELS.map((l) => [l, l]), previous?.level || 'Nursery')}</div>
        <div id="classBox" style="display:none">${select('Class', 'classId', classes.map((c) => [c.id, c.name]), previous?.classId || '')}</div>

        <div class="msg-label" style="margin-top:6px">How should they get it?</div>
        <div class="chans">
          <div class="chan locked">
            <span class="chan-body"><b>In the app</b><span class="mu small" data-role="appnote"></span></span>
          </div>
          ${card('email', 'Email', emailNote(info), !emailOk, previous ? previous.channels.email : emailOk)}
          ${card('sms', 'SMS', smsNote(info), !smsOk, previous ? previous.channels.sms : false)}
        </div>
        <p class="mu small" id="chanHint" style="margin:8px 0 0"></p>
      </div>`;

    const dialog = modal(
      'New announcement',
      body,
      async (data) => {
        const audience = data.audience;
        const channels = { email: data.ch_email === 'on', sms: data.ch_sms === 'on' };

        if (isParents(audience) && !channels.email && !channels.sms) {
          throw new Error('Choose at least one way to reach the parents: email or SMS.');
        }

        if (!isParents(audience)) {
          channels.sms = false;
        }

        finish({
          audience,
          level: audience === 'parents_level' ? data.level : null,
          classId: audience === 'parents_class' ? data.classId : null,
          channels,
          preview,
        });
      },
      { ok: 'Continue', onClose: () => finish(null) }
    );

    const root = dialog.el;
    const audienceSelect = root.querySelector('[name=audience]');

    // ----- keep the cards in step with the audience, and show counts -----
    const count = async () => {
      const audience = audienceSelect.value;
      const parents = isParents(audience);

      $('#levelBox', root).style.display = audience === 'parents_level' ? 'block' : 'none';
      $('#classBox', root).style.display = audience === 'parents_class' ? 'block' : 'none';

      $('[data-role=appnote]', root).textContent = parents
        ? 'Saved on this page. Parents have no logins, so they are reached by the ways below.'
        : 'Staff see it on their Announcements page.';

      {
        const chan = root.querySelector('[data-chan=sms]');
        const box = chan.querySelector('input');
        const disabled = !parents || !smsOk;

        box.disabled = disabled;
        chan.classList.toggle('off', disabled);

        if (disabled) box.checked = false;

        chan.querySelector('[data-role=note]').textContent = parents ? smsNote(info) : 'Parents only';
      }

      for (const key of ['email', 'sms']) root.querySelector(`[data-chan=${key}] [data-role=count]`).textContent = '';

      const params = { audience };

      if (audience === 'parents_level') params.level = root.querySelector('[name=level]').value;
      if (audience === 'parents_class') params.classId = root.querySelector('[name=classId]').value;

      if ((audience === 'parents_class' && !params.classId) || (audience === 'parents_level' && !params.level)) return;

      try {
        const result = await get('/announcements/preview', params);

        preview = result;

        const who = parents ? 'parent(s)' : 'staff member(s)';

        root.querySelector('[data-chan=email] [data-role=count]').textContent =
          `${result.withEmail} of ${result.people} ${who} have an email address`;

        if (parents) {
          root.querySelector('[data-chan=sms] [data-role=count]').textContent =
            `${result.withPhone} of ${result.people} ${who} have a mobile number`;
        }
      } catch {
        preview = null;
      }
    };

    root.addEventListener('change', (event) => {
      if (['audience', 'level', 'classId'].includes(event.target.name)) count();
    });

    count();
  });
}
