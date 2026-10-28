import { boot } from './app.js';
import { get, post, patch, del } from './api.js';
import { esc, $, fmtD, modal, confirmBox, toast, field, table, safe } from './utils.js';
import { ic } from './icons.js';


boot('admins', ['admin'], async (main, user) => {
  let admins = [];

  main.innerHTML = `
    <div class="bar">
      <h2>Administrators</h2>
      <span class="sp"></span>
      <button class="btn" id="add" data-ic="userplus">Add admin</button>
    </div>
    <p class="mu small">Administrators have full access to every part of SmartSchool. Only add people you trust.</p>
    <div id="list"></div>`;


  function draw() {
    $('#list').innerHTML = table(
      [
        ['Name', (a) => esc(a.name)],
        ['Email', (a) => esc(a.email)],
        ['Phone', (a) => esc(a.phone || '-')],
        ['Status', (a) => `<span class="tag ${a.status === 'active' ? 'ok' : 'no'}">${esc(a.status)}</span>`],
        ['Added', (a) => fmtD(a.createdAt)],
        ['Actions', (a) => a.id === user.id
          ? '<span class="tag">You</span>'
          : `<button class="btn ghost sm" data-a="s" data-id="${a.id}">${a.status === 'active' ? 'Disable' : 'Enable'}</button>
             <button class="btn dn sm" data-a="d" data-id="${a.id}" data-ic="trash" data-iconly>Delete</button>`],
      ],
      admins,
      'No administrators found.'
    );
  }

  const load = safe(async () => {
    admins = (await get('/admins')).data;
    draw();
  });


  function openAddForm() {
    modal(
      'Add administrator',
      field('Full name', 'name') +
        field('Email', 'email', '', 'email') +
        field('Phone', 'phone', '', 'tel') +
        field('Password (at least 8 characters)', 'password', '', 'password'),
      async (data) => {
        await post('/admins', data);
        toast('Administrator added.');
        load();
      }
    );
  }


  main.onclick = async (event) => {
    const button = event.target.closest('button[data-a]');

    if (!button) return;

    const admin = admins.find((a) => a.id === button.dataset.id);

    if (!admin) return;

    if (button.dataset.a === 's') {
      await safe(async () => {
        await patch(`/admins/${admin.id}/status`, { status: admin.status === 'active' ? 'disabled' : 'active' });
        load();
      })();
    }

    if (button.dataset.a === 'd') {
      const sure = await confirmBox(`Remove ${admin.name} as an administrator? Their account will be deleted.`);

      if (sure) {
        await safe(async () => {
          await del('/admins/' + admin.id);
          toast('Administrator removed.');
          load();
        })();
      }
    }
  };


  $('#add').onclick = openAddForm;

  if (new URLSearchParams(location.search).get('add')) openAddForm();

  load();
});
