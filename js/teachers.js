import { boot } from './app.js';
import { get, post, put, patch, del } from './api.js';
import {
  esc, $, fmtD, modal, confirmBox, toast, field, select, table, pager, dl, uniq, debounce, safe,
} from './utils.js';


// ---------- Add / edit form ----------
function teacherForm(teacher) {
  return (
    field('Full name', 'name', teacher.name) +
    field('Email', 'email', teacher.email, 'email') +
    field('Phone', 'phone', teacher.phone, 'tel') +
    select('Gender', 'gender', [['Male', 'Male'], ['Female', 'Female']], teacher.gender) +
    field('Qualification', 'qualification', teacher.qualification) +
    field('Employment date', 'employmentDate', teacher.employmentDate, 'date') +
    select('Account status', 'status', [['active', 'Active'], ['disabled', 'Disabled']], teacher.status || 'active') +
    (teacher.id ? '' : field('Initial password (at least 8, optional)', 'password', '', 'password'))
  );
}


// Show up to three names, then "+N".
function chips(list) {
  const names = uniq(list);

  if (names.length === 0) return '-';

  const shown = esc(names.slice(0, 3).join(', '));

  return names.length > 3 ? `${shown} <span class="tag">+${names.length - 3}</span>` : shown;
}


boot('teachers', ['admin'], async (main) => {
  const state = { q: '', status: '', page: 1 };
  const PAGE_SIZE = 15;
  let teachers = [];

  main.innerHTML = `
    <div class="bar">
      <h2>Teachers</h2>
      <span class="sp"></span>
      <button class="btn" id="add" data-ic="plus">Add teacher</button>
    </div>

    <div class="filters">
      <input id="q" placeholder="Search name or email" aria-label="Search">
      <select id="st" aria-label="Status">
        <option value="">All statuses</option>
        <option value="active">Active</option>
        <option value="disabled">Disabled</option>
      </select>
    </div>

    <div id="t"></div>`;


  // ---------- List ----------
  function draw() {
    const rows = teachers.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);

    $('#t').innerHTML =
      table(
        [
          ['Name', (t) => esc(t.name)],
          ['Email', (t) => esc(t.email)],
          ['Phone', (t) => esc(t.phone)],
          ['Classes', (t) => chips(t.classes)],
          ['Subjects', (t) => chips(t.subjects)],
          ['Status', (t) => `<span class="tag ${t.status === 'active' ? 'ok' : 'no'}">${esc(t.status)}</span>`],
          ['Actions', (t) => `
            <button class="btn ghost sm" data-a="v" data-id="${t.id}" data-ic="eye" data-iconly>View</button>
            <button class="btn ghost sm" data-a="e" data-id="${t.id}" data-ic="edit" data-iconly>Edit</button>
            <button class="btn ghost sm" data-a="r" data-id="${t.id}" data-ic="key" data-iconly aria-label="Reset password for ${esc(t.name)}">Reset password</button>
            <button class="btn ghost sm" data-a="s" data-id="${t.id}" aria-label="${t.status === 'active' ? 'Disable' : 'Enable'} ${esc(t.name)}">${t.status === 'active' ? 'Disable' : 'Enable'}</button>
            <button class="btn dn sm" data-a="d" data-id="${t.id}" data-ic="trash" data-iconly>Delete</button>`],
        ],
        rows,
        'No teachers match your search.'
      ) + pager(teachers.length, state.page, PAGE_SIZE);
  }

  const load = safe(async () => {
    teachers = (await get('/teachers', { q: state.q, status: state.status })).data;
    draw();
  });

  $('#q').oninput = debounce((event) => {
    state.q = event.target.value;
    state.page = 1;
    load();
  });

  $('#st').onchange = (event) => {
    state.status = event.target.value;
    state.page = 1;
    load();
  };


  // ---------- Add / edit ----------
  function openForm(teacher) {
    modal(
      teacher ? 'Edit teacher' : 'Add teacher',
      teacherForm(teacher || {}),
      async (data) => {
        if (teacher) {
          await put('/teachers/' + teacher.id, data);
        } else {
          if (!data.password) delete data.password;
          await post('/teachers', data);
        }

        toast(teacher ? 'Teacher saved.' : 'Teacher added.');
        load();
      }
    );
  }


  // ---------- Reset a teacher's password ----------
  function openResetPassword(teacher) {
    modal(
      `Reset password - ${teacher.name}`,
      field('New password (at least 8 characters)', 'password', '', 'password'),
      async (data) => {
        await post(`/teachers/${teacher.id}/reset-password`, { password: data.password });
        toast('Password reset. Tell the teacher their new password.');
      },
      { ok: 'Reset password' }
    );
  }


  // ---------- Assign classes and subjects ----------
  const openAssign = safe(async (teacher) => {
    if (teacher.status !== 'active') {
      return toast('Disabled teachers cannot receive assignments.', true);
    }

    const [classes, subjects] = await Promise.all([get('/classes'), get('/subjects', { status: 'active' })]);

    modal(
      'Assign classes and subjects - ' + teacher.name,
      '<p class="mu small">Hold Ctrl (or Cmd) to select several. Each selected class gets every selected subject that suits its level.</p>' +
        select('Classes', 'classIds', classes.data.map((c) => [c.id, c.name]), '', 'multiple size="9"') +
        select('Subjects', 'subjectIds', subjects.data.map((s) => [s.id, s.name]), '', 'multiple size="9"'),
      async (data) => {
        const result = await post('/assignments', {
          teacherId: teacher.id,
          classIds: [].concat(data.classIds || []),
          subjectIds: [].concat(data.subjectIds || []),
        });

        toast(`${result.added} added, ${result.skipped} skipped (duplicate or wrong level).`);
        load();
      },
      { ok: 'Assign' }
    );
  });


  // ---------- Profile ----------
  const openProfile = safe(async (id) => {
    const teacher = await get('/teachers/' + id);

    const profile = modal(
      'Teacher profile',
      dl({
        Name: esc(teacher.name),
        Email: esc(teacher.email),
        Phone: esc(teacher.phone),
        Gender: esc(teacher.gender || '-'),
        Qualification: esc(teacher.qualification),
        Employed: fmtD(teacher.employmentDate),
        Status: esc(teacher.status),
        'Assessments submitted': teacher.assessments.submitted,
      }) +
        `<div>
          <h4>Teaching assignments</h4>
          ${table(
            [
              ['Class', (a) => esc(a.className)],
              ['Subject', (a) => esc(a.subjectName)],
              ['Year', (a) => esc(a.academicYear)],
              ['', (a) => `<button type="button" class="btn dn sm" data-rm="${a.id}">Remove</button>`],
            ],
            teacher.assignments,
            'No assignments yet.'
          )}
          <p><button type="button" class="btn sm" data-as="1">Add assignments</button></p>
        </div>`
    );

    profile.el.onclick = safe(async (event) => {
      const button = event.target.closest('button');

      if (!button) return;

      if (button.dataset.rm) {
        await del('/assignments/' + button.dataset.rm);
        profile.close();
        openProfile(id);
        load();
      }

      if (button.dataset.as) {
        profile.close();
        openAssign(teacher);
      }
    });
  });


  // ---------- Row buttons ----------
  main.onclick = async (event) => {
    const button = event.target.closest('button');

    if (!button) return;

    if (button.dataset.p) {
      state.page = Number(button.dataset.p);
      return draw();
    }

    const teacher = teachers.find((t) => t.id === button.dataset.id);

    if (!teacher) return;

    switch (button.dataset.a) {
      case 'v':
        openProfile(teacher.id);
        break;

      case 'e':
        openForm(teacher);
        break;

      case 'r':
        openResetPassword(teacher);
        break;

      case 's':
        await safe(async () => {
          await patch(`/teachers/${teacher.id}/status`, {
            status: teacher.status === 'active' ? 'disabled' : 'active',
          });
          load();
        })();
        break;

      case 'd': {
        const sure = await confirmBox(
          `Delete ${teacher.name}? Their assignments and login will be removed. Past assessment scores are kept.`
        );

        if (sure) {
          await safe(async () => {
            await del('/teachers/' + teacher.id);
            toast('Teacher deleted.');
            load();
          })();
        }
        break;
      }
    }
  };

  $('#add').onclick = () => openForm();

  // "Add teacher" quick access from the dashboard
  if (new URLSearchParams(location.search).get('add')) openForm();

  load();
});
