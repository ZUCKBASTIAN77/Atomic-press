import { useState } from 'react';
import { Edit3, Lock, Mail, ShieldCheck, User, X } from 'lucide-react';
import { supabase } from '../supabaseClient';

function getErrorMessage(error) {
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }

  return error instanceof Error
    ? error.message
    : 'No se pudo completar la autenticación.';
}

export function AuthModal({ isOpen, onClose, onLoginSuccess }) {
  const [mode, setMode] = useState('login');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({
    username: '',
    email: '',
    password: '',
  });

  if (!isOpen) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    const email = form.email.trim();
    if (!email || isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage('');
    setNotice('');

    try {
      const { data, error } =
        mode === 'register'
          ? await supabase.auth.signUp({
              email,
              password: form.password,
              options: { data: { username: form.username.trim() } },
            })
          : await supabase.auth.signInWithPassword({
              email,
              password: form.password,
            });

      if (error) throw error;

      if (mode === 'register' && !data.session) {
        setNotice(
          'Cuenta creada. Confirma tu correo para poder iniciar sesión.',
        );
        setForm((previousForm) => ({ ...previousForm, password: '' }));
        return;
      }

      if (!data.user) {
        throw new Error('Supabase no devolvió un usuario autenticado.');
      }

      await onLoginSuccess(data.user);
      setForm({ username: '', email: '', password: '' });
      onClose();
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-title"
        className="w-full max-w-md border border-zinc-800 bg-[#121212] p-6"
      >
        <div className="mb-4 flex items-center justify-between border-b border-zinc-800 pb-3">
          <h2 id="auth-title" className="text-lg font-black uppercase">
            {mode === 'login'
              ? 'Acceder a Atomic Press'
              : 'Crear Cuenta Nueva'}
          </h2>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="cursor-pointer text-zinc-400 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <label className="block text-xs font-bold uppercase text-zinc-400">
              <span className="mb-1 block">Alias / Nombre de Jugador</span>
              <input
                type="text"
                required
                maxLength={40}
                placeholder="Ej. Valmont"
                value={form.username}
                onChange={(event) =>
                  setForm((previousForm) => ({
                    ...previousForm,
                    username: event.target.value,
                  }))
                }
                className="w-full border border-zinc-800 bg-black px-3 py-2 text-sm text-white focus:border-[#E50914] focus:outline-none"
              />
            </label>
          )}

          <label className="block text-xs font-bold uppercase text-zinc-400">
            <span className="mb-1 block">Correo Electrónico</span>
            <span className="relative block">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                type="email"
                required
                autoComplete="email"
                placeholder="tu@correo.com"
                value={form.email}
                onChange={(event) =>
                  setForm((previousForm) => ({
                    ...previousForm,
                    email: event.target.value,
                  }))
                }
                className="w-full border border-zinc-800 bg-black py-2 pl-9 pr-3 text-sm text-white focus:border-[#E50914] focus:outline-none"
              />
            </span>
          </label>

          <label className="block text-xs font-bold uppercase text-zinc-400">
            <span className="mb-1 block">Contraseña</span>
            <span className="relative block">
              <Lock className="absolute left-3 top-2.5 h-4 w-4 text-zinc-500" />
              <input
                type="password"
                required
                minLength={8}
                autoComplete={
                  mode === 'login' ? 'current-password' : 'new-password'
                }
                placeholder="••••••••"
                value={form.password}
                onChange={(event) =>
                  setForm((previousForm) => ({
                    ...previousForm,
                    password: event.target.value,
                  }))
                }
                className="w-full border border-zinc-800 bg-black py-2 pl-9 pr-3 text-sm text-white focus:border-[#E50914] focus:outline-none"
              />
            </span>
          </label>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full cursor-pointer bg-[#E50914] py-2.5 text-xs font-black uppercase tracking-wider text-white transition hover:bg-red-700"
          >
            {isSubmitting
              ? 'Conectando...'
              : mode === 'login'
                ? 'Entrar a la Plataforma'
                : 'Registrarme'}
          </button>
        </form>

        {errorMessage && (
          <p role="alert" className="mt-3 text-xs text-[#E50914]">
            {errorMessage}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-3 text-xs text-emerald-400">
            {notice}
          </p>
        )}

        <div className="mt-4 text-center text-xs text-zinc-400">
          {mode === 'login' ? (
            <>
              ¿No tienes cuenta?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMessage('');
                  setNotice('');
                }}
                className="cursor-pointer font-bold text-[#E50914] hover:underline"
              >
                Regístrate con tu correo
              </button>
            </>
          ) : (
            <>
              ¿Ya tienes cuenta?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMessage('');
                  setNotice('');
                }}
                className="cursor-pointer font-bold text-[#E50914] hover:underline"
              >
                Inicia sesión
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function ProfileSection({ currentUser, onUpdateUser, onLogout }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(currentUser);
  const [profileError, setProfileError] = useState('');

  const handleSave = async (event) => {
    event.preventDefault();
    setProfileError('');

    try {
      await onUpdateUser({
        ...draft,
        username: draft.username.trim(),
        bio: draft.bio.trim(),
      });
      setEditing(false);
    } catch (error) {
      setProfileError(
        error instanceof Error
          ? error.message
          : 'No se pudo guardar el perfil.',
      );
    }
  };

  return (
    <div className="mx-auto max-w-2xl border border-zinc-800 bg-[#121212] p-6 sm:p-8">
      <div className="flex items-start justify-between gap-4 border-b border-zinc-800 pb-6">
        <div className="flex items-center gap-4">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden border-2 border-[#E50914] bg-black">
            {currentUser.avatarUrl ? (
              <img
                src={currentUser.avatarUrl}
                alt={`Avatar de ${currentUser.username}`}
                className="h-full w-full object-cover"
              />
            ) : (
              <User className="h-10 w-10 text-zinc-600" />
            )}
          </div>
          <div>
            <span className="inline-flex items-center gap-1 border border-[#E50914]/40 bg-[#E50914]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#E50914]">
              <ShieldCheck className="h-3 w-3" />
              {currentUser.rankTitle} • Peso x{currentUser.pagerankWeight}
            </span>
            <h2 className="mt-1 text-2xl font-black text-white">
              {currentUser.username}
            </h2>
            <p className="text-xs text-zinc-400">{currentUser.email}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setDraft(currentUser);
            setEditing((previousEditing) => !previousEditing);
          }}
          className="flex cursor-pointer items-center gap-1.5 border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-bold transition hover:border-[#E50914]"
        >
          <Edit3 className="h-3.5 w-3.5 text-[#E50914]" />
          {editing ? 'Cancelar' : 'Editar Perfil'}
        </button>
      </div>

      {editing ? (
        <form onSubmit={handleSave} className="mt-6 space-y-4">
          <label className="block text-xs font-bold uppercase text-zinc-400">
            <span className="mb-1 block">Alias / Nombre</span>
            <input
              type="text"
              required
              maxLength={40}
              value={draft.username}
              onChange={(event) =>
                setDraft((previousDraft) => ({
                  ...previousDraft,
                  username: event.target.value,
                }))
              }
              className="w-full border border-zinc-800 bg-black px-3 py-2 text-sm text-white focus:border-[#E50914] focus:outline-none"
            />
          </label>
          <label className="block text-xs font-bold uppercase text-zinc-400">
            <span className="mb-1 block">URL de Foto de Perfil</span>
            <input
              type="url"
              placeholder="https://..."
              value={draft.avatarUrl}
              onChange={(event) =>
                setDraft((previousDraft) => ({
                  ...previousDraft,
                  avatarUrl: event.target.value,
                }))
              }
              className="w-full border border-zinc-800 bg-black px-3 py-2 text-sm text-white focus:border-[#E50914] focus:outline-none"
            />
          </label>
          <label className="block text-xs font-bold uppercase text-zinc-400">
            <span className="mb-1 block">Juego Principal</span>
            <select
              value={draft.favoriteGame}
              onChange={(event) =>
                setDraft((previousDraft) => ({
                  ...previousDraft,
                  favoriteGame: event.target.value,
                }))
              }
              className="w-full border border-zinc-800 bg-black px-3 py-2 text-sm text-white focus:border-[#E50914] focus:outline-none"
            >
              <option value="Counter-Strike 2">Counter-Strike 2</option>
              <option value="Counter-Strike 1.6">Counter-Strike 1.6</option>
            </select>
          </label>
          <label className="block text-xs font-bold uppercase text-zinc-400">
            <span className="mb-1 block">Biografía</span>
            <textarea
              rows="3"
              maxLength={500}
              value={draft.bio}
              onChange={(event) =>
                setDraft((previousDraft) => ({
                  ...previousDraft,
                  bio: event.target.value,
                }))
              }
              className="w-full resize-y border border-zinc-800 bg-black px-3 py-2 text-sm text-white focus:border-[#E50914] focus:outline-none"
            />
          </label>
          <button
            type="submit"
            className="cursor-pointer bg-[#E50914] px-5 py-2 text-xs font-black uppercase tracking-wider text-white transition hover:bg-red-700"
          >
            Guardar Cambios
          </button>
          {profileError && (
            <p role="alert" className="text-sm text-[#E50914]">
              {profileError}
            </p>
          )}
        </form>
      ) : (
        <div className="mt-6 space-y-4 text-sm">
          {profileError && (
            <p role="alert" className="text-sm text-[#E50914]">
              {profileError}
            </p>
          )}
          <div>
            <span className="text-xs font-mono uppercase text-zinc-500">
              Biografía
            </span>
            <p className="mt-1 text-zinc-200">{currentUser.bio}</p>
          </div>
          <div>
            <span className="text-xs font-mono uppercase text-zinc-500">
              Juego Principal
            </span>
            <p className="mt-1 font-bold text-white">
              {currentUser.favoriteGame}
            </p>
          </div>
          <div className="border-t border-zinc-800 pt-4">
            <button
              type="button"
              onClick={onLogout}
              className="cursor-pointer text-xs font-bold uppercase text-zinc-500 transition hover:text-[#E50914]"
            >
              Cerrar Sesión
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
