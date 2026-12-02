<script lang="ts">
	import { onMount, tick } from "svelte";
	import { musicConfig } from "@/config";
	import type { MusicConfig } from "@/types/config";
	import {
		activeLyricIndex,
		DEFAULT_METING_APIS,
		fetchMusicText,
		loadMetingPlaylist,
		MUSIC_PREFERENCES_KEY,
		nextTrackIndex,
		normalizeTracks,
		parseLrc,
		playlistId,
		playlistSelection,
		readMusicPreferences,
		safeMusicUrl,
		type LyricLine,
		type PlaybackMode,
		type PlayerTrack,
		type PlaylistSelection,
	} from "@/utils/music";

	const config: MusicConfig = musicConfig;
	const apis = [...new Set([config.api || DEFAULT_METING_APIS[0], ...(config.fallbackApis ?? DEFAULT_METING_APIS)])];
	const modeLabels: Record<PlaybackMode, string> = { list: "列表循环", single: "单曲循环", shuffle: "随机播放" };
	let root = $state<HTMLDivElement>();
	let trigger = $state<HTMLButtonElement>();
	let panel = $state<HTMLElement>();
	let panelHeading = $state<HTMLHeadingElement>();
	let lyricsBox = $state<HTMLDivElement>();
	let audio = $state<HTMLAudioElement>();
	let open = $state(false);
	let queue = $state<PlayerTrack[]>(normalizeTracks(config.tracks));
	let playlist = $state<PlaylistSelection | null>(null);
	let loadedPlaylistId = "";
	let loadingPlaylist = $state(false);
	let playlistError = $state("");
	let currentIndex = $state(0);
	let playing = $state(false);
	let buffering = $state(false);
	let pendingPlayback = false;
	let currentTime = $state(0);
	let duration = $state(0);
	let volume = $state(0.65);
	let muted = $state(false);
	let mode = $state<PlaybackMode>("list");
	let showLyrics = $state(config.showLyrics ?? true);
	let queueOpen = $state(false);
	let query = $state("");
	let playbackError = $state("");
	let notice = $state("");
	let lyrics = $state<LyricLine[]>([]);
	let lyricsStatus = $state("暂无歌词");
	let lyricsFailed = $state(false);
	let preferencesReady = $state(false);
	let playlistController: AbortController | undefined;
	let lyricsController: AbortController | undefined;
	let playbackTimer: ReturnType<typeof setTimeout> | undefined;
	let playlistRevision = 0;
	let trackRevision = 0;
	let playRevision = 0;
	let lyricsRevision = 0;
	let installedSource = "";
	let mounted = false;
		let initialized = false;
	const track = $derived(queue[currentIndex]);
	const sourceUrl = $derived(track?.sourceUrl ?? (playlist ? `https://music.163.com/#/playlist?id=${playlist.id}` : ""));
	const lyricIndex = $derived(activeLyricIndex(lyrics, currentTime));
	const filteredQueue = $derived.by(() => {
		const term = query.trim().toLocaleLowerCase();
		return queue.map((item, index) => ({ item, index })).filter(({ item }) =>
			!term || `${item.title} ${item.artist}`.toLocaleLowerCase().includes(term),
		);
	});

	$effect(() => {
		if (audio) {
			audio.volume = volume;
			audio.muted = muted;
		}
		if (!preferencesReady) return;
		try {
			localStorage.setItem(MUSIC_PREFERENCES_KEY, JSON.stringify({ volume, muted, mode, showLyrics }));
		} catch {}
	});

	$effect(() => {
		if (open && panel && !panel.matches(":popover-open")) panel.showPopover();
	});

	$effect(() => {
		const index = lyricIndex;
		if (!open || !showLyrics || index < 0 || !lyricsBox) return;
		void tick().then(() => {
			if (!open || !showLyrics || index !== lyricIndex) return;
			const line = lyricsBox?.querySelector<HTMLElement>(`[data-line="${index}"]`);
			if (line && lyricsBox) lyricsBox.scrollTop = line.offsetTop - (lyricsBox.clientHeight - line.clientHeight) / 2;
		});
	});

	onMount(() => {
		if (!config.enable) return;
		mounted = true;
		const defaults = readMusicPreferences({ volume: config.volume }, { volume: 0.65, muted: false, mode: "list", showLyrics: config.showLyrics ?? true });
		let preferences = defaults;
		try {
			preferences = readMusicPreferences(JSON.parse(localStorage.getItem(MUSIC_PREFERENCES_KEY) ?? "null"), defaults);
		} catch {
			preferences = defaults;
		}
		volume = preferences.volume;
		muted = preferences.muted;
		mode = preferences.mode;
		showLyrics = preferences.showLyrics;
		preferencesReady = true;
		const closeOutside = (event: PointerEvent) => {
			if (event.target instanceof Node && !root?.contains(event.target)) open = false;
		};
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape" && open) closePanel();
		};
		const selectPlaylist = (event: Event) => {
			const selection = playlistSelection((event as CustomEvent<unknown>).detail);
			if (!selection) return;
			open = true;
			void tick().then(() => panelHeading?.focus({ preventScroll: true }));
			void openPlaylist(selection, true);
		};
		document.addEventListener("pointerdown", closeOutside);
		document.addEventListener("keydown", closeOnEscape);
		document.addEventListener("music:playlist", selectPlaylist);
		const releaseMediaSession = installMediaSession();
		return () => {
			mounted = false;
			playlistRevision += 1;
			stopTrack();
			playlistController?.abort();
			document.removeEventListener("pointerdown", closeOutside);
			document.removeEventListener("keydown", closeOnEscape);
			document.removeEventListener("music:playlist", selectPlaylist);
			releaseMediaSession();
		};
	});

		function togglePanel() {
			open = !open;
			if (!open || initialized) return;
			initialized = true;
			const defaultId = playlistId(config.defaultPlaylistId);
			if (config.mode === "netease" && defaultId) {
				void openPlaylist({ id: defaultId, title: "网易云歌单" }, false);
			} else if (queue.length) {
				void selectTrack(0, false);
			}
		}

	function closePanel() {
		open = false;
		trigger?.focus({ preventScroll: true });
	}

	function timeLabel(seconds: number): string {
		if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
		return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
	}

	function clearPlaybackTimer() {
		clearTimeout(playbackTimer);
		playbackTimer = undefined;
	}

	function pause() {
		playRevision += 1;
		pendingPlayback = false;
		buffering = false;
		clearPlaybackTimer();
		audio?.pause();
		playing = false;
		updateMediaState();
	}

	function stopTrack() {
		trackRevision += 1;
		lyricsRevision += 1;
		lyricsController?.abort();
		pause();
		installedSource = "";
		if (audio) {
			audio.removeAttribute("src");
			audio.load();
		}
		currentTime = 0;
		duration = 0;
		lyrics = [];
		lyricsFailed = false;
		lyricsStatus = "暂无歌词";
	}

	async function openPlaylist(selection: PlaylistSelection, autoplay: boolean, force = false) {
			initialized = true;
		if (!force && loadedPlaylistId === selection.id && queue.length && !loadingPlaylist) {
			playlist = selection;
			if (autoplay && !playing) {
				if (playbackError) await selectTrack(currentIndex);
				else await play();
			}
			return;
		}
		playlistController?.abort();
		const controller = new AbortController();
		playlistController = controller;
		const revision = ++playlistRevision;
		stopTrack();
		playlist = selection;
		loadedPlaylistId = "";
		queue = [];
		query = "";
		currentIndex = 0;
		loadingPlaylist = true;
		playlistError = "";
		playbackError = "";
		notice = "";
		clearMediaMetadata();
		try {
			const tracks = await loadMetingPlaylist(selection.id, apis, controller.signal);
			if (!mounted || controller.signal.aborted || revision !== playlistRevision) return;
			queue = tracks;
			loadedPlaylistId = selection.id;
			loadingPlaylist = false;
			await selectTrack(0, autoplay);
		} catch (error) {
			if (!mounted || controller.signal.aborted || revision !== playlistRevision) return;
			playlistError = error instanceof Error ? error.message : "歌单载入失败，请稍后重试。";
		} finally {
			if (revision === playlistRevision) loadingPlaylist = false;
		}
	}

	async function selectTrack(index: number, autoplay = true) {
		if (!queue.length || loadingPlaylist) return;
		stopTrack();
		const revision = trackRevision;
		currentIndex = ((index % queue.length) + queue.length) % queue.length;
		playbackError = "";
		notice = "";
		await tick();
		if (!mounted || revision !== trackRevision || !audio || !track) return;
		audio.src = track.url;
		installedSource = track.url;
		audio.load();
		updateMediaMetadata();
		if (showLyrics) void loadLyrics(track, revision);
		if (autoplay) await play();
	}

	function armPlaybackTimeout() {
		if (playbackTimer) return;
		const revision = trackRevision;
		const attempt = playRevision;
		playbackTimer = setTimeout(() => {
			if (revision !== trackRevision || attempt !== playRevision || !pendingPlayback) return;
			pause();
			playbackError = "音频载入超时，请手动重试或前往网易云收听。";
		}, 8_000);
	}

	async function play() {
		if (!audio || !track || loadingPlaylist) return;
		if (installedSource !== track.url) {
			await selectTrack(currentIndex, true);
			return;
		}
		const revision = trackRevision;
		const attempt = ++playRevision;
		pendingPlayback = true;
		buffering = true;
		playbackError = "";
		notice = "";
		clearPlaybackTimer();
		armPlaybackTimeout();
		try {
			await audio.play();
		} catch (error) {
			if (!mounted || revision !== trackRevision || attempt !== playRevision) return;
			pause();
			if (error instanceof DOMException && error.name === "NotAllowedError") {
				notice = "浏览器阻止了自动播放，请点击播放按钮。";
			} else {
				playbackError = "这首曲目暂时无法播放，可能受网络、登录或版权限制。请手动重试或前往网易云。";
			}
		}
	}

	function togglePlayback() {
		if (playing || buffering) pause();
		else if (playbackError) void selectTrack(currentIndex);
		else void play();
	}

	function moveTrack(direction: number) {
		void selectTrack(nextTrackIndex(currentIndex, queue.length, mode, direction));
	}

	function finishTrack() {
		if (!audio?.ended || !pendingPlayback || playbackError || duration <= 0) return;
		clearPlaybackTimer();
		if (mode === "single") {
			seekTo(0);
			void play();
		} else moveTrack(1);
	}

	function isCurrentAudio(): boolean {
		return Boolean(mounted && audio && installedSource && audio.src === installedSource && track?.url === installedSource);
	}

	function onPlaying() {
		if (!isCurrentAudio() || !audio || audio.paused) return;
		if (!pendingPlayback) {
			audio.pause();
			return;
		}
		playing = true;
		buffering = false;
		playbackError = "";
		clearPlaybackTimer();
		updateMediaState();
	}

	function onPause() {
		if (isCurrentAudio() && audio?.paused && !audio.ended) pause();
	}

	function onWaiting() {
		if (!isCurrentAudio() || !pendingPlayback || audio?.paused) return;
		buffering = true;
		armPlaybackTimeout();
	}

	function onAudioError() {
		if (!isCurrentAudio() || !audio?.error) return;
		pause();
		playbackError = "音频不可用或受登录、付费及版权限制。可手动重试，也可前往网易云收听。";
	}

	function seekTo(seconds: number) {
		if (!audio || !Number.isFinite(seconds) || !duration) return;
		audio.currentTime = Math.max(0, Math.min(duration, seconds));
		currentTime = audio.currentTime;
		updateMediaPosition();
	}

	function readDuration() {
		if (!isCurrentAudio()) return;
		duration = audio && Number.isFinite(audio.duration) ? audio.duration : 0;
		updateMediaPosition();
	}

	async function loadLyrics(item: PlayerTrack, revision: number) {
		lyricsController?.abort();
		const request = ++lyricsRevision;
		const controller = new AbortController();
		lyricsController = controller;
		lyrics = [];
		lyricsFailed = false;
		lyricsStatus = item.lrc ? "正在载入歌词…" : "暂无歌词";
		if (!item.lrc) return;
		try {
			const inline = /^\s*\[/.test(item.lrc) || /[\r\n]/.test(item.lrc);
			const url = inline ? undefined : safeMusicUrl(item.lrc);
			if (!inline && !url) throw new Error("歌词地址不受支持。");
			let text = inline ? item.lrc : await fetchMusicText(url as string, controller.signal);
			if (!mounted || controller.signal.aborted || revision !== trackRevision || request !== lyricsRevision) return;
			if (/^\s*\{/.test(text)) {
				const payload = JSON.parse(text);
				text = typeof payload?.lrc?.lyric === "string" ? payload.lrc.lyric : typeof payload?.lyric === "string" ? payload.lyric : "";
			}
			lyrics = parseLrc(text);
			lyricsStatus = lyrics.length ? "" : "暂无时间轴歌词";
		} catch (error) {
			if (!mounted || controller.signal.aborted || revision !== trackRevision || request !== lyricsRevision) return;
			lyricsFailed = true;
			lyricsStatus = error instanceof Error ? `歌词载入失败：${error.message}` : "歌词载入失败，请重试。";
		}
	}

	function toggleLyrics() {
		showLyrics = !showLyrics;
		if (showLyrics && track && !lyrics.length) void loadLyrics(track, trackRevision);
		if (!showLyrics) {
			lyricsRevision += 1;
			lyricsController?.abort();
		}
	}

	function cycleMode() {
		mode = mode === "list" ? "single" : mode === "single" ? "shuffle" : "list";
	}

	function updateMediaState() {
		if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
		navigator.mediaSession.playbackState = playing ? "playing" : track ? "paused" : "none";
	}

	function updateMediaPosition() {
		if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
		try {
			if (duration > 0) navigator.mediaSession.setPositionState?.({ duration, playbackRate: audio?.playbackRate || 1, position: Math.max(0, Math.min(duration, currentTime)) });
			else navigator.mediaSession.setPositionState?.();
		} catch {}
	}

	function updateMediaMetadata() {
		if (typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined" || !track) return;
		try {
			navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.artist, album: playlist?.title ?? "", artwork: track.cover ? [{ src: track.cover }] : [] });
		} catch {}
		updateMediaState();
		updateMediaPosition();
	}

	function clearMediaMetadata() {
		if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
		navigator.mediaSession.metadata = null;
		navigator.mediaSession.playbackState = "none";
		updateMediaPosition();
	}

	function installMediaSession(): () => void {
		if (!("mediaSession" in navigator)) return () => {};
		const installed: MediaSessionAction[] = [];
		const handlers: Partial<Record<MediaSessionAction, MediaSessionActionHandler>> = {
			play: () => { if (playbackError) void selectTrack(currentIndex); else void play(); },
			pause,
			stop: pause,
			previoustrack: () => moveTrack(-1),
			nexttrack: () => moveTrack(1),
			seekbackward: (details) => seekTo(currentTime - (details.seekOffset ?? 10)),
			seekforward: (details) => seekTo(currentTime + (details.seekOffset ?? 10)),
			seekto: (details) => seekTo(details.seekTime ?? currentTime),
		};
		for (const [action, handler] of Object.entries(handlers)) {
			try {
				navigator.mediaSession.setActionHandler(action as MediaSessionAction, handler);
				installed.push(action as MediaSessionAction);
			} catch {}
		}
		return () => {
			for (const action of installed) {
				try { navigator.mediaSession.setActionHandler(action, null); } catch {}
			}
			clearMediaMetadata();
		};
	}
</script>

{#snippet icon(name: string)}
	<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		{#if name === "music"}<path d="M9 18V5l11-2v13M9 8l11-2" /><ellipse cx="6" cy="18" rx="3" ry="2.5" /><ellipse cx="17" cy="16" rx="3" ry="2.5" />
		{:else if name === "play"}<path d="m9 5 11 7-11 7Z" />
		{:else if name === "pause"}<path d="M8 5v14M16 5v14" />
		{:else if name === "previous"}<path d="M5 5v14m14-14L8 12l11 7Z" />
		{:else if name === "next"}<path d="M19 5v14M5 5l11 7-11 7Z" />
		{:else if name === "volume"}<path d="m11 5-6 4H2v6h3l6 4Zm4 3a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
		{:else if name === "muted"}<path d="m11 5-6 4H2v6h3l6 4Zm5 4 6 6m0-6-6 6" />
		{:else if name === "repeat"}<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3" />
		{:else if name === "repeat-one"}<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4m14-1v2a3 3 0 0 1-3 3H3m8-7 2-1v5" />
		{:else if name === "shuffle"}<path d="m17 3 4 4-4 4m0 2 4 4-4 4M3 7h3c5 0 7 10 12 10h3M3 17h3c2 0 4-3 5-5m3-3c1-1 2-2 4-2h3" />
		{:else if name === "list"}<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
		{:else if name === "lyrics"}<path d="M4 4h16M4 9h12M4 14h16M4 19h12" />
		{:else if name === "refresh"}<path d="M20 7v5h-5M4 17v-5h5m10-5a8 8 0 0 0-13-2L4 8m16 8-2 3a8 8 0 0 1-13-2" />
		{:else if name === "close"}<path d="m6 6 12 12M6 18 18 6" />{/if}
	</svg>
{/snippet}

{#if config.enable}
	<div bind:this={root} class="music-player relative z-50">
		<button bind:this={trigger} type="button" class="btn-plain scale-animation relative rounded-lg w-11 h-11 active:scale-90" aria-label={playing ? "音乐正在播放，打开播放器" : "打开音乐播放器"} aria-expanded={open} aria-controls="site-music-panel" onclick={togglePanel}>
			{@render icon("music")}
			{#if playing}<span class="playing-dot absolute bottom-2 right-2 size-1.5 rounded-full bg-[var(--primary)]" aria-hidden="true"></span>{/if}
		</button>
		{#if open}
			<section bind:this={panel} id="site-music-panel" popover="manual" class="music-panel card-base float-panel p-4" aria-labelledby="site-music-heading" aria-busy={loadingPlaylist}>
				<div class="mb-3 flex items-center justify-between gap-3">
					<h2 id="site-music-heading" bind:this={panelHeading} tabindex="-1" class="text-90 min-w-0 truncate font-bold text-sm" title={playlist?.title}>{playlist?.title ?? "音乐"}</h2>
					<div class="flex shrink-0 items-center gap-1">
						{#if playlist && !loadingPlaylist}
							<button type="button" class="btn-plain rounded-lg p-1.5 active:scale-90" aria-label="重新载入歌单" title="重新载入歌单" onclick={() => { if (playlist) void openPlaylist(playlist, false, true); }}>{@render icon("refresh")}</button>
						{/if}
						<button type="button" class="btn-plain rounded-lg p-1.5 active:scale-90" aria-label="收起播放器" onclick={closePanel}>{@render icon("close")}</button>
					</div>
				</div>
				{#if loadingPlaylist}
					<p class="text-50 rounded-xl bg-[var(--license-block-bg)] px-4 py-5 text-sm text-center" role="status">正在载入歌单…</p>
				{:else if playlistError}
					<p class="text-50 rounded-xl bg-[var(--license-block-bg)] px-4 py-4 text-xs leading-6" role="status">{playlistError}</p>
					<button type="button" class="btn-regular mt-3 w-full rounded-lg px-3 py-2 text-sm active:scale-95" onclick={() => { if (playlist) void openPlaylist(playlist, true, true); }}>重试载入歌单</button>
				{:else if track}
					<div class="flex items-center gap-3">
						<div class="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--btn-regular-bg)] text-[var(--primary)]">
							{@render icon("music")}
							{#if track.cover}{#key track.cover}<img src={track.cover} alt="" width="128" height="128" decoding="async" referrerpolicy="no-referrer" class="absolute inset-0 size-full object-cover" onerror={(event) => { (event.currentTarget as HTMLImageElement).hidden = true; }} />{/key}{/if}
						</div>
						<div class="min-w-0 flex-1">
							<h3 class="text-90 line-clamp-2 break-words font-bold text-base" title={track.title}>{track.title}</h3>
							<p class="text-50 mt-1 truncate text-xs" title={track.artist}>{track.artist}</p>
						</div>
					</div>
					<div class="my-4">
						<label for="music-progress" class="sr-only">播放进度</label>
						<input id="music-progress" type="range" min="0" max={duration || 1} step="0.1" value={Math.min(currentTime, duration || 0)} disabled={!duration} oninput={(event) => seekTo(Number(event.currentTarget.value))} aria-valuetext={`${timeLabel(currentTime)} / ${timeLabel(duration)}`} class="music-range w-full" />
						<div class="text-30 mt-1 flex justify-between text-[0.65rem] tabular-nums"><span>{timeLabel(currentTime)}</span><span>{timeLabel(duration)}</span></div>
					</div>
					<div class="flex items-center justify-between gap-2">
						<button type="button" class="btn-plain rounded-lg p-2 active:scale-90" aria-label={`当前${modeLabels[mode]}，切换播放模式`} title={modeLabels[mode]} onclick={cycleMode}>{@render icon(mode === "single" ? "repeat-one" : mode === "shuffle" ? "shuffle" : "repeat")}</button>
						<div class="flex items-center gap-2">
							<button type="button" class="btn-plain rounded-lg p-2 active:scale-90" aria-label="上一首" onclick={() => moveTrack(-1)}>{@render icon("previous")}</button>
							<button type="button" class="btn-regular rounded-full p-3 active:scale-90" aria-label={playing ? "暂停" : buffering ? "取消缓冲" : "播放"} onclick={togglePlayback}>{@render icon(playing || buffering ? "pause" : "play")}</button>
							<button type="button" class="btn-plain rounded-lg p-2 active:scale-90" aria-label="下一首" onclick={() => moveTrack(1)}>{@render icon("next")}</button>
						</div>
						<button type="button" class="btn-plain rounded-lg p-2 active:scale-90" aria-label="展开或收起播放队列" aria-expanded={queueOpen} aria-controls="site-music-queue" onclick={() => { queueOpen = !queueOpen; }}>{@render icon("list")}</button>
					</div>
					<div class="text-50 mt-2 flex items-center justify-between gap-3 text-[0.65rem]"><span>{modeLabels[mode]}</span><span role="status">{buffering ? "正在缓冲…" : playing ? "正在播放" : "已暂停"}</span></div>
					<div class="mt-3 flex items-center gap-3 border-t border-[var(--line-divider)] pt-3">
						<button type="button" class="btn-plain shrink-0 rounded-lg p-1.5 active:scale-90" aria-label={muted ? "取消静音" : "静音"} aria-pressed={muted} onclick={() => { muted = !muted; }}>{@render icon(muted || volume === 0 ? "muted" : "volume")}</button>
						<label for="music-volume" class="sr-only">音量</label>
						<input id="music-volume" class="music-range min-w-0 flex-1" type="range" min="0" max="1" step="0.01" value={volume} oninput={(event) => { volume = Number(event.currentTarget.value); muted = false; }} aria-valuetext={`${Math.round(volume * 100)}%`} />
						<span class="text-30 w-8 text-right text-[0.65rem] tabular-nums">{Math.round(volume * 100)}%</span>
						<button type="button" class="btn-plain shrink-0 rounded-lg p-1.5 active:scale-90" aria-label={showLyrics ? "隐藏歌词" : "显示歌词"} aria-pressed={showLyrics} onclick={toggleLyrics}>{@render icon("lyrics")}</button>
					</div>
					{#if notice}<p class="text-50 mt-3 text-xs leading-6" role="status">{notice}</p>{/if}
					{#if playbackError}
						<p class="text-50 mt-3 text-xs leading-6" role="status">{playbackError}</p>
						<button type="button" class="btn-regular mt-2 w-full rounded-lg px-3 py-2 text-xs active:scale-95" onclick={() => { void selectTrack(currentIndex); }}>重试当前歌曲</button>
					{/if}
					{#if showLyrics}
						<div class="mt-4 border-t border-[var(--line-divider)] pt-3">
							{#if lyrics.length}
								<div bind:this={lyricsBox} class="lyrics-box relative h-36 overflow-y-auto overscroll-contain rounded-lg bg-[var(--license-block-bg)] px-2 py-3" aria-label="歌词，点击可跳转播放时间">
									{#each lyrics as line, index}
										<button type="button" data-line={index} class="lyric-line block w-full rounded-lg px-2 py-2 text-center text-xs leading-5" aria-current={lyricIndex >= 0 && line.time === lyrics[lyricIndex].time ? "true" : undefined} disabled={!duration} title={`跳转到 ${timeLabel(line.time)}`} onclick={() => seekTo(line.time)}>{line.text || "♪"}</button>
									{/each}
								</div>
							{:else}
								<p class="text-50 py-2 text-center text-xs leading-5" role="status">{lyricsStatus}</p>
								{#if lyricsFailed}<button type="button" class="btn-plain mx-auto rounded-lg px-3 py-2 text-xs" onclick={() => { if (track) void loadLyrics(track, trackRevision); }}>重试歌词</button>{/if}
							{/if}
						</div>
					{/if}
					{#if queueOpen}
						<section id="site-music-queue" class="mt-4 border-t border-[var(--line-divider)] pt-3" aria-label="播放队列">
							<label for="music-queue-search" class="sr-only">搜索歌曲或歌手</label>
							<input id="music-queue-search" type="search" bind:value={query} placeholder="搜索歌曲或歌手…" class="text-90 h-9 w-full rounded-lg border border-[var(--line-divider)] bg-[var(--license-block-bg)] px-3 text-xs outline-none focus:border-[var(--primary)]" />
							<p class="text-50 mt-2 text-[0.65rem]" role="status">{filteredQueue.length} / {queue.length} 首</p>
							<ol class="mt-2 max-h-48 space-y-1 overflow-y-auto overscroll-contain">
								{#each filteredQueue as { item, index } (index)}
									<li><button type="button" class="queue-track btn-plain !justify-start w-full gap-2 rounded-lg px-2 py-2 text-left text-xs" aria-current={index === currentIndex ? "true" : undefined} title={`${item.title} · ${item.artist}`} onclick={() => { void selectTrack(index); }}><span class="text-30 w-6 shrink-0 text-[0.65rem] tabular-nums">{String(index + 1).padStart(2, "0")}</span><span class="min-w-0 flex-1"><span class="block truncate">{item.title}</span><span class="text-50 mt-1 block truncate text-[0.65rem]">{item.artist}</span></span></button></li>
								{/each}
							</ol>
							{#if !filteredQueue.length}<p class="text-50 py-4 text-center text-xs">没有找到匹配的歌曲。</p>{/if}
						</section>
					{/if}
				{:else}
					<p class="text-50 rounded-xl bg-[var(--license-block-bg)] px-4 py-4 text-sm text-center">暂无曲目，可从歌单页选择歌单。</p>
				{/if}
				{#if sourceUrl}<a href={sourceUrl} target="_blank" rel="noopener noreferrer" class="link-underline text-50 mt-4 inline-block text-xs">去网易云收听 ↗</a>{/if}
			</section>
		{/if}
		<audio bind:this={audio} preload="none" crossorigin="anonymous" onplaying={onPlaying} onpause={onPause} onwaiting={onWaiting} onstalled={() => { if ((audio?.readyState ?? 0) < 3) onWaiting(); }} ontimeupdate={() => { if (isCurrentAudio()) { currentTime = audio?.currentTime ?? 0; updateMediaPosition(); } }} onloadedmetadata={readDuration} ondurationchange={readDuration} onended={finishTrack} onerror={onAudioError}></audio>
	</div>
{/if}

<style>
	.music-panel { position: fixed; inset: 5.25rem 1rem auto; width: auto; margin: 0; border: 0; color: inherit; max-height: calc(100dvh - 6.25rem - env(safe-area-inset-bottom, 0px)); overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain; background: var(--float-panel-bg); }
	.music-panel, .lyrics-box, .music-panel ol { scrollbar-width: thin; scrollbar-color: var(--line-divider) transparent; }
	@media (min-width: 640px) { .music-panel { left: auto; right: max(1rem, calc((100vw - var(--page-width)) / 2 + 3.5rem)); width: 24rem; max-width: calc(100vw - 2rem); } }
	.music-range { height: 1.25rem; appearance: none; cursor: pointer; background: transparent; accent-color: var(--primary); }
	.music-range::-webkit-slider-runnable-track { height: 3px; border-radius: 2px; background: var(--line-divider); }
	.music-range::-moz-range-track { height: 3px; border-radius: 2px; background: var(--line-divider); }
	.music-range::-webkit-slider-thumb { width: 12px; height: 12px; margin-top: -4.5px; appearance: none; border-radius: 50%; background: var(--primary); }
	.music-range::-moz-range-thumb { width: 12px; height: 12px; border: 0; border-radius: 50%; background: var(--primary); }
	.music-range:disabled { cursor: default; opacity: 0.35; }
	.playing-dot { animation: music-breath 2.8s ease-in-out infinite; }
	.queue-track[aria-current="true"], .lyric-line[aria-current="true"] { color: var(--primary); background: var(--page-bg); }
	.lyric-line { color: var(--btn-content); opacity: 0.65; transition: color 0.2s, opacity 0.2s, background 0.2s; }
	.lyric-line[aria-current="true"] { opacity: 1; font-weight: 700; }
	.lyric-line:enabled:hover { color: var(--primary); opacity: 1; }
	.lyric-line:disabled { cursor: default; }
	@keyframes music-breath { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.95; } }
	@media (prefers-reduced-motion: reduce) { .playing-dot { animation: none; } .lyric-line { transition: none; } }
</style>
