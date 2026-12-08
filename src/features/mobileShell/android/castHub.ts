import { isInOrbitSession } from '@/store/orbitRuntime';
import { useCastModes, useCastQueueView } from './castQueueView';
import { savePlayQueue } from '@/lib/api/subsonicPlayQueue';
import { createCastPresence } from './castPresence';
import { findServerByIdOrIndexKey } from '@/lib/server/serverLookup';
import { useAuthStore } from '@/store/authStore';
import { receiverCoverUrl, useCastCover } from './castCover';
import type { Track } from '@/lib/media/trackTypes';
import { currentServerKeys, pausePhoneForCast, hubArtwork, hubBrowse, hubPlayableTracks, hubQueueWindow, resolveQueueMove, resolveQueuePlayIndex, toHubWsUrl, useHubStore } from '@/features/hub';
import { buildInfiniteQueueCandidates, queueTrackIdentityKey, applyMappedQueue, registerCastQueueAdd, registerCastTrackSelection, resolveQueueTrack, usePlayerStore } from '@/features/playback';
import { buildStreamUrl, buildStreamUrlForServer } from '@/lib/api/subsonicStreamUrl';
import { googleCast } from './googleCast';

const key = 'psysonic.castHub';

/**
 * The hub's `castId` for a receiver: the first 32 hex digits of the SHA-256 of its Cast device
 * ID, the same on every phone, so the hub lists a receiver once (hub docs/PROTOCOL.md).
 */
export async function castIdOf(deviceId: string | undefined): Promise<string | undefined> {
  if (!deviceId) return undefined;
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(deviceId));
    return Array.from(new Uint8Array(digest).slice(0, 16), byte => byte.toString(16).padStart(2, '0')).join('');
  } catch {
    return undefined;
  }
}
export function startCastHub() {
  const native = window.PsysonicGoogleCast;
  if (!native) return;
  const peers = new Map<string, WebSocket>();
  const send = (route: string, message: unknown) => {
    const socket = peers.get(route);
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  };
  type Song = { albumId?: string; coverArt?: string; album?: string; trackId: string; title?: string; artist?: string; durationSec?: number; positionSec?: number };
  let target = '';
  let song: Song | undefined;
  let mediaUrl = '';
  let confirmedPosition = 0;
  const presence = createCastPresence();
  let streamServer: string | undefined;
  function recordServer(serverId?: string) {
    streamServer = (serverId && findServerByIdOrIndexKey(serverId)?.id) || useAuthStore.getState().activeServerId || undefined;
  }
  let selecting = false;
  let previous = '';
  let yielding = false;
  let endingRoute = '';
  let deadline = 0;
  let queueIndex = -1;
  let { shuffle, repeat } = useCastModes.getState();
  let pausePhone = true;
  let castQueue: Track[] = [];
  let queueSent = '';
  let coverRequest: { socket?: WebSocket; song: Song; retryAt: number } | undefined;
  function publishCover(route: string, current: Song) {
    const peer = peers.get(route);
    const socket = peer?.readyState === WebSocket.OPEN ? peer : undefined;
    const coverArt = current.coverArt || castQueue[queueIndex]?.coverArt;
    if (!coverArt) return;
    if (coverRequest && coverRequest.socket === socket && coverRequest.song === current && Date.now() < coverRequest.retryAt) return;
    const request = { socket, song: current, retryAt: Infinity };
    coverRequest = request;
    void hubArtwork(coverArt, 400).then(art => {
      if (request !== coverRequest || song !== current || route !== target) return;
      if (art) {
        useCastCover.setState({ contentId: mediaUrl, url: `data:${art.mime};base64,${art.data}` });
        if (socket && peers.get(route) === socket) send(route, { t: 'cover', trackId: current.trackId, ...art });
      }
      else request.retryAt = Date.now() + 30000;
    });
  }
  function captureQueue() {
    castQueue = usePlayerStore.getState().queueItems.map(ref => resolveQueueTrack(ref));
    queueIndex = castQueue.findIndex(t => t.id === song?.trackId);
    queueSent = '';
  }
  function loadReceiver(current: Song, position: number) {
    const url = mediaUrl;
    const route = target;
    const load = (artworkUrl: string) => {
      if (song !== current || mediaUrl !== url || googleCast.getState().routeId !== route) return;
      native!.load(url, current.title ?? '', position, current.artist ?? '', current.album ?? '', artworkUrl, current.durationSec ?? 0);
    };
    load(receiverCoverUrl(streamServer, current.coverArt || castQueue[queueIndex]?.coverArt));
  }
  function loadIndex(index: number) {
    const track = castQueue[index];
    if (!track) return;
    queueIndex = index;
    confirmedPosition = 0;
    song = { albumId: track.albumId, coverArt: track.coverArt, album: track.album, trackId: track.id, title: track.title, artist: track.artist, durationSec: track.duration, positionSec: 0 };
    recordServer(track.serverId);
    mediaUrl = track.serverId ? buildStreamUrlForServer(track.serverId, track.id, 0, 'mp3') : buildStreamUrl(track.id, 0, 'mp3');
    loadReceiver(song, 0);
  }
  const playIndex = (index: number) => {
    if (!yielding && target && googleCast.getState().routeId === target) loadIndex(index);
  };
  const unregisterSelection = registerCastTrackSelection((track, queue, index) => {
    const route = googleCast.getState().routeId;
    if (!route || yielding || (selecting && route !== target)) return false;
    target = route;
    const tracks = queue?.length ? queue : castQueue;
    const matches = (item: Track) => item.id === track.id && (!track.serverId || !item.serverId || item.serverId === track.serverId);
    const at = index !== undefined && tracks[index] && matches(tracks[index]) ? index : tracks.findIndex(matches);
    castQueue = at < 0 ? [track] : tracks.slice();
    loadIndex(at < 0 ? 0 : at);
    return true;
  });
  function insertPlayNext(tracks: Track[]) {
    let index = queueIndex + 1;
    if (useAuthStore.getState().preservePlayNextOrder) {
      while (castQueue[index]?.playNextAdded) index++;
    }
    const tagged = tracks.map(track => ({ ...track, playNextAdded: true as const }));
    castQueue = [...castQueue.slice(0, index), ...tagged, ...castQueue.slice(index)];
    if (!song && castQueue.length) loadIndex(0);
  }
  const unregisterQueueAdd = registerCastQueueAdd((tracks, mode) => {
    const route = googleCast.getState().routeId;
    if (!route) return false;
    if (!yielding && route !== endingRoute && route === target && tracks.length) {
      if (mode === 'next') insertPlayNext(tracks);
      else {
        castQueue = [...castQueue, ...tracks];
        if (!song) loadIndex(0);
      }
    }
    return true;
  });
  let extendingSong: Song | undefined;
  async function step(direction: number, automatic = false) {
    if (!song) return;
    const infinite = direction > 0 && repeat === 0 && useAuthStore.getState().infiniteQueueEnabled && !isInOrbitSession();
    if (queueIndex < 0 || (castQueue.length === 1 && !infinite && !(automatic && repeat === 2))) {
      const current = song;
      const albumId = current.albumId ?? (await hubPlayableTracks('song', current.trackId).catch(() => []))[0]?.albumId;
      const tracks = albumId ? await hubPlayableTracks('album', albumId).catch(() => []) : [];
      if (current !== song || googleCast.getState().routeId !== target) return;
      const at = tracks.findIndex(track => track.id === current.trackId);
      if (at >= 0) { castQueue = tracks; queueIndex = at; }
    }
    if (queueIndex < 0) return;
    let index = queueIndex + direction;
    if (automatic && repeat === 2) index = queueIndex;
    else if (shuffle && direction > 0 && castQueue.length > 1) index = (queueIndex + 1 + Math.floor(Math.random() * (castQueue.length - 1))) % castQueue.length;
    else if (repeat === 1) index = (index + castQueue.length) % castQueue.length;
    if (!automatic && index < 0) native!.control('seek', 0);
    else if (index >= castQueue.length && infinite && streamServer) {
      const current = song;
      if (extendingSong === current) return;
      extendingSong = current;
      const server = streamServer;
      const seed = castQueue[queueIndex];
      const identities = new Set(castQueue.map(track => queueTrackIdentityKey(track.id, track.serverId ?? server)));
      try {
        const tracks = await buildInfiniteQueueCandidates(seed, server, identities, 5);
        if (!tracks.length || song !== current || yielding || googleCast.getState().routeId !== target) return;
        const next = queueIndex + 1;
        castQueue = [...castQueue, ...tracks];
        loadIndex(next);
      } catch {
        // Leave the current queue intact if recommendations are unavailable.
      } finally {
        if (extendingSong === current) extendingSong = undefined;
      }
    } else loadIndex(index);
  }
  function command(action: string, value: number) {
    if (action === 'next' || action === 'prev') step(action === 'next' ? 1 : -1);
    else if (action === 'shuffle') { shuffle = !!value; useCastModes.setState({ shuffle }); }
    else if (action === 'repeat') { repeat = value === 1 || value === 2 ? value : 0; useCastModes.setState({ repeat }); }
    else native!.control(action, value);
  }
  const onCommand = (event: Event) => {
    const { action, value } = (event as CustomEvent<{ action: string; value: number }>).detail;
    command(action, value);
  };
  function localSong(): Song | undefined {
    const p = usePlayerStore.getState();
    const t = p.currentTrack;
    return t && { albumId: t.albumId, coverArt: t.coverArt, album: t.album, trackId: t.id, title: t.title, artist: t.artist, durationSec: t.duration, positionSec: p.currentTime } || undefined;
  }
  function connect(route: string, name: string, castDeviceId?: string) {
    const config = useHubStore.getState();
    if (!config.enabled || !config.joined || config.status !== 'connected' || !config.url || !config.token) return;
    let ws: WebSocket;
    try {
      const url = toHubWsUrl(config.url);
      if (!url) return;
      ws = new WebSocket(url);
    } catch { return; }
    peers.set(route, ws);
    const idKey = key + '.route.' + route;
    const id = localStorage.getItem(idKey) || crypto.randomUUID();
    localStorage.setItem(idKey, id);
    // Same server keys as this phone, so the hub only offers the receiver to devices
    // that use the same music server and account.
    ws.onopen = async () => {
      const [server, castId] = await Promise.all([
        currentServerKeys().catch(() => [] as string[]),
        castIdOf(castDeviceId),
      ]);
      if (peers.get(route) !== ws) return;
      console.info(`[cast] announcing ${name} to the hub, castId ${castId ?? 'none'}`);
      send(route, { t: 'hello', v: 1, deviceId: id, kind: 'phone', name, groupCapable: false,
        castFrom: config.deviceName || 'Psysonic Android', castId, token: config.token, server });
    };
    ws.onclose = () => { if (peers.get(route) === ws) peers.delete(route); };
    let edits = Promise.resolve();
    ws.onmessage = async event => {
      if (peers.get(route) !== ws) return;
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.t === 'browse') {
        try { send(route, { t: 'browse-result', rid: msg.rid, result: await hubBrowse(msg.req) }); }
        catch { send(route, { t: 'browse-result', rid: msg.rid, error: 'lookup_failed' }); }
      } else if (msg.t === 'art-request') {
        const art = await hubArtwork(msg.coverArt, Number(msg.size) || 160);
        send(route, { t: 'art', rid: msg.rid, ...art });
      } else if (msg.t === 'takeover') {
        song = msg.state?.trackId ? msg.state : localSong();
        if (!song) { send(route, { t: 'takeover-failed', reason: 'queue_unavailable' }); return; }
        const currentIndex = castQueue.findIndex(t => t.id === song?.trackId);
        if (route === target && currentIndex >= 0) queueIndex = currentIndex;
        else captureQueue();
        target = route; selecting = true; mediaUrl = ''; deadline = Date.now() + 20000;
        native!.select(route);
      } else if (msg.t === 'yield') {
        const state = googleCast.getState();
        if (yielding) return;
        if (route !== state.routeId || !song || !streamServer || state.contentId !== mediaUrl) {
          send(route, { t: 'yielded', ok: false, reason: 'queue_unavailable' });
          return;
        }
        const current = song;
        const server = streamServer;
        const ids = castQueue.filter(track => !track.serverId ||
          findServerByIdOrIndexKey(track.serverId)?.id === server).map(track => track.id);
        if (!ids.includes(current.trackId)) ids.unshift(current.trackId);
        yielding = true;
        native!.control('pause', 0);
        const position = state.position ?? 0;
        try {
          await savePlayQueue(ids, current.trackId, Math.round(position * 1000), server);
          if (song !== current || googleCast.getState().routeId !== route || peers.get(route) !== ws) return;
          send(route, { t: 'state', state: { ...current, positionSec: position, playing: false, volume: state.volume } });
          send(route, { t: 'yielded', ok: true });
          endingRoute = route;
          target = ''; song = undefined; mediaUrl = '';
          native!.endSession();
        } catch {
          send(route, { t: 'yielded', ok: false, reason: 'queue_save_failed' });
        } finally {
          yielding = false;
        }
      } else if (msg.t === 'command' && route === target) {
        const args = msg.args || {};
        if (msg.action === 'playItem') {
          edits = edits.then(async () => {
            const tracks = await hubPlayableTracks(args.kind, args.id);
            if (!tracks.length || route !== target || peers.get(route) !== ws) return;
            if (args.mode === 'add') castQueue = [...castQueue, ...tracks];
            else if (args.mode === 'next') insertPlayNext(tracks);
            else { castQueue = tracks; loadIndex(resolveQueuePlayIndex(tracks, args.index, undefined) >= 0 ? args.index : 0); }
          }).catch(() => {});
          return;
        }
        if (msg.action === 'playIndex') return loadIndex(resolveQueuePlayIndex(castQueue, args.index, args.trackId));
        if (msg.action === 'moveQueue') {
          const move = resolveQueueMove(castQueue, args.from, args.to, args.trackId);
          if (move) {
            const current = castQueue[queueIndex];
            castQueue = castQueue.slice();
            castQueue.splice(move.to, 0, castQueue.splice(move.from, 1)[0]);
            queueIndex = castQueue.indexOf(current);
          }
          return;
        }
        command(msg.action, Number(msg.args?.positionSec ?? msg.args?.volume ?? 0));
      }
    };
  }
  function reset() {
    for (const ws of peers.values()) ws.close();
    peers.clear();
    queueSent = '';
  }
  let finishedSong: Song | undefined;
  function onFinished(state: ReturnType<typeof googleCast.getState>) {
    if (yielding || !song || !state.finished || state.routeId !== target || state.contentId !== mediaUrl || finishedSong === song) return;
    presence.stop();
    finishedSong = song;
    void step(1, true);
  }
  const stopMediaUpdates = googleCast.subscribe(onFinished);
  const tick = () => {
    const state = googleCast.getState();
    const routes = state.routes ?? [];
    for (const [route, ws] of peers) if (!routes.some(r => r.id === route)) { peers.delete(route); ws.close(); }
    for (const r of routes) if (!peers.has(r.id)) connect(r.id, r.name, r.deviceId);
    if (selecting && Date.now() > deadline) {
      send(target, { t: 'takeover-failed', reason: 'cast_timeout' });
      selecting = false; target = ''; song = undefined; mediaUrl = '';
    }
    const route = state.routeId;
    if (!route && state.status === 'connecting') return;
    if (previous && previous !== route) {
      useCastQueueView.setState({ queue: null });
      const handedOff = endingRoute === previous;
      endingRoute = '';
      presence.stop();
      send(previous, { t: 'cast-ended' });
      // Leave the hub with this receiver and let the next tick announce it again as a fresh,
      // inactive device. A hub without `cast-ended` would otherwise keep it active and playing,
      // and this phone would stay its remote control.
      const ended = peers.get(previous);
      if (ended) { peers.delete(previous); ended.close(); }
      if (!route && state.status !== 'connecting' && !handedOff && !yielding && !selecting && song && streamServer) {
        const current = castQueue[queueIndex];
        if (current?.id === song.trackId) {
          if (usePlayerStore.getState().isPlaying) pausePhoneForCast();
          applyMappedQueue(castQueue, { current: current.id, position: Math.round(confirmedPosition * 1000), songs: [] },
            streamServer, true, 0);
        }
      }
      pausePhone = true;
      if (!selecting) {
        if (route && song && mediaUrl) {
          target = route;
          loadReceiver(song, confirmedPosition);
        } else {
          target = ''; song = undefined; mediaUrl = '';
        }
      }
    }
    previous = route || '';
    if (!route || yielding || (selecting && route !== target)) return;
    if (!target && !song && previous === route && endingRoute === route) return;
    if (!target) { target = route; song = localSong(); captureQueue(); }
    if (target !== route || !song) return;
    if (!mediaUrl) {
      const track = usePlayerStore.getState().currentTrack;
      recordServer(track?.id === song.trackId ? track.serverId : undefined);
      mediaUrl = track?.serverId && track.id === song.trackId
        ? buildStreamUrlForServer(track.serverId, song.trackId, 0, 'mp3') : buildStreamUrl(song.trackId, 0, 'mp3');
      confirmedPosition = song.positionSec ?? 0;
      loadReceiver(song, confirmedPosition);
    }
    if (pausePhone && (state.contentId === mediaUrl || state.playing !== true)) {
      pausePhone = false;
      pausePhoneForCast();
    }
    if (state.contentId !== mediaUrl) return;
    confirmedPosition = state.position ?? confirmedPosition;
    if (!state.finished) presence.update(streamServer, song.trackId, !!state.playing, state.position ?? 0);
    if (state.playing) {
      selecting = false;
    }
    const visible = useCastQueueView.getState().queue;
    if (visible?.tracks !== castQueue || visible.index !== queueIndex) {
      useCastQueueView.setState({ queue: { tracks: castQueue, index: queueIndex, playIndex } });
    }
    const queue = hubQueueWindow(castQueue, queueIndex);
    const serialized = JSON.stringify(queue);
    if (serialized !== queueSent && peers.get(route)?.readyState === WebSocket.OPEN) {
      send(route, { t: 'queue', queue });
      queueSent = serialized;
    }
    send(route, { t: 'state', state: { ...song, positionSec: state.position, playing: state.playing, volume: state.volume } });
    publishCover(route, song);
    onFinished(state);
  };
  window.addEventListener('psysonic:cast-command', onCommand);
  // Positions only change during a session; route changes arrive as events anyway.
  const timer = setInterval(() => { if (googleCast.getState().status !== 'disconnected') native.refresh(); tick(); }, 1500);
  // The receiver list is only needed to offer receivers in the hub's Play On list.
  const hubWantsReceivers = () => {
    const hub = useHubStore.getState();
    return hub.enabled && hub.joined && hub.status === 'connected';
  };
  native.discover?.(hubWantsReceivers());
  const unsubscribe = useHubStore.subscribe((state, last) => {
    if (state.enabled !== last.enabled || state.joined !== last.joined || state.status !== last.status ||
        state.url !== last.url || state.token !== last.token || state.deviceName !== last.deviceName) {
      reset();
      native.discover?.(hubWantsReceivers());
    }
  });
  return () => { useCastQueueView.setState({ queue: null }); presence.stop(); stopMediaUpdates(); song = undefined; useCastCover.setState({ contentId: undefined, url: undefined }); unregisterSelection(); unregisterQueueAdd(); window.removeEventListener('psysonic:cast-command', onCommand); clearInterval(timer); unsubscribe(); native.discover?.(false); reset(); };
}
