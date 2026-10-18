import { boot } from './app.js';
import { get, put } from './api.js';
import { esc, $, toast, safe, field, select } from './utils.js';
import { ic } from './icons.js';


// Shrink a chosen logo to at most 256 pixels so it stays small and fast.
function resizeLogo(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);

    image.onload = () => {
      const scale = Math.min(1, 256 / Math.max(image.width, image.height));
      const canvas = document.createElement('canvas');

      canvas.width = Math.round(image.width * scale);
      canvas.height = Math.round(image.height * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);

      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/png'));
    };

    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('That file could not be read as an image.'));
    };

    image.src = url;
  });
}


boot('settings', ['admin'], async (main) => {
  const [settings, brand] = await Promise.all([get('/settings'), get('/public/branding')]);

  // undefined = keep the current logo, '' = remove it, text = a new logo
  let logo;
  let currentLogo = brand.logo;

  main.innerHTML = `
    <div class="bar"><h2>School settings</h2></div>

    <div class="panel" style="margin-bottom:16px">
      <h3>${ic('school')} School profile</h3>

      <div class="logo-row">
        <div class="logo-preview" id="preview"></div>
        <div>
          <input type="file" id="logoFile" accept="image/png,image/jpeg">
          <p style="margin:8px 0 0">
            <button type="button" class="btn ghost sm" id="removeLogo">Remove logo</button>
          </p>
          <p class="mu small" style="margin:6px 0 0">PNG or JPEG. A square image looks best. It appears before the school name and on report cards.</p>
        </div>
      </div>

      <div class="settings-grid">
        <div class="full">${field('Full school name', 'schoolName', settings.schoolName)}</div>
        ${field('Short name (sidebar and login)', 'shortName', settings.shortName)}
        ${field('Principal', 'principal', settings.principal)}
        <div class="full">${field('Address', 'address', settings.address)}</div>
      </div>
    </div>

    <div class="panel" style="margin-bottom:16px">
      <h3>${ic('refresh')} Session and admission numbers</h3>

      <div class="settings-grid">
        ${field('Academic year', 'academicYear', settings.academicYear, 'text', 'placeholder="2026/2027"')}
        ${select('Current term', 'currentTerm', ['First Term', 'Second Term', 'Third Term'].map((t) => [t, t]), settings.currentTerm)}
        <div class="full">
          ${field('Admission number prefix', 'admissionPrefix', settings.admissionPrefix, 'text', 'placeholder="2026/2027/"')}
          <p class="mu small" style="margin:-6px 0 0">
            When adding a student you only type the number (for example 0001). With the prefix above, the
            admission number becomes <b id="example"></b>. Each admission number can be used only once.
          </p>
        </div>
      </div>
    </div>

    <button class="btn" id="save" data-ic="save" data-busy="Saving...">Save settings</button>`;


  const value = (name) => $(`[name=${name}]`).value.trim();

  function drawPreview() {
    $('#preview').innerHTML = currentLogo ? `<img src="${currentLogo}" alt="School logo">` : 'No logo';
  }

  function drawExample() {
    $('#example').textContent = `${value('admissionPrefix')}0001`;
  }

  drawPreview();
  drawExample();

  $('[name=admissionPrefix]').oninput = drawExample;

  $('#logoFile').onchange = safe(async (event) => {
    const file = event.target.files[0];

    if (!file) return;

    logo = await resizeLogo(file);
    currentLogo = logo;
    drawPreview();
  });

  $('#removeLogo').onclick = () => {
    logo = '';
    currentLogo = '';
    $('#logoFile').value = '';
    drawPreview();
  };

  $('#save').onclick = safe(async () => {
    const body = {
      schoolName: value('schoolName'),
      shortName: value('shortName'),
      address: value('address'),
      principal: value('principal'),
      academicYear: value('academicYear'),
      currentTerm: value('currentTerm'),
      admissionPrefix: value('admissionPrefix'),
    };

    if (logo !== undefined) body.logo = logo;

    await put('/settings', body);

    // Update the saved school name and logo, then reload so the sidebar changes.
    localStorage.setItem('ss_brand', JSON.stringify({
      schoolName: body.schoolName,
      shortName: body.shortName,
      logo: currentLogo,
    }));

    toast('Settings saved.');
    setTimeout(() => location.reload(), 700);
  });
});
