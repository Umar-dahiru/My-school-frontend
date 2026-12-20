import { useEffect, useState } from 'react';
import { get } from '../../../js/api.js';

function initials(name = '') {
  const parts = String(name).trim().split(/\\s+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] || '?').slice(0, 2)).toUpperCase();
}

export default function ProfileAvatar({ person, role = 'self', size = 'md', className = '' }) {
  const [photo, setPhoto] = useState('');
  const [failed, setFailed] = useState(false);
  const dimensions = size === 'sm' ? 'h-8 w-8 text-xs' : size === 'lg' ? 'h-20 w-20 text-xl' : 'h-11 w-11 text-sm';

  useEffect(() => {
    let active = true;
    setPhoto('');
    setFailed(false);
    if (!person?.id || (role !== 'self' && !person.hasProfilePhoto)) return undefined;
    const endpoint = role === 'self' ? '/profile-photos/me' : '/profile-photos/' + role + '/' + person.id;
    get(endpoint).then(result => {
      if (active) setPhoto(result.dataUrl || '');
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => { active = false; };
  }, [person?.id, person?.hasProfilePhoto, role]);

  return <span className={dimensions + ' inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-100 font-bold text-blue-800 ring-1 ring-slate-200 ' + className}>
    {photo ? <img src={photo} alt={person?.name ? person.name + ' profile picture' : 'Profile picture'} className="h-full w-full object-cover" onError={() => setPhoto('')} /> : initials(person?.name)}
    {failed && <span className="sr-only">Profile picture unavailable; initials shown.</span>}
  </span>;
}
