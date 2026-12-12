import { useState } from 'react';
import {
  Newspaper,
  ShieldCheck,
  ThumbsUp,
} from 'lucide-react';
import { supabase } from '../supabaseClient';

const FORUM_CATEGORIES = [
  'Todos',
  'Counter-Strike 2',
  'Counter-Strike 1.6',
  'Creación de Mapas',
  'Clanes y Torneos',
];

const THREAD_CATEGORIES = FORUM_CATEGORIES.slice(1);

export function ForumsSection({
  currentUser,
  onOpenAuth,
  threads,
  onDataChange,
}) {
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [actionError, setActionError] = useState('');
  const [form, setForm] = useState({
    category: 'Counter-Strike 2',
    title: '',
    body: '',
  });
  const [replyInputs, setReplyInputs] = useState({});

  const requestAuth = () => {
    if (onOpenAuth) onOpenAuth();
  };

  const handleCreateThread = async (event) => {
    event.preventDefault();
    if (!currentUser) {
      requestAuth();
      return;
    }

    const title = form.title.trim();
    if (!title) return;

    const { error } = await supabase.from('forum_threads').insert({
      user_id: currentUser.id,
      category: form.category,
      title,
      body: form.body.trim(),
    });
    if (error) {
      setActionError(`No se pudo publicar el hilo: ${error.message}`);
      return;
    }

    await onDataChange();
    setActionError('');
    setForm({ category: 'Counter-Strike 2', title: '', body: '' });
    setSelectedCategory('Todos');
  };

  const handleUpvoteThread = async (thread) => {
    if (!currentUser) {
      requestAuth();
      return;
    }

    const result = thread.userVoted
      ? await supabase
          .from('forum_thread_votes')
          .delete()
          .eq('thread_id', thread.id)
          .eq('user_id', currentUser.id)
      : await supabase.from('forum_thread_votes').insert({
          thread_id: thread.id,
          user_id: currentUser.id,
        });
    if (result.error) {
      setActionError(`No se pudo guardar el voto: ${result.error.message}`);
      return;
    }

    await onDataChange();
    setActionError('');
  };

  const handleAddReply = async (id) => {
    if (!currentUser) {
      requestAuth();
      return;
    }

    const text = (replyInputs[id] || '').trim();
    if (!text) return;

    const { error } = await supabase.from('forum_replies').insert({
      thread_id: id,
      user_id: currentUser.id,
      text,
    });
    if (error) {
      setActionError(`No se pudo publicar la respuesta: ${error.message}`);
      return;
    }

    await onDataChange();
    setActionError('');
    setReplyInputs((previousInputs) => ({ ...previousInputs, [id]: '' }));
  };

  const filteredThreads = threads.filter(
    (thread) =>
      selectedCategory === 'Todos' || thread.category === selectedCategory,
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <h2 className="text-2xl font-black uppercase tracking-tight">
            Foros de Counter-Strike
          </h2>
          <p className="text-xs text-zinc-400">
            Debates abiertos, feedback de mapas, clanes y servidores activos.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {FORUM_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => setSelectedCategory(category)}
              className={`cursor-pointer px-3 py-1 text-xs font-bold transition ${
                selectedCategory === category
                  ? 'bg-[#E50914] text-white'
                  : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      {actionError && (
        <p role="alert" className="text-sm text-[#E50914]">
          {actionError}
        </p>
      )}

      <form
        onSubmit={handleCreateThread}
        className="space-y-3 border border-zinc-800 bg-[#121212] p-5"
      >
        <div className="text-xs font-black uppercase tracking-wider text-[#E50914]">
          Abrir Nuevo Hilo de Debate
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="sr-only" htmlFor="thread-category">
            Categoría del hilo
          </label>
          <select
            id="thread-category"
            value={form.category}
            onChange={(event) =>
              setForm((previousForm) => ({
                ...previousForm,
                category: event.target.value,
              }))
            }
            className="border border-zinc-800 bg-black px-3 py-2 text-xs text-white focus:border-[#E50914] focus:outline-none"
          >
            {THREAD_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="thread-title">
            Título del debate
          </label>
          <input
            id="thread-title"
            type="text"
            required
            maxLength={120}
            placeholder="Título del debate o pregunta..."
            value={form.title}
            onChange={(event) =>
              setForm((previousForm) => ({
                ...previousForm,
                title: event.target.value,
              }))
            }
            className="border border-zinc-800 bg-black px-3 py-2 text-xs text-white focus:border-[#E50914] focus:outline-none sm:col-span-2"
          />
        </div>
        <label className="sr-only" htmlFor="thread-body">
          Mensaje del hilo
        </label>
        <textarea
          id="thread-body"
          rows="2"
          maxLength={3000}
          placeholder="Escribe tu mensaje o explicación..."
          value={form.body}
          onChange={(event) =>
            setForm((previousForm) => ({
              ...previousForm,
              body: event.target.value,
            }))
          }
          className="w-full border border-zinc-800 bg-black px-3 py-2 text-xs text-white focus:border-[#E50914] focus:outline-none"
        />
        <button
          type="submit"
          className="cursor-pointer bg-white px-4 py-1.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-[#E50914] hover:text-white"
        >
          Publicar Hilo
        </button>
      </form>

      {filteredThreads.length === 0 ? (
        <div className="border border-dashed border-zinc-800 bg-[#111111] p-12 text-center text-sm text-zinc-400">
          No hay publicaciones todavía
        </div>
      ) : (
        filteredThreads.map((thread) => (
          <article
            key={thread.id}
            className="space-y-4 border border-zinc-800 bg-[#121212] p-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="mb-1 flex items-center gap-2 text-xs text-zinc-500">
                  <span className="font-bold uppercase text-[#E50914]">
                    r/{thread.category}
                  </span>
                  <span>
                    • Publicado por{' '}
                    <strong className="text-white">{thread.author}</strong> (
                    {thread.rank})
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-white">
                  {thread.title}
                </h3>
                {thread.body && (
                  <p className="mt-1 whitespace-pre-wrap text-sm text-zinc-300">
                    {thread.body}
                  </p>
                )}
              </div>

              <button
                type="button"
                aria-label={`Votar por ${thread.title}`}
                aria-pressed={Boolean(thread.userVoted)}
                onClick={() => handleUpvoteThread(thread)}
                className={`flex shrink-0 cursor-pointer items-center gap-1.5 border px-3 py-1.5 text-xs font-bold transition ${
                  thread.userVoted
                    ? 'border-[#E50914] bg-[#E50914] text-white'
                    : 'border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-white'
                }`}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                {thread.upvotes}
              </button>
            </div>

            <div className="space-y-2 border-t border-zinc-800 pt-3">
              {thread.replies.map((reply) => (
                <div
                  key={reply.id}
                  className="border-l-2 border-[#E50914] bg-zinc-950 p-2.5 text-xs"
                >
                  <span className="font-bold text-white">{reply.author}</span>{' '}
                  <span className="text-zinc-500">({reply.rank}):</span>{' '}
                  <span className="whitespace-pre-wrap text-zinc-300">
                    {reply.text}
                  </span>
                </div>
              ))}

              <div className="flex gap-2 pt-1">
                <label className="sr-only" htmlFor={`reply-${thread.id}`}>
                  Responder en {thread.title}
                </label>
                <input
                  id={`reply-${thread.id}`}
                  type="text"
                  maxLength={1000}
                  placeholder="Responder en este hilo..."
                  value={replyInputs[thread.id] || ''}
                  onChange={(event) =>
                    setReplyInputs((previousInputs) => ({
                      ...previousInputs,
                      [thread.id]: event.target.value,
                    }))
                  }
                  className="flex-1 border border-zinc-800 bg-black px-3 py-1.5 text-xs text-white focus:border-[#E50914] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddReply(thread.id)}
                  className="cursor-pointer bg-zinc-800 px-3 py-1.5 text-xs font-bold uppercase transition hover:bg-[#E50914]"
                >
                  Responder
                </button>
              </div>
            </div>
          </article>
        ))
      )}
    </div>
  );
}

export function NewspaperSection({
  currentUser,
  onOpenAuth,
  articles,
  onDataChange,
}) {
  const [form, setForm] = useState({
    category: 'EDITORIAL',
    headline: '',
    body: '',
  });

  const [actionError, setActionError] = useState('');

  const handlePublishArticle = async (event) => {
    event.preventDefault();
    if (!currentUser) {
      if (onOpenAuth) onOpenAuth();
      return;
    }

    const headline = form.headline.trim();
    const body = form.body.trim();
    if (!headline || !body) return;

    const { error } = await supabase.from('news').insert({
      user_id: currentUser.id,
      category: form.category,
      headline,
      body,
    });
    if (error) {
      setActionError(`No se pudo publicar la noticia: ${error.message}`);
      return;
    }

    await onDataChange();
    setActionError('');
    setForm({ category: 'EDITORIAL', headline: '', body: '' });
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-zinc-800 pb-4">
        <div className="mb-1 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#E50914]">
          <Newspaper className="h-4 w-4" />
          <span>Edición Oficial • Prensa Competitiva</span>
        </div>
        <h2 className="text-3xl font-black uppercase tracking-tight">
          El Periódico de Atomic Press
        </h2>
        <p className="text-sm text-zinc-400">
          Noticias verificadas de Counter-Strike 2 y 1.6, parches importantes y
          anuncios del Sello Atomic.
        </p>
      </div>

      {actionError && (
        <p role="alert" className="text-sm text-[#E50914]">
          {actionError}
        </p>
      )}

      <form
        onSubmit={handlePublishArticle}
        className="space-y-3 border border-zinc-800 bg-[#121212] p-5"
      >
        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#E50914]">
          <ShieldCheck className="h-4 w-4" />
          Redactar Nueva Noticia
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="sr-only" htmlFor="article-category">
            Categoría del artículo
          </label>
          <select
            id="article-category"
            value={form.category}
            onChange={(event) =>
              setForm((previousForm) => ({
                ...previousForm,
                category: event.target.value,
              }))
            }
            className="border border-zinc-800 bg-black px-3 py-2 text-xs text-white focus:border-[#E50914] focus:outline-none"
          >
            <option value="EDITORIAL">EDITORIAL</option>
            <option value="SELLO ATOMIC">SELLO ATOMIC</option>
            <option value="ACTUALIZACIÓN CS">ACTUALIZACIÓN CS</option>
          </select>
          <label className="sr-only" htmlFor="article-headline">
            Titular de la noticia
          </label>
          <input
            id="article-headline"
            type="text"
            required
            maxLength={160}
            placeholder="Titular de la noticia..."
            value={form.headline}
            onChange={(event) =>
              setForm((previousForm) => ({
                ...previousForm,
                headline: event.target.value,
              }))
            }
            className="border border-zinc-800 bg-black px-3 py-2 text-xs text-white focus:border-[#E50914] focus:outline-none sm:col-span-2"
          />
        </div>
        <label className="sr-only" htmlFor="article-body">
          Cuerpo del artículo
        </label>
        <textarea
          id="article-body"
          rows="3"
          required
          maxLength={5000}
          placeholder="Cuerpo completo del artículo o anuncio..."
          value={form.body}
          onChange={(event) =>
            setForm((previousForm) => ({
              ...previousForm,
              body: event.target.value,
            }))
          }
          className="w-full border border-zinc-800 bg-black px-3 py-2 text-xs text-white focus:border-[#E50914] focus:outline-none"
        />
        <button
          type="submit"
          className="cursor-pointer bg-white px-4 py-1.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-[#E50914] hover:text-white"
        >
          Publicar en El Periódico
        </button>
      </form>

      {articles.length === 0 ? (
        <div className="border border-dashed border-zinc-800 bg-[#111111] p-12 text-center text-sm text-zinc-400">
          No hay publicaciones todavía
        </div>
      ) : (
        <div className="grid gap-4">
          {articles.map((article) => (
            <article
              key={article.id}
              className="border border-zinc-800 bg-[#121212] p-5"
            >
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <span className="border border-[#E50914]/40 bg-[#E50914]/15 px-2 py-0.5 text-[10px] font-bold tracking-widest text-[#E50914]">
                  {article.category}
                </span>
                <time className="text-xs font-mono text-zinc-500">
                  {article.date}
                </time>
              </div>
              <h3 className="text-xl font-extrabold text-white">
                {article.headline}
              </h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">
                {article.body}
              </p>
              <p className="mt-4 border-t border-zinc-800 pt-3 text-xs text-zinc-500">
                Redacción: <strong className="text-white">{article.author}</strong>
                <span> • {article.rank}</span>
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
