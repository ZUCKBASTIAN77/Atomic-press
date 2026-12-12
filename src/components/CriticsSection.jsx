import { useState } from 'react';
import { Award, ShieldCheck, User } from 'lucide-react';

export default function CriticsSection({
  currentUser,
  items = [],
  onOpenAuth,
}) {
  const [applied, setApplied] = useState(false);

  const allReviews = items.flatMap((item) =>
    (item.comments || []).map((comment) => ({
      ...comment,
      mapTitle: item.title,
      game: item.game,
      rogueScore: item.rogueScore,
    })),
  );

  const criticsMap = new Map();
  if (currentUser) {
    criticsMap.set(currentUser.username, {
      username: currentUser.username,
      rankTitle: currentUser.rankTitle,
      pagerankWeight: currentUser.pagerankWeight,
      favoriteGame: currentUser.favoriteGame || 'Counter-Strike 2',
      avatarUrl: currentUser.avatarUrl || '',
      reviewsCount: allReviews.filter(
        (review) => review.author === currentUser.username,
      ).length,
    });
  }

  allReviews.forEach((review) => {
    if (!criticsMap.has(review.author)) {
      const pagerankWeight =
        review.rank === 'Crítico Verificado'
          ? 2.5
          : review.rank === 'Analista Senior'
            ? 1.5
            : 1;

      criticsMap.set(review.author, {
        username: review.author,
        rankTitle: review.rank,
        pagerankWeight,
        favoriteGame: review.game,
        avatarUrl: '',
        reviewsCount: allReviews.filter(
          (entry) => entry.author === review.author,
        ).length,
      });
    }
  });

  const rankedCritics = Array.from(criticsMap.values()).sort(
    (first, second) =>
      second.pagerankWeight - first.pagerankWeight ||
      second.reviewsCount - first.reviewsCount,
  );

  const handleApply = () => {
    if (!currentUser) {
      if (onOpenAuth) onOpenAuth();
      return;
    }

    setApplied(true);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-5">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-black uppercase tracking-widest text-[#E50914]">
            <Award className="h-4 w-4" />
            <span>Sistema de Autoridad • PageRank</span>
          </div>
          <h2 className="text-3xl font-black uppercase tracking-tight">
            Directorio de Críticos
          </h2>
          <p className="text-sm text-zinc-400">
            Jugadores verificados cuyo criterio tiene mayor peso matemático en
            el Algoritmo Rogue.
          </p>
        </div>

        <button
          type="button"
          onClick={handleApply}
          disabled={applied}
          className={`cursor-pointer px-4 py-2 text-xs font-black uppercase tracking-wider transition ${
            applied
              ? 'border border-zinc-700 bg-zinc-900 text-zinc-400'
              : 'bg-[#E50914] text-white hover:bg-red-700'
          }`}
        >
          {applied ? 'Solicitud Enviada' : 'Postularme como Crítico'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          {
            rank: 'Explorador',
            weight: '1.0x',
            description:
              'Usuario registrado. Sus votos y pruebas suman impulso inicial.',
          },
          {
            rank: 'Analista Senior',
            weight: '1.5x',
            description:
              'Reseñador constante con análisis técnicos sin spam.',
          },
          {
            rank: 'Crítico Verificado',
            weight: '2.5x',
            description:
              'Élite editorial de Atomic Press. Su voto acelera el Sello Atomic.',
          },
        ].map((tier) => (
          <div
            key={tier.rank}
            className="border border-zinc-800 bg-[#121212] p-4"
          >
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-black uppercase text-white">
                {tier.rank}
              </span>
              <span className="font-mono text-xs font-bold text-[#E50914]">
                Peso {tier.weight}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-zinc-400">
              {tier.description}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-4 border border-zinc-800 bg-[#121212] p-5">
          <h3 className="text-xs font-black uppercase tracking-wider text-zinc-400">
            Perfiles con Autoridad Activa
          </h3>
          {rankedCritics.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">
              Inicia sesión o escribe tu primera reseña en el News Feed para
              aparecer en el directorio.
            </p>
          ) : (
            <div className="space-y-3">
              {rankedCritics.map((critic, index) => (
                <div
                  key={critic.username}
                  className="flex items-center justify-between border border-zinc-800/80 bg-black p-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-bold text-zinc-500">
                      #{index + 1}
                    </span>
                    <div className="flex h-9 w-9 items-center justify-center overflow-hidden border border-zinc-700 bg-zinc-900">
                      {critic.avatarUrl ? (
                        <img
                          src={critic.avatarUrl}
                          alt={`Avatar de ${critic.username}`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <User className="h-4 w-4 text-[#E50914]" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                        <span>{critic.username}</span>
                        <ShieldCheck className="h-3.5 w-3.5 text-[#E50914]" />
                      </div>
                      <div className="text-[11px] text-zinc-500">
                        {critic.rankTitle} • {critic.reviewsCount} reseñas
                      </div>
                    </div>
                  </div>
                  <div className="border border-[#E50914]/40 bg-[#E50914]/10 px-2.5 py-1 font-mono text-xs font-black text-[#E50914]">
                    {critic.pagerankWeight}x
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4 border border-zinc-800 bg-[#121212] p-5">
          <h3 className="text-xs font-black uppercase tracking-wider text-zinc-400">
            Últimas Críticas Publicadas
          </h3>
          {allReviews.length === 0 ? (
            <p className="py-6 text-center text-xs text-zinc-500">
              Aún no se han publicado reseñas en los mapas. Comenta un mapa en
              el News Feed para destacarlo aquí.
            </p>
          ) : (
            <div className="space-y-3">
              {allReviews.slice(0, 6).map((review) => (
                <div
                  key={review.id}
                  className="space-y-1 border-l-2 border-[#E50914] bg-zinc-950 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-3 text-zinc-400">
                    <span className="font-bold text-white">
                      {review.author}{' '}
                      <span className="font-normal text-zinc-500">sobre</span>{' '}
                      {review.mapTitle}
                    </span>
                    <span className="shrink-0 font-mono text-[#E50914]">
                      {review.game}
                    </span>
                  </div>
                  <p className="text-zinc-300">&quot;{review.text}&quot;</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
