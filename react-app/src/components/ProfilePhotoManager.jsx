import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Trash2 } from 'lucide-react';
import { del, get, post } from '../../../js/api.js';
import { parentApi } from '../services/parentApi.js';

function initials(name = '') {
  const parts = String(name).trim().split(/\\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || '?').slice(0, 2)).toUpperCase();
}

async function makeProfileJpeg(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('Choose an image file.');
  if (file.size > 12 * 1024 * 1024) throw new Error('Choose an image smaller than 12 MB.');
  const image = await new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const value = new Image();
    value.onload = () => { URL.revokeObjectURL(url); resolve(value); };
    value.onerror = () => { URL.revokeObjectURL(url); reject(new Error('This image could not be opened.')); };
    value.src = url;
  });
  const side = Math.min(image.width, image.height);
  const sx = (image.width - side) / 2;
  const sy = (image.height - side) / 2;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser cannot process this image.');
  context.drawImage(image, sx, sy, side, side, 0, 0, 256, 256);
  let blob = null;
  for (const quality of [0.86, 0.78, 0.68, 0.58, 0.48, 0.38]) {
    blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= 100 * 1024) break;
  }
  if (!blob || blob.size > 100 * 1024) throw new Error('The cropped picture is still larger than 100 KB. Choose another image.');
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not prepare the profile picture.'));
    reader.readAsDataURL(blob);
  });
}

export default function ProfilePhotoManager({
  person = {}, role = 'self', parentSchoolId = '', parentUploadAllowed = true,
  title = 'Profile picture', onChanged,
}) {
  const [photo, setPhoto] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const fileRef = useRef(null);
  const isParent = Boolean(parentSchoolId);
  const endpoint = role === 'self' ? '/profile-photos/me' : '/profile-photos/' + role + '/' + person.id;

  useEffect(() => {
    let active = true;
    setPhoto('');
    setError('');
    setNotice('');
    const load = isParent
      ? parentApi.getProfilePhoto(parentSchoolId)
      : get(endpoint);
    load.then(result => { if (active) setPhoto(result.dataUrl || ''); })
      .catch(() => { if (active) setPhoto(''); });
    return () => { active = false; };
  }, [endpoint, isParent, parentSchoolId]);

  async function upload(file) {
    if (!file) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const dataUrl = await makeProfileJpeg(file);
      const result = isParent
        ? await parentApi.uploadProfilePhoto(parentSchoolId, dataUrl)
        : await post(endpoint, { dataUrl });
      setPhoto(result.dataUrl || dataUrl);
      setNotice('Profile picture saved.');
      onChanged?.();
    } catch (err) {
      setError(err.message || 'Could not save the profile picture.');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setBusy(true); setError(''); setNotice('');
    try {
      if (isParent) await parentApi.removeProfilePhoto(parentSchoolId);
      else await del(endpoint);
      setPhoto('');
      setNotice('Profile picture removed.');
      onChanged?.();
    } catch (err) {
      setError(err.message || 'Could not remove the profile picture.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="rounded-xl border border-slate-200 bg-white p-4">
    <div className="flex flex-wrap items-center gap-4">
      <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-blue-50 font-bold text-xl text-blue-800">
        {photo ? <img src={photo} alt={person.name ? person.name + ' profile preview' : 'Profile preview'} className="h-full w-full object-cover" /> : initials(person.name)}
      </div>
      <div className="min-w-0 flex-1">
        <h3 className="font-semibold text-slate-900">{title}</h3>
        <p className="mt-1 text-xs leading-5 text-slate-500">Optional · Square crop · 256 × 256 · JPEG · Maximum 100 KB.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy || (isParent && !parentUploadAllowed)} onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><ImagePlus size={14}/>{busy ? 'Saving…' : photo ? 'Change picture' : 'Upload picture'}</button>
          {photo && <button type="button" disabled={busy} onClick={remove} className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 disabled:opacity-50"><Trash2 size={14}/>Remove</button>}
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={event => { upload(event.target.files?.[0]); event.target.value = ''; }} />
        </div>
        {isParent && !parentUploadAllowed && <p className="mt-2 text-xs text-slate-500">This school has disabled parent profile picture uploads.</p>}
      </div>
    </div>
    {error && <p role="alert" className="mt-3 text-xs text-red-700">{error}</p>}
    {notice && <p role="status" className="mt-3 text-xs text-emerald-700">{notice}</p>}
  </section>;
}
