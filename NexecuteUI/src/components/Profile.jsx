import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../Store/AuthStore';
import { readProfilePhoto } from '../utils/profilePhoto';

function Profile() {
  const user = useAuthStore((state) => state.user);
  const updateProfile = useAuthStore((state) => state.updateProfile);
  const [open, setOpen] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoSaving, setPhotoSaving] = useState(false);
  const label = user?.displayName || user?.userName || user?.username || user?.email || 'Your profile';
  const initials = label.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoSaving(true); setPhotoError('');
    try {
      const avatarUrl = await readProfilePhoto(file);
      await updateProfile({ displayName: user?.displayName || '', bio: user?.bio || '', location: user?.location || '', website: user?.website || '', avatarUrl });
    } catch (error) {
      setPhotoError(error.message || 'Could not update profile photo.');
    } finally { setPhotoSaving(false); }
  }

  return (
    <div className="relative">
      <button type="button" aria-label="Open profile menu" aria-expanded={open} onClick={() => setOpen(value => !value)}
        className="grid h-10 w-10 place-items-center rounded-full border border-violet-300/30 bg-gradient-to-br from-violet-500/30 to-cyan-400/20 text-sm font-semibold text-violet-100 transition hover:border-violet-200/70">
        {user?.avatarUrl || user?.gitHubAvatarUrl ? <img src={user.avatarUrl || user.gitHubAvatarUrl} alt="" className="h-full w-full rounded-full object-cover" /> : initials || 'U'}
      </button>
      {open && <>
        <button type="button" aria-label="Close profile menu" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
        <div className="absolute right-0 z-50 mt-3 w-64 overflow-hidden rounded-2xl border border-white/10 bg-[#101326] p-2 shadow-2xl shadow-black/50">
          <div className="border-b border-white/8 px-3 py-3">
            <p className="truncate text-sm font-semibold text-white">{label}</p>
            <p className="mt-1 truncate text-xs text-slate-400">{user?.email || user?.gitHubUsername || 'Nexecute member'}</p>
          </div>
          <label className="mt-2 flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm text-slate-200 transition hover:bg-white/5 hover:text-white">
            <span>{photoSaving ? 'Saving photo…' : user?.avatarUrl || user?.gitHubAvatarUrl ? 'Change profile photo' : 'Add profile photo'}</span><span className="text-slate-500">＋</span>
            <input type="file" accept="image/*" onChange={handlePhotoChange} disabled={photoSaving} className="sr-only" />
          </label>
          {photoError && <p role="alert" className="px-3 pb-2 text-xs text-rose-300">{photoError}</p>}
          <Link to="/profile" onClick={() => setOpen(false)} className="mt-2 flex items-center justify-between rounded-xl px-3 py-2.5 text-sm text-slate-200 transition hover:bg-white/5 hover:text-white">
            <span>View profile</span><span className="text-slate-500">↗</span>
          </Link>
          <Link to="/profile#edit" onClick={() => setOpen(false)} className="flex items-center justify-between rounded-xl px-3 py-2.5 text-sm text-slate-200 transition hover:bg-white/5 hover:text-white">
            <span>Edit profile</span><span className="text-slate-500">⌘</span>
          </Link>
        </div>
      </>}
    </div>
  );
}

export default Profile
