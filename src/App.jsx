import { useCallback, useEffect, useState } from 'react';
import { Newspaper } from 'lucide-react';
import FeedSection from './components/FeedSection';
import { AuthModal, ProfileSection } from './components/AuthAndProfile';
import CriticsSection from './components/CriticsSection';
import {
  ForumsSection,
  NewspaperSection,
} from './components/CommunitySections';
import { supabase } from './supabaseClient';

const PROFILE_COLUMNS =
  'id, username, avatar_url, bio, favorite_game, rank_title, pagerank_weight';

function mapAuthUser(authUser, profile) {
  return {
    id: authUser.id,
    email: authUser.email || '',
    username:
      profile?.username ||
      authUser.user_metadata?.username ||
      authUser.email?.split('@')[0] ||
      'Jugador',
    avatarUrl: profile?.avatar_url || '',
    bio: profile?.bio || '',
    favoriteGame: profile?.favorite_game || 'Counter-Strike 2',
    rankTitle: profile?.rank_title || 'Explorador',
    pagerankWeight: Number(profile?.pagerank_weight) || 1,
  };
}

export default function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [activeView, setActiveView] = useState('feed');
  const [articles, setArticles] = useState([]);
  const [threads, setThreads] = useState([]);
  const [items, setItems] = useState([]);
  const [authError, setAuthError] = useState('');

  const latestArticles = articles.slice(0, 3);
  const latestThreads = threads.slice(0, 3);
  const currentUserId = currentUser?.id;

  const syncProfile = useCallback(async (authUser) => {
    try {
      const { data: existingProfile, error: profileReadError } = await supabase
        .from('profiles')
        .select(PROFILE_COLUMNS)
        .eq('id', authUser.id)
        .maybeSingle();

      if (profileReadError) throw profileReadError;

      const profile = mapAuthUser(authUser, existingProfile);
      const { data: syncedProfile, error: upsertError } = await supabase
        .from('profiles')
        .upsert(
          {
            id: authUser.id,
            username: profile.username,
            avatar_url: profile.avatarUrl,
            bio: profile.bio,
            favorite_game: profile.favoriteGame,
          },
          { onConflict: 'id' },
        )
        .select(PROFILE_COLUMNS)
        .single();

      if (upsertError) throw upsertError;

      setCurrentUser((activeUser) =>
        activeUser?.id === authUser.id
          ? mapAuthUser(authUser, syncedProfile)
          : activeUser,
      );
    } catch (error) {
      console.error('No se pudo sincronizar el perfil de Supabase:', error);
    }
  }, []);

  const loadCommunityData = useCallback(async () => {
    const [
      newsResult,
      threadsResult,
      repliesResult,
      threadVotesResult,
      profilesResult,
    ] = await Promise.all([
      supabase.from('news').select('*').order('created_at', { ascending: false }),
      supabase
        .from('forum_threads')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('forum_replies')
        .select('*')
        .order('created_at', { ascending: true }),
      supabase
        .from('forum_thread_votes')
        .select('thread_id, user_id'),
      supabase.from('profiles').select('id, username, rank_title'),
    ]);

    const failedResult = [
      newsResult,
      threadsResult,
      repliesResult,
      threadVotesResult,
      profilesResult,
    ].find((result) => result.error);
    if (failedResult) throw failedResult.error;

    const profilesById = new Map(
      profilesResult.data.map((profile) => [profile.id, profile]),
    );
    const repliesByThread = new Map();
    repliesResult.data.forEach((reply) => {
      const replies = repliesByThread.get(reply.thread_id) || [];
      const author = profilesById.get(reply.user_id);
      replies.push({
        id: reply.id,
        author: author?.username || 'Jugador',
        rank: author?.rank_title || 'Explorador',
        text: reply.text,
      });
      repliesByThread.set(reply.thread_id, replies);
    });

    const votersByThread = new Map();
    threadVotesResult.data.forEach((vote) => {
      const voters = votersByThread.get(vote.thread_id) || [];
      voters.push(vote.user_id);
      votersByThread.set(vote.thread_id, voters);
    });

    setArticles(
      newsResult.data.map((article) => {
        const author = profilesById.get(article.user_id);
        return {
          id: article.id,
          category: article.category,
          headline: article.headline,
          body: article.body,
          author: author?.username || 'Jugador',
          rank: author?.rank_title || 'Explorador',
          date: new Date(article.created_at).toLocaleDateString('es'),
          createdAt: article.created_at,
        };
      }),
    );
    setThreads(
      threadsResult.data.map((thread) => {
        const voters = votersByThread.get(thread.id) || [];
        const author = profilesById.get(thread.user_id);
        return {
          id: thread.id,
          category: thread.category,
          title: thread.title,
          body: thread.body,
          author: author?.username || 'Jugador',
          rank: author?.rank_title || 'Explorador',
          upvotes: voters.length,
          userVoted: voters.includes(currentUserId),
          replies: repliesByThread.get(thread.id) || [],
          createdAt: thread.created_at,
        };
      }),
    );
  }, [currentUserId]);

  useEffect(() => {
    let active = true;

    const restoreSession = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();
        if (error) throw error;

        if (data.session?.user) {
          const user = mapAuthUser(data.session.user);
          if (active) {
            setCurrentUser(user);
            void syncProfile(data.session.user);
          }
        }
      } catch (error) {
        if (active) {
          console.error('No se pudo restaurar la sesión de Supabase:', error);
        }
      }
    };

    void restoreSession();
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && active) {
        setCurrentUser(null);
        setActiveView('feed');
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [syncProfile]);

  useEffect(() => {
    let active = true;

    const refresh = async () => {
      try {
        await loadCommunityData();
      } catch (error) {
        if (active) {
          console.error('No se pudieron cargar foros y noticias:', error);
          setArticles([]);
          setThreads([]);
        }
      }
    };
    const onChange = () => {
      void refresh();
    };

    void refresh();
    const channel = supabase
      .channel('atomic-press-community')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'news' },
        onChange,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'forum_threads' },
        onChange,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'forum_replies' },
        onChange,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'forum_thread_votes' },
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
          console.error('Error de Realtime en foros y noticias:', status);
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [loadCommunityData]);

  const handleLoginSuccess = (authUser) => {
    setCurrentUser(mapAuthUser(authUser));
    setAuthError('');
    setActiveView('feed');
    void syncProfile(authUser);
  };

  const handleProfileUpdate = async (updatedUser) => {
    const { data, error } = await supabase
      .from('profiles')
      .update({
        username: updatedUser.username,
        avatar_url: updatedUser.avatarUrl,
        bio: updatedUser.bio,
        favorite_game: updatedUser.favoriteGame,
      })
      .eq('id', currentUser.id)
      .select(
        'id, username, avatar_url, bio, favorite_game, rank_title, pagerank_weight',
      )
      .single();

    if (error) throw error;
    setCurrentUser({
      ...updatedUser,
      id: data.id,
      username: data.username,
      avatarUrl: data.avatar_url || '',
      bio: data.bio || '',
      favoriteGame: data.favorite_game,
      rankTitle: data.rank_title,
      pagerankWeight: Number(data.pagerank_weight) || 1,
    });
  };

  const handleLogout = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setCurrentUser(null);
    setActiveView('feed');
  };

  const handleLogoutWithError = async () => {
    try {
      await handleLogout();
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? `No se pudo cerrar sesión: ${error.message}`
          : 'No se pudo cerrar sesión.',
      );
    }
  };

  const refreshCommunityData = async () => {
    try {
      await loadCommunityData();
    } catch (error) {
      console.error('No se pudieron actualizar foros y noticias:', error);
      setArticles([]);
      setThreads([]);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white selection:bg-[#E50914] selection:text-white">
      <header className="sticky top-0 z-50 border-b border-zinc-800/80 bg-[#0A0A0A]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="h-3 w-3 bg-[#E50914]" />
            <span className="text-xl font-black tracking-tighter uppercase">
              ATOMIC <span className="text-[#E50914]">PRESS</span>
            </span>
          </div>

          <nav className="hidden items-center gap-6 text-sm font-medium text-zinc-400 md:flex">
            <button
              type="button"
              onClick={() => setActiveView('feed')}
              className={`transition hover:text-[#E50914] ${
                activeView === 'feed' ? 'text-white' : ''
              }`}
            >
              News Feed
            </button>
            <button
              type="button"
              onClick={() => setActiveView('forums')}
              className={`transition hover:text-[#E50914] ${
                activeView === 'forums' ? 'text-white' : ''
              }`}
            >
              Foros
            </button>
            <button
              type="button"
              onClick={() => setActiveView('newspaper')}
              className={`transition hover:text-[#E50914] ${
                activeView === 'newspaper' ? 'text-white' : ''
              }`}
            >
              El Periódico
            </button>
            <button
              type="button"
              onClick={() => setActiveView('criticos')}
              className={`transition hover:text-[#E50914] ${
                activeView === 'criticos' ? 'text-white' : ''
              }`}
            >
              Críticos
            </button>
            <button type="button" className="transition hover:text-white">
              Tactical Lab
            </button>
          </nav>

          <button
            type="button"
            onClick={() => {
              if (currentUser) {
                setActiveView('profile');
              } else {
                setIsAuthOpen(true);
              }
            }}
            className="border border-zinc-700 bg-zinc-900 px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition hover:border-[#E50914] hover:bg-[#E50914]"
          >
            {currentUser ? 'Mi Perfil' : 'Acceder'}
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-8 lg:grid-cols-3">
        {authError && (
          <div className="lg:col-span-3">
            <p role="alert" className="border border-[#E50914]/50 bg-black p-3 text-sm text-[#E50914]">
              {authError}
            </p>
          </div>
        )}
        {activeView === 'profile' && currentUser ? (
          <div className="lg:col-span-3">
            <ProfileSection
              currentUser={currentUser}
              onUpdateUser={handleProfileUpdate}
              onLogout={handleLogoutWithError}
            />
          </div>
        ) : activeView === 'forums' ? (
          <div className="lg:col-span-3">
            <ForumsSection
              currentUser={currentUser}
              onOpenAuth={() => setIsAuthOpen(true)}
              threads={threads}
              onDataChange={refreshCommunityData}
            />
          </div>
        ) : activeView === 'newspaper' ? (
          <div className="lg:col-span-3">
            <NewspaperSection
              currentUser={currentUser}
              onOpenAuth={() => setIsAuthOpen(true)}
              articles={articles}
              onDataChange={refreshCommunityData}
            />
          </div>
        ) : activeView === 'criticos' ? (
          <div className="lg:col-span-3">
            <CriticsSection
              currentUser={currentUser}
              items={items}
              onOpenAuth={() => setIsAuthOpen(true)}
            />
          </div>
        ) : (
          <>
            <div className="space-y-6 lg:col-span-2">
              <span className="text-xs font-mono text-zinc-500">
                ALGORITMO ROGUE • EN VIVO
              </span>
              <FeedSection
                currentUser={currentUser}
                onOpenAuth={() => setIsAuthOpen(true)}
                items={items}
                setItems={setItems}
              />
            </div>

            <aside className="space-y-6">
              <div className="border border-zinc-800 bg-[#121212] p-5">
                <div className="mb-4 flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#E50914]">
                  <Newspaper className="h-4 w-4" />
                  <span>EL PERIÓDICO • EDICIÓN HOY</span>
                </div>
                <ul className="space-y-4 text-sm">
                  {latestArticles.length > 0 ? (
                    latestArticles.map((article) => (
                      <li key={article.id}>
                        <button
                          type="button"
                          onClick={() => setActiveView('newspaper')}
                          className="w-full border-b border-zinc-800 pb-3 text-left transition hover:text-[#E50914]"
                        >
                          <span className="text-[11px] font-mono text-zinc-500">
                            {article.category} • {article.date}
                          </span>
                          <span className="mt-0.5 block font-semibold text-white">
                            {article.headline}
                          </span>
                        </button>
                      </li>
                    ))
                  ) : (
                    <li className="text-sm text-zinc-500">
                      No hay publicaciones todavía
                    </li>
                  )}
                </ul>
              </div>

              <div className="border border-[#E50914]/50 bg-black p-5">
                <button
                  type="button"
                  onClick={() => setActiveView('forums')}
                  className="mb-4 w-full text-left"
                >
                  <span className="block text-xs font-black uppercase tracking-wider text-[#E50914]">
                    HAY UN NUEVO FORO ABIERTO • ENTRA A CHARLAR
                  </span>
                  <span className="mt-1 block text-xs text-zinc-400">
                    Debates y conversaciones de la comunidad.
                  </span>
                </button>
                {latestThreads.length > 0 ? (
                  <ul className="space-y-3">
                    {latestThreads.map((thread) => (
                      <li key={thread.id}>
                        <button
                          type="button"
                          onClick={() => setActiveView('forums')}
                          className="w-full border-t border-zinc-800 pt-3 text-left text-sm font-semibold text-white transition hover:text-[#E50914]"
                        >
                          <span className="block text-[10px] font-mono uppercase text-zinc-500">
                            {thread.category} • {thread.upvotes} votos
                          </span>
                          <span className="mt-1 block">{thread.title}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="border-t border-zinc-800 pt-3 text-sm text-zinc-500">
                    No hay publicaciones todavía
                  </p>
                )}
              </div>
            </aside>
          </>
        )}
      </main>

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onLoginSuccess={handleLoginSuccess}
      />
    </div>
  );
}
