import { useState, useEffect, useRef } from "react";
import TopBar from "@/components/TopBar";
import LocalSongsList from "@/components/LocalSongsList";
import { Search as SearchIcon, Music2, X, MoreHorizontal, PlusCircle } from "lucide-react";
import { useSearch } from "@workspace/api-client-react";
import { useLocalMusicStore } from "@/store/useLocalMusicStore";
import { usePlayerStore, localSongToPlayable } from "@/store/usePlayerStore";
import { Link } from "wouter";


export default function Search() {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: results } = useSearch({ q: query }, { enabled: query.length > 1 });
  const { songs: localSongs, load: loadLocalSongs } = useLocalMusicStore();
  const { playSong } = usePlayerStore();

  useEffect(() => { loadLocalSongs(); }, [loadLocalSongs]);

  const localFiltered = query.trim().length > 0
    ? localSongs.filter(s =>
        s.title.toLowerCase().includes(query.toLowerCase()) ||
        s.artistName.toLowerCase().includes(query.toLowerCase()) ||
        s.albumTitle.toLowerCase().includes(query.toLowerCase())
      )
    : localSongs;

  const hasApiResults = results && (
    results.songs.length > 0 || results.artists.length > 0 || results.playlists.length > 0
  );
  const hasLocalResults = localFiltered.length > 0;
  const hasAnyResults = hasApiResults || hasLocalResults;

  return (
    <>
      {/* ── Desktop layout ──────────────────────────────────────────────────── */}
      <div className="hidden md:block">
        <TopBar />
        <div className="px-6 py-6 pb-12">
          {query.length > 0 ? (
            <div className="flex flex-col gap-6">
              {hasLocalResults && (
                <section>
                  <div className="flex items-center gap-2 mb-3">
                    <Music2 className="w-5 h-5 text-primary" />
                    <h2 className="text-xl font-bold">Local Music</h2>
                    <span className="text-sm text-muted-foreground">({localFiltered.length})</span>
                  </div>
                  <LocalSongsList filterQuery={query} />
                </section>
              )}
              {results && results.songs.length > 0 && (
                <section>
                  <h2 className="text-xl font-bold mb-3">Songs</h2>
                  <div className="flex flex-col gap-1">
                    {results.songs.slice(0, 5).map(song => (
                      <button key={song.id} className="flex items-center gap-3 p-2 rounded-md hover:bg-white/10 text-left" onClick={() => playSong(song, results.songs)}>
                        <img src={song.coverUrl} alt={song.title} className="w-10 h-10 rounded object-cover" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{song.title}</p>
                          <p className="text-xs text-muted-foreground truncate">{song.artistName}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {results && results.artists.length > 0 && (
                <section>
                  <h2 className="text-xl font-bold mb-3">Artists</h2>
                  <div className="flex flex-col gap-2">
                    {results.artists.slice(0, 4).map(artist => (
                      <Link key={artist.id} href={`/artist/${artist.id}`} className="flex items-center gap-3 p-2 rounded-md hover:bg-white/10">
                        <img src={artist.avatarUrl} alt={artist.name} className="w-12 h-12 rounded-full object-cover" />
                        <div>
                          <p className="text-sm font-semibold">{artist.name}</p>
                          <p className="text-xs text-muted-foreground">Artist</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
              {results && results.playlists.length > 0 && (
                <section>
                  <h2 className="text-xl font-bold mb-3">Playlists</h2>
                  <div className="flex flex-col gap-2">
                    {results.playlists.slice(0, 4).map(pl => (
                      <Link key={pl.id} href={`/playlist/${pl.id}`} className="flex items-center gap-3 p-2 rounded-md hover:bg-white/10">
                        <img src={pl.coverUrl} alt={pl.name} className="w-12 h-12 rounded object-cover" />
                        <div>
                          <p className="text-sm font-semibold">{pl.name}</p>
                          <p className="text-xs text-muted-foreground">Playlist</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
              {!hasAnyResults && query.length > 1 && (
                <div className="text-center py-12 text-muted-foreground">
                  <p className="text-lg font-semibold">No results for "{query}"</p>
                  <p className="text-sm mt-1">Try different keywords or check your spelling.</p>
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-8">
              {localSongs.length > 0 && (
                <section>
                  <div className="flex items-center gap-2 mb-4">
                    <Music2 className="w-6 h-6 text-primary" />
                    <h2 className="text-2xl font-bold">Your Local Music</h2>
                    <span className="text-sm text-muted-foreground">({localSongs.length})</span>
                  </div>
                  <LocalSongsList />
                </section>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ── Mobile layout: full-screen Spotify-style ────────────────────────── */}
      <div className="md:hidden flex flex-col min-h-full bg-background">
        {/* Sticky search bar */}
        <div className="sticky top-0 z-20 bg-background px-4 pt-5 pb-3 flex items-center gap-3">
          <div className="flex-1 relative">
            <div className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
              <SearchIcon className="w-4 h-4 text-muted-foreground" />
            </div>
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="What do you want to listen to?"
              className="w-full bg-[#2a2a2a] rounded-md py-2.5 pl-9 pr-8 text-sm text-foreground placeholder:text-muted-foreground outline-none"
            />
            {query.length > 0 && (
              <button
                onClick={() => { setQuery(""); inputRef.current?.focus(); }}
                className="absolute inset-y-0 right-2.5 flex items-center"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            )}
          </div>
          <button
            onClick={() => window.history.back()}
            className="text-sm font-semibold text-white shrink-0"
          >
            Cancel
          </button>
        </div>

        {/* Content */}
        {query.length > 0 ? (
          /* ── Search results ── */
          <div className="flex flex-col pb-32">
            {/* Local songs */}
            {localFiltered.map(song => (
              <button
                key={song.id}
                className="flex items-center gap-3 px-4 py-2.5 active:bg-white/5 text-left"
                onClick={() => playSong(localSongToPlayable(song), localSongs.map(localSongToPlayable))}
              >
                {song.coverDataUrl ? (
                  <img src={song.coverDataUrl} alt={song.title} className="w-12 h-12 rounded object-cover flex-shrink-0" />
                ) : (
                  <div className="w-12 h-12 rounded bg-[#2a2a2a] flex items-center justify-center flex-shrink-0">
                    <Music2 className="w-6 h-6 text-muted-foreground" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{song.title}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    Song{song.artistName && song.artistName !== "Unknown Artist" ? ` · ${song.artistName}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <div className="w-8 h-8 flex items-center justify-center text-muted-foreground">
                    <MoreHorizontal className="w-4 h-4" />
                  </div>
                  <div className="w-8 h-8 flex items-center justify-center text-muted-foreground">
                    <PlusCircle className="w-4 h-4" />
                  </div>
                </div>
              </button>
            ))}

            {/* API songs */}
            {results && results.songs.slice(0, 5).map(song => (
              <button
                key={song.id}
                className="flex items-center gap-3 px-4 py-2.5 active:bg-white/5 text-left"
                onClick={() => playSong(song, results.songs)}
              >
                <img src={song.coverUrl} alt={song.title} className="w-12 h-12 rounded object-cover flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{song.title}</p>
                  <p className="text-xs text-muted-foreground truncate">Song · {song.artistName}</p>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <div className="w-8 h-8 flex items-center justify-center text-muted-foreground">
                    <MoreHorizontal className="w-4 h-4" />
                  </div>
                  <div className="w-8 h-8 flex items-center justify-center text-muted-foreground">
                    <PlusCircle className="w-4 h-4" />
                  </div>
                </div>
              </button>
            ))}

            {/* API artists */}
            {results && results.artists.slice(0, 4).map(artist => (
              <Link key={artist.id} href={`/artist/${artist.id}`} className="flex items-center gap-3 px-4 py-2.5 active:bg-white/5">
                <img src={artist.avatarUrl} alt={artist.name} className="w-12 h-12 rounded-full object-cover flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{artist.name}</p>
                  <p className="text-xs text-muted-foreground">Artist</p>
                </div>
                <div className="w-8 h-8 flex items-center justify-center text-muted-foreground flex-shrink-0">
                  <PlusCircle className="w-4 h-4" />
                </div>
              </Link>
            ))}

            {/* API playlists */}
            {results && results.playlists.slice(0, 4).map(pl => (
              <Link key={pl.id} href={`/playlist/${pl.id}`} className="flex items-center gap-3 px-4 py-2.5 active:bg-white/5">
                <img src={pl.coverUrl} alt={pl.name} className="w-12 h-12 rounded object-cover flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{pl.name}</p>
                  <p className="text-xs text-muted-foreground">Playlist</p>
                </div>
                <div className="w-8 h-8 flex items-center justify-center text-muted-foreground flex-shrink-0">
                  <PlusCircle className="w-4 h-4" />
                </div>
              </Link>
            ))}

            {/* No results */}
            {!hasAnyResults && query.length > 1 && (
              <div className="px-4 pt-12 text-center text-muted-foreground">
                <p className="font-semibold text-foreground">No results for "{query}"</p>
                <p className="text-sm mt-1">Try different keywords or check your spelling.</p>
              </div>
            )}
          </div>
        ) : (
          /* ── Idle state: local songs + browse grid ── */
          <div className="flex flex-col pb-32">
            {localSongs.length > 0 && (
              <div className="px-4 pt-2 pb-4">
                <div className="flex items-center gap-2 mb-3">
                  <Music2 className="w-5 h-5 text-primary" />
                  <h2 className="text-base font-bold">Your Local Music</h2>
                  <span className="text-xs text-muted-foreground">({localSongs.length})</span>
                </div>
                {localSongs.map(song => (
                  <button
                    key={song.id}
                    className="w-full flex items-center gap-3 py-2.5 active:bg-white/5 text-left"
                    onClick={() => playSong(localSongToPlayable(song), localSongs.map(localSongToPlayable))}
                  >
                    {song.coverDataUrl ? (
                      <img src={song.coverDataUrl} alt={song.title} className="w-12 h-12 rounded object-cover flex-shrink-0" />
                    ) : (
                      <div className="w-12 h-12 rounded bg-[#2a2a2a] flex items-center justify-center flex-shrink-0">
                        <Music2 className="w-6 h-6 text-muted-foreground" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{song.title}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        Song{song.artistName && song.artistName !== "Unknown Artist" ? ` · ${song.artistName}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <div className="w-8 h-8 flex items-center justify-center text-muted-foreground">
                        <MoreHorizontal className="w-4 h-4" />
                      </div>
                      <div className="w-8 h-8 flex items-center justify-center text-muted-foreground">
                        <PlusCircle className="w-4 h-4" />
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

          </div>
        )}
      </div>
    </>
  );
}
