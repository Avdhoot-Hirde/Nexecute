import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../Store/AuthStore';
import { IDE_LANGUAGES, useIdeStore } from '../Store/IdeStore';
import { readProfilePhoto } from '../utils/profilePhoto';

const profileFields = user => ({
  displayName: user?.displayName || '',
  bio: user?.bio || '',
  location: user?.location || '',
  website: user?.website || '',
});
const dateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function Profile() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = useAuthStore(state => state.user);
  const loadUser = useAuthStore(state => state.loadUser);
  const updateProfile = useAuthStore(state => state.updateProfile);
  const { history, historyLoading, loadHistory } = useIdeStore();
  const [editingLocally, setEditingLocally] = useState(false);
  const editing = editingLocally || location.hash === '#edit';
  const [draft, setDraft] = useState(null);
  const form = draft || profileFields(user);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [photoSaving, setPhotoSaving] = useState(false);
  const [photoError, setPhotoError] = useState('');

  const [today] = useState(() => new Date());
  useEffect(() => {
    loadUser().catch(() => {});
    loadHistory();
  }, [loadHistory, loadUser]);

  const activity = useMemo(() => {
    const counts = new Map();
    history.forEach(item => {
      const key = dateKey(item.createdAt ? new Date(item.createdAt) : today);
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const days = Array.from({ length: 182 }, (_, index) => {
      const day = new Date(today);
      day.setDate(today.getDate() - (181 - index));
      return { key: dateKey(day), label: day.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), count: counts.get(dateKey(day)) || 0 };
    });
    return { days, activeDays: counts.size };
  }, [history, today]);

  const languages = [...new Set(history.map(item => item.language).filter(Boolean))];
  const displayName = user?.displayName || user?.userName || user?.username || user?.gitHubUsername || 'Nexecute member';
  const initials = displayName.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();

  async function handleSave(event) {
    event.preventDefault();
    setSaving(true); setError(''); setSaved(false);
    try {
      await updateProfile(form);
      setDraft(null); setEditingLocally(false); setSaved(true);
      navigate(location.pathname, { replace: true });
    } catch (saveError) {
      setError(saveError.message || 'Could not save your profile.');
    } finally { setSaving(false); }
  }

  async function handlePhotoChange(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoSaving(true); setPhotoError('');
    try {
      const avatarUrl = await readProfilePhoto(file);
      await updateProfile({ avatarUrl });
    } catch (uploadError) {
      setPhotoError(uploadError.message || 'Could not update profile photo.');
    } finally { setPhotoSaving(false); }
  }

  function cancelEdit() {
    setDraft(null); setEditingLocally(false); setError('');
    navigate(location.pathname, { replace: true });
  }

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 pb-16 pt-28 text-slate-100 sm:px-6">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-xs font-semibold uppercase tracking-[0.22em] text-violet-300">Your developer space</p><h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Profile</h1></div>
        {!editing && <button type="button" onClick={() => setEditingLocally(true)} className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-slate-200 transition hover:border-violet-300/40 hover:bg-violet-400/10">Edit profile</button>}
      </div>

      <section className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="space-y-5">
          <article className="overflow-hidden rounded-3xl border border-white/10 bg-[#0b0e20]/85 shadow-xl shadow-black/20">
            <div className="h-32 bg-[radial-gradient(ellipse_at_15%_20%,rgba(139,92,246,.42),transparent_42%),radial-gradient(ellipse_at_80%_70%,rgba(34,211,238,.23),transparent_44%),linear-gradient(120deg,#15152e,#0c1022)]" />
            <div className="px-5 pb-6 sm:px-7">
              <div className="-mt-10 flex flex-wrap items-end justify-between gap-4">
                <div className="relative grid h-20 w-20 place-items-center rounded-2xl border-4 border-[#0b0e20] bg-gradient-to-br from-violet-500 to-cyan-400 text-2xl font-bold text-white shadow-lg">
                  {user?.avatarUrl || user?.gitHubAvatarUrl ? <img src={user.avatarUrl || user.gitHubAvatarUrl} alt={`${displayName}'s profile`} className="h-full w-full rounded-2xl object-cover" /> : initials || 'N'}
                  <label title="Add or change profile photo" className="absolute -bottom-2 -right-2 grid h-8 w-8 cursor-pointer place-items-center rounded-full border-2 border-[#0b0e20] bg-violet-500 text-sm text-white shadow-lg hover:bg-violet-400">
                    {photoSaving ? '…' : '＋'}<input type="file" accept="image/*" onChange={handlePhotoChange} disabled={photoSaving} className="sr-only" />
                  </label>
                </div>
                <span className="mb-1 rounded-full border border-emerald-300/15 bg-emerald-300/5 px-3 py-1 text-xs text-emerald-200">Nexecute member</span>
              </div>
              {photoError && <p role="alert" className="mt-3 text-sm text-rose-300">{photoError}</p>}
              <h2 className="mt-4 text-2xl font-semibold">{displayName}</h2>
              <p className="mt-1 text-sm text-slate-400">@{user?.userName || user?.username || user?.gitHubUsername || 'developer'}</p>
              <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm leading-6 text-slate-300">{user?.bio || 'Add a short introduction to tell the community what you are building.'}</p>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-400">
                {user?.location && <span>⌖ {user.location}</span>}
                {user?.website && <a href={user.website} target="_blank" rel="noreferrer" className="text-cyan-300 hover:text-cyan-200">↗ {user.website.replace(/^https?:\/\//, '')}</a>}
                {user?.createdAt && <span>Joined {new Date(user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span>}
              </div>
            </div>
          </article>

          {editing ? <section id="edit" className="rounded-3xl border border-violet-300/20 bg-[#0b0e20]/90 p-5 sm:p-7">
            <div className="mb-6"><h2 className="text-lg font-semibold">Edit your profile</h2><p className="mt-1 text-sm text-slate-400">Share a little about yourself with the Nexecute community.</p></div>
            <form onSubmit={handleSave} className="space-y-4">
              <label className="block text-sm text-slate-300">Display name
                <input maxLength={80} value={form.displayName} onChange={event => setDraft({ ...form, displayName: event.target.value })} placeholder={user?.userName || 'Your name'} className="mt-2 w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none transition placeholder:text-slate-600 focus:border-violet-300/50" />
              </label>
              <label className="block text-sm text-slate-300">About
                <textarea maxLength={300} rows={4} value={form.bio} onChange={event => setDraft({ ...form, bio: event.target.value })} placeholder="What are you learning or building?" className="mt-2 w-full resize-y rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none transition placeholder:text-slate-600 focus:border-violet-300/50" />
                <span className="mt-1 block text-right text-xs text-slate-500">{form.bio.length}/300</span>
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-sm text-slate-300">Location<input maxLength={100} value={form.location} onChange={event => setDraft({ ...form, location: event.target.value })} placeholder="City, country" className="mt-2 w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none placeholder:text-slate-600 focus:border-violet-300/50" /></label>
                <label className="block text-sm text-slate-300">Website<input maxLength={200} type="url" value={form.website} onChange={event => setDraft({ ...form, website: event.target.value })} placeholder="https://example.com" className="mt-2 w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white outline-none placeholder:text-slate-600 focus:border-violet-300/50" /></label>
              </div>
              {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/5 p-3 text-sm text-rose-300">{error}</p>}
              <div className="flex flex-wrap gap-3 pt-2"><button disabled={saving} className="rounded-xl bg-violet-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-400 disabled:opacity-50">{saving ? 'Saving…' : 'Save changes'}</button><button type="button" onClick={cancelEdit} className="rounded-xl border border-white/10 px-5 py-2.5 text-sm text-slate-300 hover:bg-white/5">Cancel</button></div>
            </form>
          </section> : <>
            {saved && <p role="status" className="rounded-xl border border-emerald-300/20 bg-emerald-300/5 px-4 py-3 text-sm text-emerald-200">Profile updated.</p>}
            <section className="rounded-3xl border border-white/10 bg-[#0b0e20]/85 p-5 sm:p-7">
              <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-semibold">Practice activity</h2><p className="mt-1 text-sm text-slate-400">Your saved coding sessions over the last six months.</p></div><span className="text-xs text-slate-500">{history.length} saved sessions</span></div>
              <div className="mt-6 overflow-x-auto pb-2"><div className="grid min-w-[620px] grid-flow-col grid-rows-7 gap-1" aria-label="Coding activity over the last six months">
                {activity.days.map(day => <span key={day.key} title={`${day.label}: ${day.count} saved ${day.count === 1 ? 'session' : 'sessions'}`} className={`h-3.5 w-3.5 rounded-[4px] ${day.count === 0 ? 'bg-white/[0.06]' : day.count < 3 ? 'bg-violet-900' : day.count < 6 ? 'bg-violet-600' : 'bg-cyan-300'}`} />)}
              </div></div>
              <div className="mt-3 flex items-center justify-end gap-2 text-[11px] text-slate-500">Less <i className="h-3 w-3 rounded-[3px] bg-white/[0.06]"/><i className="h-3 w-3 rounded-[3px] bg-violet-900"/><i className="h-3 w-3 rounded-[3px] bg-violet-600"/><i className="h-3 w-3 rounded-[3px] bg-cyan-300"/> More</div>
            </section>
          </>}
        </div>

        <aside className="space-y-5">
          <section className="rounded-3xl border border-white/10 bg-[#0b0e20]/85 p-5"><h2 className="text-sm font-semibold text-slate-200">Coding stats</h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4"><p className="text-2xl font-semibold text-violet-200">{history.length}</p><p className="mt-1 text-xs text-slate-500">Saved sessions</p></div>
              <div className="rounded-2xl border border-white/[0.06] bg-white/[0.025] p-4"><p className="text-2xl font-semibold text-cyan-200">{activity.activeDays}</p><p className="mt-1 text-xs text-slate-500">Active days</p></div>
            </div>
            <div className="mt-5 border-t border-white/[0.07] pt-4"><p className="text-xs font-medium uppercase tracking-wider text-slate-500">Languages practiced</p><div className="mt-3 flex flex-wrap gap-2">{languages.length ? languages.map(language => <span key={language} className="rounded-full border border-violet-300/15 bg-violet-300/5 px-2.5 py-1 text-xs text-violet-200">{IDE_LANGUAGES.find(item => item.value === language)?.label || language}</span>) : <span className="text-sm text-slate-500">Run code in the IDE to get started.</span>}</div></div>
          </section>
          <section className="rounded-3xl border border-white/10 bg-[#0b0e20]/85 p-5"><h2 className="text-sm font-semibold text-slate-200">Quick links</h2><div className="mt-3 grid gap-2"><Link to="/history" className="rounded-xl px-3 py-2.5 text-sm text-slate-300 hover:bg-white/5">Code history <span className="float-right text-slate-600">→</span></Link><Link to="/ide" className="rounded-xl px-3 py-2.5 text-sm text-slate-300 hover:bg-white/5">Open IDE <span className="float-right text-slate-600">→</span></Link></div></section>
          {history.length > 0 && <section className="rounded-3xl border border-white/10 bg-[#0b0e20]/85 p-5"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-200">Recent practice</h2><Link to="/history" className="text-xs text-violet-300 hover:text-violet-200">See all</Link></div><div className="mt-3 space-y-3">{history.slice(0, 3).map(item => <div key={item.id} className="border-t border-white/[0.06] pt-3"><p className="truncate text-sm text-slate-300">{item.fileName || 'Saved code'}</p><p className="mt-1 text-xs text-slate-500">{IDE_LANGUAGES.find(language => language.value === item.language)?.label || item.language} · {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'Earlier'}</p></div>)}</div>{historyLoading && <p className="mt-3 text-xs text-slate-500">Updating activity…</p>}</section>}
        </aside>
      </section>
    </main>
  );
}

export default Profile;
