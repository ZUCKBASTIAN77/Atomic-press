import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Plus,
  ShieldCheck,
  Terminal,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { analyzeSentiment, calculateRogueScore } from '../rogueAlgorithm';
import { supabase } from '../supabaseClient';

function getSafeDownloadUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:'
      ? url.href
      : '';
  } catch {
    return '';
  }
}

async function copyTextToClipboard(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {  
    // Fall back when the Clipboard API is unavailable or rejects the write.
  }

  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);

  try {
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    if (!document.execCommand('copy')) {
      throw new Error('El navegador no pudo copiar la IP.');
    }
  } finally {
    textarea.remove();
  }
}

export default function FeedSection({
  currentUser,
  onOpenAuth,
  items,
  setItems,
}) {
  const [feedFilter, setFeedFilter] = useState('tendencias');
  const [userVotes, setUserVotes] = useState({});
  const [showPublishModal, setShowPublishModal] = useState(false);
  const [newPost, setNewPost] = useState({
    title: '',
    game: 'Counter-Strike 2',
    serverIp: '',
    downloadUrl: '',
    description: '',
  });
  const [commentInputs, setCommentInputs] = useState({});
  const [copiedId, setCopiedId] = useState(null);
  const copyFeedbackTimeoutRef = useRef(null);
  const [copyError, setCopyError] = useState('');
  const [actionError, setActionError] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(
    () => () => {
      if (copyFeedbackTimeoutRef.current) {
        clearTimeout(copyFeedbackTimeoutRef.current);
      }
    },
    [],
  );

  const loadItems = useCallback(async () => {
    const [mapsResult, votesResult, reviewsResult, profilesResult] =
      await Promise.all([
        supabase.from('maps').select('*').order('created_at', { ascending: false }),
        supabase.from('map_votes').select('map_id, user_id, vote, weight'),
        supabase
          .from('reviews')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase.from('profiles').select('id, username, rank_title'),
      ]);

    const failedResult = [
      mapsResult,
      votesResult,
      reviewsResult,
      profilesResult,
    ].find((result) => result.error);
    if (failedResult) throw failedResult.error;

    const profilesById = new Map(
      profilesResult.data.map((profile) => [profile.id, profile]),
    );
    const votesByMap = new Map();
    votesResult.data.forEach((vote) => {
      const votes = votesByMap.get(vote.map_id) || [];
      votes.push(vote);
      votesByMap.set(vote.map_id, votes);
    });
    const reviewsByMap = new Map();
    reviewsResult.data.forEach((review) => {
      const reviews = reviewsByMap.get(review.map_id) || [];
      const author = profilesById.get(review.user_id);
      reviews.push({
        id: review.id,
        author: author?.username || 'Jugador',
        rank: author?.rank_title || 'Explorador',
        text: review.text,
      });
      reviewsByMap.set(review.map_id, reviews);
    });

    setItems(
      mapsResult.data.map((map) => {
        const votes = votesByMap.get(map.id) || [];
        const upvotes = votes.filter((vote) => vote.vote === 'up');
        const downvotes = votes.filter((vote) => vote.vote === 'down');
        const reviews = reviewsResult.data.filter(
          (review) => review.map_id === map.id,
        );
        const creator = profilesById.get(map.user_id);

        return {
          id: map.id,
          title: map.title,
          game: map.game,
          creator: creator?.username || 'Jugador',
          serverIp: map.server_ip,
          downloadUrl: getSafeDownloadUrl(map.download_url || ''),
          description: map.description,
          downloads: map.downloads,
          approvals: upvotes.length,
          disapprovals: downvotes.length,
          weightedApprovals: Math.max(
            0,
            upvotes.reduce((total, vote) => total + Number(vote.weight), 0) -
              downvotes.reduce(
                (total, vote) => total + Number(vote.weight),
                0,
              ),
          ),
          sentimentPos: reviews.reduce(
            (total, review) => total + Number(review.sentiment_pos),
            0,
          ),
          sentimentNeg: reviews.reduce(
            (total, review) => total + Number(review.sentiment_neg),
            0,
          ),
          retentionFactor: Number(map.retention_factor),
          createdAt: new Date(map.created_at).getTime(),
          comments: reviewsByMap.get(map.id) || [],
        };
      }),
    );
    setUserVotes(
      Object.fromEntries(
        votesResult.data
          .filter((vote) => vote.user_id === currentUser?.id)
          .map((vote) => [vote.map_id, vote.vote]),
      ),
    );
  }, [currentUser?.id, setItems]);

  const refreshItems = useCallback(async () => {
    try {
      await loadItems();
      return true;
    } catch (error) {
      console.error('No se pudo cargar el News Feed desde Supabase:', error);
      setItems([]);
      setUserVotes({});
      return false;
    }
  }, [loadItems, setItems]);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      await refreshItems();
      if (active) {
        setIsLoading(false);
      }
    };
    const onChange = () => {
      void refresh();
    };

    void refresh();
    const channel = supabase
      .channel('kritikgg-feed')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'maps' },
        onChange,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'map_votes' },
        onChange,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reviews' },
        onChange,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        onChange,
      )
      .subscribe((status) => {
        if (
          active &&
          (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT')
        ) {
          console.error('Error de Realtime en el News Feed:', status);
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [refreshItems]);

  const handlePublishMap = async (event) => {
    event.preventDefault();
    if (!currentUser) {
      onOpenAuth?.();
      return;
    }

    const title = newPost.title.trim();
    const downloadUrl = newPost.downloadUrl.trim();
    if (!title) return;
    if (downloadUrl && !getSafeDownloadUrl(downloadUrl)) {
      setActionError('El enlace de descarga debe usar HTTP o HTTPS.');
      return;
    }

    const { error } = await supabase
      .from('maps')
      .insert({
        user_id: currentUser.id,
        title,
        game: newPost.game,
        server_ip: newPost.serverIp.trim(),
        download_url: downloadUrl,
        description: newPost.description.trim(),
      });
    if (error) {
        setActionError(`No se pudo publicar el mapa: ${error.message}`);
      return;
    }

    setActionError('');
    setNewPost({
      title: '',
      game: 'Counter-Strike 2',
      serverIp: '',
      downloadUrl: '',
      description: '',
    });
    setShowPublishModal(false);
    setFeedFilter('tendencias');
    await refreshItems();
  };

  const handleOpenPublishModal = () => {
    if (!currentUser && onOpenAuth) {
      onOpenAuth();
      return;
    }

    setShowPublishModal(true);
  };

  const handleCopyIP = async (id, ip) => {
    try {
      await copyTextToClipboard(ip);
    } catch {
      setCopyError(
        'No se pudo copiar la IP. Comprueba los permisos del navegador.',
      );
      return;
    }

    setCopyError('');
    setCopiedId(id);
    if (copyFeedbackTimeoutRef.current) {
      clearTimeout(copyFeedbackTimeoutRef.current);
    }
    copyFeedbackTimeoutRef.current = setTimeout(() => {
      setCopiedId((activeId) => (activeId === id ? null : activeId));
      copyFeedbackTimeoutRef.current = null;
    }, 2000);
  };

  const handleDownload = async (id, url) => {
    if (!currentUser) {
      onOpenAuth?.();
      return;
    }

    window.open(url, '_blank', 'noopener,noreferrer');
    const { error } = await supabase.rpc('record_map_download', {
      p_map_id: id,
    });
    if (error) {
      setActionError(`No se pudo registrar la descarga: ${error.message}`);
      return;
    }
    setActionError('');
    await refreshItems();
  };

  const handleVote = async (id, direction) => {
    if (!currentUser) {
      onOpenAuth?.();
      return;
    }

    const currentVote = userVotes[id] || null;
    const nextVote = currentVote === direction ? null : direction;
    const result = nextVote
      ? currentVote
        ? await supabase
            .from('map_votes')
            .update({ vote: nextVote })
            .eq('map_id', id)
            .eq('user_id', currentUser.id)
        : await supabase.from('map_votes').insert({
            map_id: id,
            user_id: currentUser.id,
            vote: nextVote,
          })
      : await supabase
          .from('map_votes')
          .delete()
          .eq('map_id', id)
          .eq('user_id', currentUser.id);

    if (result.error) {
      setActionError(`No se pudo guardar el voto: ${result.error.message}`);
      return;
    }
    setActionError('');
    await refreshItems();
  };

  const handleAddComment = async (id) => {
    if (!currentUser) {
      onOpenAuth?.();
      return;
    }

    const text = (commentInputs[id] || '').trim();
    if (!text) return;

    const { pos, neg } = analyzeSentiment(text);
    const { error } = await supabase.rpc('create_map_review', {
      p_map_id: id,
      p_text: text,
      p_sentiment_pos: pos * currentUser.pagerankWeight,
      p_sentiment_neg: neg * currentUser.pagerankWeight,
    });
    if (error) {
      setActionError(`No se pudo publicar la reseña: ${error.message}`);
      return;
    }

    setActionError('');
    setCommentInputs((previousInputs) => ({ ...previousInputs, [id]: '' }));
    await refreshItems();
  };

  const rankedItems = useMemo(() => {
    const withScores = items.map((item) => {
      const rogueScore = calculateRogueScore(item);
      let autoTag = 'NUEVO';

      if (rogueScore >= 15 && item.approvals >= 5) {
        autoTag = 'SELLO ATOMIC';
      } else if (item.downloads < 30 && item.approvals >= 2) {
        autoTag = 'JOYA OCULTA';
      }

      return { ...item, rogueScore, autoTag };
    });
    const sortedItems = [...withScores].sort(
      (first, second) => second.rogueScore - first.rogueScore,
    );

    if (feedFilter === 'joya oculta') {
      return sortedItems.filter((item) => item.autoTag === 'JOYA OCULTA');
    }
    if (feedFilter === 'sello atomic') {
      return sortedItems.filter((item) => item.autoTag === 'SELLO ATOMIC');
    }

    return sortedItems;
  }, [items, feedFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'tendencias', label: 'Tendencias' },
            { id: 'joya oculta', label: 'Joyas Ocultas' },
            { id: 'sello atomic', label: 'Sello KritikGG' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFeedFilter(tab.id)}
              className={`cursor-pointer px-3 py-1.5 text-xs font-bold uppercase tracking-wider transition ${
                feedFilter === tab.id
                  ? 'bg-[#E50914] text-white'
                  : 'bg-zinc-900 text-zinc-400 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleOpenPublishModal}
          className="flex cursor-pointer items-center gap-1.5 bg-white px-4 py-1.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-[#E50914] hover:text-white"
        >
          <Plus className="h-4 w-4" />
          Publicar Mapa / Servidor
        </button>
      </div>

      {copyError && (
        <p role="alert" className="text-sm text-[#E50914]">
          {copyError}
        </p>
      )}
      {actionError && (
        <p role="alert" className="text-sm text-[#E50914]">
          {actionError}
        </p>
      )}

      {isLoading ? (
        <p role="status" className="py-8 text-center text-sm text-zinc-400">
          Cargando mapas...
        </p>
      ) : rankedItems.length === 0 ? (
        <div className="border border-dashed border-zinc-800 bg-[#111111] p-12 text-center text-sm text-zinc-400">
          No hay publicaciones todavía
        </div>
      ) : (
        rankedItems.map((item) => (
          <article
            key={item.id}
            className="border border-zinc-800 bg-[#121212] p-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="mb-2 flex items-center gap-2">
                  <span className="border border-[#E50914]/40 bg-[#E50914]/15 px-2 py-0.5 text-[10px] font-bold tracking-widest text-[#E50914]">
                    {item.autoTag}
                  </span>
                  <span className="text-xs text-zinc-400">
                    {item.game} • Subido por{' '}
                    <strong className="text-white">{item.creator}</strong>
                  </span>
                </div>
                <h2 className="text-2xl font-extrabold text-white">
                  {item.title}
                </h2>
                {item.description && (
                  <p className="mt-2 text-sm text-zinc-300">
                    {item.description}
                  </p>
                )}
              </div>

              <div className="shrink-0 border border-zinc-800 bg-black px-3.5 py-2 text-right">
                <div className="text-[10px] font-mono uppercase text-zinc-500">
                  Rogue Score
                </div>
                <div className="text-xl font-black text-[#E50914]">
                  {item.rogueScore}
                </div>
                <div className="text-[10px] text-zinc-500">
                  {item.approvals} votos • {item.downloads} pruebas
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y border-zinc-800/80 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleVote(item.id, 'up')}
                  className={`flex cursor-pointer items-center gap-1.5 border px-3 py-1.5 text-xs font-bold transition ${
                    userVotes[item.id] === 'up'
                      ? 'border-white bg-white text-black'
                      : 'border-zinc-700 bg-zinc-900 text-white hover:border-white'
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  Aprobar ({item.approvals})
                </button>

                <button
                  type="button"
                  onClick={() => handleVote(item.id, 'down')}
                  className={`flex cursor-pointer items-center gap-1.5 border px-3 py-1.5 text-xs font-bold transition ${
                    userVotes[item.id] === 'down'
                      ? 'border-[#E50914] bg-[#E50914] text-white'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-400 hover:border-[#E50914] hover:text-[#E50914]'
                  }`}
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                  Desaprobar ({item.disapprovals || 0})
                </button>

                {item.serverIp && (
                  <div className="flex items-center gap-2 font-mono text-xs text-zinc-400">
                    <Terminal className="h-3.5 w-3.5 text-[#E50914]" />
                    <span>{item.serverIp}</span>
                  </div>
                )}
              </div> 

              <div className="flex flex-wrap gap-2">
                {item.serverIp && (
                  <button
                    type="button"
                    onClick={() => handleCopyIP(item.id, item.serverIp)}
                    translate="no"
                    className="notranslate flex cursor-pointer items-center gap-2 bg-white px-4 py-1.5 text-xs font-black uppercase tracking-wider text-black transition hover:bg-[#E50914] hover:text-white"
                  >
                    {copiedId === item.id ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === item.id
                      ? '¡IP Copiada!'
                      : 'Copiar IP'}
                  </button>
                )}
                {item.downloadUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownload(item.id, item.downloadUrl)
                    }
                    className="flex cursor-pointer items-center gap-2 border border-white bg-black px-4 py-1.5 text-xs font-black uppercase tracking-wider text-white transition hover:bg-white hover:text-black"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Descargar Mapa
                  </button>
                )}
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {item.comments.map((comment) => (
                <div
                  key={comment.id}
                  className="border-l-2 border-[#E50914] bg-zinc-950 px-3.5 py-2.5 text-sm"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#E50914]" />
                    <span>{comment.author}</span>
                    <span className="font-normal text-zinc-500">
                      • {comment.rank}
                    </span>
                  </div>
                  <p className="mt-1 text-zinc-300">{comment.text}</p>
                </div>
              ))}

              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  aria-label={`Reseña para ${item.title}`}
                  placeholder="Escribe una reseña técnica (ej. fluido, balanceado, buen FPS)..."
                  value={commentInputs[item.id] || ''}
                  onChange={(event) =>
                    setCommentInputs((previousInputs) => ({
                      ...previousInputs,
                      [item.id]: event.target.value,
                    }))
                  }
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') handleAddComment(item.id);
                  }}
                  className="flex-1 border border-zinc-800 bg-black px-3 py-2 text-xs text-white placeholder-zinc-600 focus:border-[#E50914] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddComment(item.id)}
                  className="cursor-pointer bg-zinc-800 px-4 py-2 text-xs font-bold uppercase tracking-wider transition hover:bg-[#E50914]"
                >
                  Comentar
                </button>
              </div>
            </div>
          </article>
        ))
      )}

      {showPublishModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/80 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="publish-title"
            className="my-auto w-full max-w-lg border border-zinc-700 bg-[#121212] p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 id="publish-title" className="text-xl font-black text-white">
                Publicar en el News Feed
              </h2>
              <button
                type="button"
                aria-label="Cerrar formulario"
                onClick={() => setShowPublishModal(false)}
                className="cursor-pointer text-zinc-400 transition hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handlePublishMap} className="space-y-4">
              <label className="block space-y-1.5 text-xs font-bold text-zinc-300">
                <span>Nombre del Mapa o Servidor</span>
                <input
                  type="text"
                  required
                  maxLength={80}
                  placeholder="Ej. de_dust2_pro o Mercenarios SV"
                  value={newPost.title}
                  onChange={(event) =>
                    setNewPost((previousPost) => ({
                      ...previousPost,
                      title: event.target.value,
                    }))
                  }
                  className="w-full border border-zinc-800 bg-black px-3 py-2 text-sm text-white focus:border-[#E50914] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5 text-xs font-bold text-zinc-300">
                <span>Versión de Counter-Strike</span>
                <select
                  value={newPost.game}
                  onChange={(event) =>
                    setNewPost((previousPost) => ({
                      ...previousPost,
                      game: event.target.value,
                    }))
                  }
                  className="w-full border border-zinc-800 bg-black px-3 py-2 text-sm text-white focus:border-[#E50914] focus:outline-none"
                >
                  <option>Counter-Strike 2</option>
                  <option>Counter-Strike 1.6</option>
                </select>
              </label>

              <label className="block space-y-1.5 text-xs font-bold text-zinc-300">
                <span>IP del Servidor (Opcional)</span>
                <input
                  type="text"
                  maxLength={120}
                  placeholder="Ej. 190.120.45.88:27015"
                  value={newPost.serverIp}
                  onChange={(event) =>
                    setNewPost((previousPost) => ({
                      ...previousPost,
                      serverIp: event.target.value,
                    }))
                  }
                  className="w-full border border-zinc-800 bg-black px-3 py-2 font-mono text-sm text-white focus:border-[#E50914] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5 text-xs font-bold text-zinc-300">
                <span>
                  Enlace de descarga del mapa: Steam Workshop, GameBanana,
                  MediaFire o Drive (opcional)
                </span>
                <input
                  type="url"
                  maxLength={2048}
                  placeholder="Pega aquí el enlace de descarga"
                  value={newPost.downloadUrl}
                  onChange={(event) =>
                    setNewPost((previousPost) => ({
                      ...previousPost,
                      downloadUrl: event.target.value,
                    }))
                  }
                  className="w-full border border-zinc-800 bg-black px-3 py-2 text-sm text-white focus:border-[#E50914] focus:outline-none"
                />
              </label>

              <label className="block space-y-1.5 text-xs font-bold text-zinc-300">
                <span>Descripción / Notas</span>
                <textarea
                  rows="3"
                  maxLength={500}
                  placeholder="Describe el mapa, modo de juego o características del servidor..."
                  value={newPost.description}
                  onChange={(event) =>
                    setNewPost((previousPost) => ({
                      ...previousPost,
                      description: event.target.value,
                    }))
                  }
                  className="w-full resize-y border border-zinc-800 bg-black px-3 py-2 text-sm text-white focus:border-[#E50914] focus:outline-none"
                />
              </label>

              <button
                type="submit"
                className="w-full cursor-pointer bg-[#E50914] px-4 py-2.5 text-sm font-black uppercase tracking-wider text-white transition hover:bg-red-700"
              >
                Lanzar al Algoritmo Rogue
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
