import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, LockKeyhole, Trash2, UserRound } from 'lucide-react';
import { del, get, post } from '../../../js/api.js';

function readImage(file) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This image could not be opened.')); };
    image.src = url;
  });
}

export async function makePassportJpeg(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Choose an image file.');
  if (file.size > 12 * 1024 * 1024) throw new Error('Choose an image smaller than 12 MB.');
  const image = await readImage(file);
  const sourceRatio = image.width / image.height;
  const targetRatio = 3 / 4;
  let sx = 0, sy = 0, sw = image.width, sh = image.height;

  if (sourceRatio > targetRatio) {
    sw = image.height * targetRatio;
    sx = (image.width - sw) / 2;
  } else {
    sh = image.width / targetRatio;
    sy = (image.height - sh) / 2;
  }

  const canvas = document.createElement('canvas');
  canvas.width = 300;
  canvas.height = 400;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser cannot process this image.');
  context.drawImage(image, sx, sy, sw, sh, 0, 0, 300, 400);

  let blob = null;
  for (const quality of [0.82, 0.72, 0.62, 0.52, 0.42]) {
    blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= 200 * 1024) break;
  }
  if (!blob) throw new Error('The image could not be compressed.');
  if (blob.size > 200 * 1024) throw new Error('The compressed image is still too large. Choose another photo.');
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not prepare the photo for upload.'));
    reader.readAsDataURL(blob);
  });
}

export function StudentAvatar({ student, size = 'md', className = '', storageReady = true }) {
  const [photo, setPhoto] = useState('');
  const [failed, setFailed] = useState(false);
  const dimensions = size === 'sm' ? 'h-10 w-8' : 'h-24 w-[4.5rem]';
  useEffect(() => {
    let active = true;
    setPhoto('');
    setFailed(false);
    if (storageReady && student?.hasPhoto) {
      get('/students/' + student.id + '/photo')
        .then(result => { if (active) setPhoto(result.dataUrl || ''); })
        .catch(() => { if (active) setFailed(true); });
    }
    return () => { active = false; };
  }, [student?.id, student?.hasPhoto, student?.photoVersion, storageReady]);
  return <div className={`relative ${dimensions} shrink-0 overflow-hidden rounded-lg bg-slate-100 ${className}`}>
    {photo
      ? <img src={photo} alt={student?.name ? student.name + ' passport photo' : 'Student passport photo'} className="h-full w-full object-cover" />
      : <div className="flex h-full w-full items-center justify-center text-slate-400"><UserRound size={size === 'sm' ? 18 : 34}/></div>}
    {!student?.hasPhoto && <span className="sr-only">No photo</span>}
    {failed && <span className="sr-only">Photo unavailable</span>}
  </div>;
}

export default function StudentPhotoManager({ student, isAdmin = false, enabled = false, storageReady = true, upgradeMessage, onChanged }) {
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fileRef = useRef(null);
  const cameraRef = useRef(null);

  useEffect(() => {
    let active = true;
    setPhoto('');
    setError('');
    setNotice('');
    if (enabled && storageReady && student?.hasPhoto) {
      get('/students/' + student.id + '/photo')
        .then(result => { if (active) setPhoto(result.dataUrl || ''); })
        .catch(err => { if (active) setError(err.message || 'Could not load this photo.'); });
    }
    return () => { active = false; };
  }, [student?.id, student?.hasPhoto, student?.photoVersion, enabled, storageReady]);

  if (enabled && !storageReady) {
    if (!isAdmin) {
    return <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2">
      <div className="flex items-center gap-4">
        <div className="h-28 w-[5.25rem] overflow-hidden rounded-lg border border-slate-200 bg-white">
          {photo ? <img src={photo} alt={student.name + ' passport photo'} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-slate-400"><UserRound size={36}/></div>}
        </div>
        <div><h3 className="font-semibold text-slate-900">Student passport photo</h3>
          <p className="mt-1 text-sm text-slate-600">Teachers can view photos of students in their assigned classes.</p>
          <p className="mt-1 text-sm font-medium text-slate-700">Only a school administrator can add, change or remove this photo.</p>
        </div>
      </div>
    </section>;
  }

  return <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2">
      <div className="flex items-start gap-3">
        <span className="rounded-lg bg-white p-2 text-slate-600"><LockKeyhole size={18}/></span>
        <div><h3 className="font-semibold text-slate-900">Photo storage setup pending</h3>
          <p className="mt-1 text-sm leading-5 text-slate-600">Your school has access to this Tier 3 feature. Photo uploads will be enabled after the platform administrator connects private Cloudflare storage. No student enrolment is affected.</p>
        </div>
      </div>
    </section>;
  }

  if (!enabled) {
    return <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 sm:col-span-2">
      <div className="flex items-start gap-3">
        <span className="rounded-lg bg-white p-2 text-amber-700"><LockKeyhole size={18}/></span>
        <div><h3 className="font-semibold text-amber-900">Student passport photos are locked</h3>
          <p className="mt-1 text-sm leading-5 text-amber-800">{upgradeMessage || 'Student passport photos are available on Tier 3. Upgrade your school subscription to unlock this feature.'}</p>
        </div>
      </div>
    </section>;
  }

  async function upload(file) {
    if (!file) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const dataUrl = await makePassportJpeg(file);
      const result = await post('/students/' + student.id + '/photo', { dataUrl });
      setPhoto(result.dataUrl || dataUrl);
      setNotice('Passport photo saved.');
      onChanged?.();
    } catch (err) {
      setError(err.message || 'Could not save this photo.');
    } finally {
      setBusy(false);
    }
  }

  async function removePhoto() {
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await del('/students/' + student.id + '/photo');
      setPhoto('');
      if (result.warning) setError(result.warning);
      else setNotice('Passport photo removed.');
      onChanged?.();
    } catch (err) {
      setError(err.message || 'Could not remove this photo.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2">
    <div className="flex flex-wrap items-center gap-4">
      <div className="h-28 w-[5.25rem] overflow-hidden rounded-lg border border-slate-200 bg-white">
        {photo
          ? <img src={photo} alt={student.name + ' passport preview'} className="h-full w-full object-cover" />
          : <div className="flex h-full items-center justify-center text-slate-400"><UserRound size={36}/></div>}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold text-slate-900">Student passport photo</h3>
        <p className="mt-1 text-xs leading-5 text-slate-500">Optional · Cropped to 3:4 and compressed to 300 × 400 pixels before upload. JPEG only in storage.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><ImagePlus size={15}/>{busy ? 'Saving…' : photo ? 'Change photo' : 'Upload photo'}</button>
          <button type="button" disabled={busy} onClick={() => cameraRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50"><Camera size={15}/>Take photo</button>
          {photo && <button type="button" disabled={busy} onClick={removePhoto} className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"><Trash2 size={15}/>Remove</button>}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={event => { upload(event.target.files?.[0]); event.target.value = ''; }} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={event => { upload(event.target.files?.[0]); event.target.value = ''; }} />
        </div>
      </div>
    </div>
    {error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}
    {notice && <p role="status" className="mt-3 text-xs text-emerald-700">{notice}</p>}
  </section>;
}
