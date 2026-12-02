<script lang="ts">
	import { onMount, tick } from "svelte";
	import { musicConfig } from "@/config";

	const tracks = musicConfig.tracks;
	let root = $state<HTMLDivElement>();
	let trigger = $state<HTMLButtonElement>();
	let audio = $state<HTMLAudioElement>();
	let open = $state(false);
	let currentIndex = $state(0);
	let playing = $state(false);
	let currentTime = $state(0);
	let duration = $state(0);
	let volume = $state(0.65);
	let muted = $state(false);
	let repeatOne = $state(false);
	let playlistOpen = $state(false);
	let error = $state("");
	let playbackRequest = 0;
	const track = $derived(tracks[currentIndex]);

	$effect(() => {
		if (audio) {
			audio.volume = volume;
			audio.muted = muted;
		}
	});

	onMount(() => {
		if (!musicConfig.enable) return;
		const closeOutside = (event: PointerEvent) => {
			if (event.target instanceof Node && !root?.contains(event.target)) open = false;
		};
		const closeOnEscape = (event: KeyboardEvent) => {
			if (event.key === "Escape" && open) {
				open = false;
				trigger?.focus();
			}
		};
			const pauseForExternalPlayback = () => {
				playbackRequest += 1;
				audio?.pause();
			};
		document.addEventListener("pointerdown", closeOutside);
		document.addEventListener("keydown", closeOnEscape);
			document.addEventListener("music:external-playback", pauseForExternalPlayback);
		return () => {
			document.removeEventListener("pointerdown", closeOutside);
			document.removeEventListener("keydown", closeOnEscape);
				document.removeEventListener("music:external-playback", pauseForExternalPlayback);
			audio?.pause();
		};
	});

	function timeLabel(seconds: number): string {
		if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
		return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
	}

	async function play() {
		if (!audio) return;
		const request = ++playbackRequest;
		error = "";
		try {
			await audio.play();
		} catch {
			if (request === playbackRequest) error = "暂时无法播放，请检查音频地址后重试。";
		}
	}

	function togglePlayback() {
		if (!audio) return;
		if (audio.paused) void play();
		else {
			playbackRequest += 1;
			audio.pause();
		}
	}

	async function selectTrack(index: number) {
		if (!tracks.length) return;
		playbackRequest += 1;
		currentIndex = (index + tracks.length) % tracks.length;
		currentTime = 0;
		duration = 0;
		error = "";
		await tick();
		audio?.load();
		await play();
	}

	function seek(event: Event) {
		if (audio && Number.isFinite(duration) && duration > 0) {
			audio.currentTime = Number((event.currentTarget as HTMLInputElement).value);
			currentTime = audio.currentTime;
		}
	}

	function readDuration() {
		duration = audio && Number.isFinite(audio.duration) ? audio.duration : 0;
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
		{:else if name === "list"}<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
		{:else if name === "close"}<path d="m6 6 12 12M6 18 18 6" />{/if}
	</svg>
{/snippet}

{#if musicConfig.enable}
	<div bind:this={root} class="music-player relative z-50">
		<button bind:this={trigger} type="button" class="btn-plain scale-animation relative rounded-lg w-11 h-11 active:scale-90" aria-label={playing ? "音乐正在播放，打开播放器" : "打开音乐播放器"} aria-expanded={open} aria-controls="site-music-panel" onclick={() => { open = !open; }}>
			{@render icon("music")}
			{#if playing}<span class="playing-dot absolute bottom-2 right-2 size-1.5 rounded-full bg-[var(--primary)]" aria-hidden="true"></span>{/if}
		</button>
		{#if open}
				<section id="site-music-panel" class="music-panel card-base float-panel fixed inset-x-4 top-[5.25rem] w-auto sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-3 sm:w-[19rem] sm:max-w-[calc(100vw-2rem)] p-4" aria-label="音乐播放器">
				<div class="mb-3 flex items-center justify-between gap-3">
					<p class="text-90 font-bold text-sm">音乐</p>
					<button type="button" class="btn-plain rounded-lg p-1.5 active:scale-90" aria-label="收起播放器" onclick={() => { open = false; trigger?.focus(); }}>{@render icon("close")}</button>
				</div>
				{#if track}
					<h2 class="text-90 font-bold truncate text-base" title={track.title}>{track.title}</h2>
					<p class="text-50 mt-1 truncate text-xs">{track.artist || "未知歌手"}</p>
					<div class="my-4">
						<label for="music-progress" class="sr-only">播放进度</label>
						<input id="music-progress" type="range" min="0" max={duration || 1} step="0.1" value={Math.min(currentTime, duration || 0)} disabled={!duration} oninput={seek} aria-valuetext={`${timeLabel(currentTime)} / ${timeLabel(duration)}`} class="music-range w-full" />
						<div class="text-30 mt-1 flex justify-between text-[0.65rem] tabular-nums"><span>{timeLabel(currentTime)}</span><span>{timeLabel(duration)}</span></div>
					</div>
					<div class="flex items-center justify-between gap-2">
						<button type="button" class="btn-plain rounded-lg p-2 active:scale-90" aria-label={repeatOne ? "当前单曲循环，切换列表循环" : "当前列表循环，切换单曲循环"} aria-pressed={repeatOne} onclick={() => { repeatOne = !repeatOne; }}>{@render icon(repeatOne ? "repeat-one" : "repeat")}</button>
						<div class="flex items-center gap-2">
							<button type="button" class="btn-plain rounded-lg p-2 active:scale-90" aria-label="上一首" onclick={() => { void selectTrack(currentIndex - 1); }}>{@render icon("previous")}</button>
							<button type="button" class="btn-regular rounded-full p-3 active:scale-90" aria-label={playing ? "暂停" : "播放"} onclick={togglePlayback}>{@render icon(playing ? "pause" : "play")}</button>
							<button type="button" class="btn-plain rounded-lg p-2 active:scale-90" aria-label="下一首" onclick={() => { void selectTrack(currentIndex + 1); }}>{@render icon("next")}</button>
						</div>
						<button type="button" class="btn-plain rounded-lg p-2 active:scale-90" aria-label="展开或收起歌单" aria-expanded={playlistOpen} aria-controls="site-music-playlist" onclick={() => { playlistOpen = !playlistOpen; }}>{@render icon("list")}</button>
					</div>
					<div class="mt-4 flex items-center gap-3 border-t border-[var(--line-divider)] pt-3">
						<button type="button" class="btn-plain shrink-0 rounded-lg p-1.5 active:scale-90" aria-label={muted ? "取消静音" : "静音"} aria-pressed={muted} onclick={() => { muted = !muted; }}>{@render icon(muted || volume === 0 ? "muted" : "volume")}</button>
						<label for="music-volume" class="sr-only">音量</label>
						<input id="music-volume" class="music-range min-w-0 flex-1" type="range" min="0" max="1" step="0.01" bind:value={volume} aria-valuetext={`${Math.round(volume * 100)}%`} />
					</div>
					{#if error}<p class="text-50 mt-3 text-xs leading-6" role="status">{error}</p>{/if}
					{#if playlistOpen}
						<ol id="site-music-playlist" class="mt-4 max-h-48 space-y-1 overflow-y-auto border-t border-[var(--line-divider)] pt-3">
							{#each tracks as item, index}
								<li><button type="button" class="btn-plain !justify-start w-full gap-2 rounded-lg px-2 py-2 text-left text-xs" aria-current={index === currentIndex ? "true" : undefined} onclick={() => { void selectTrack(index); }}><span class="text-30 w-4 shrink-0 text-[0.65rem] tabular-nums">{String(index + 1).padStart(2, "0")}</span><span class="min-w-0 truncate">{item.title}</span></button></li>
							{/each}
						</ol>
					{/if}
				{:else}
					<p class="text-50 rounded-xl bg-[var(--license-block-bg)] px-4 py-4 text-sm text-center">暂无曲目</p>
				{/if}
			</section>
		{/if}
		{#if track}
				<audio bind:this={audio} src={track.url} preload="none" loop={repeatOne} onplay={() => { playing = true; document.dispatchEvent(new CustomEvent("music:local-playback")); }} onpause={() => { playing = false; }} ontimeupdate={() => { currentTime = audio?.currentTime ?? 0; }} onloadedmetadata={readDuration} ondurationchange={readDuration} onended={() => { void selectTrack(currentIndex + 1); }} onerror={() => { playing = false; error = "这首曲目暂时无法播放，请检查音频地址。"; }}></audio>
		{/if}
	</div>
{/if}

<style>
	.music-panel { z-index: 60; background: var(--float-panel-bg); }
	.music-range { height: 1rem; appearance: none; cursor: pointer; background: transparent; accent-color: var(--primary); }
	.music-range::-webkit-slider-runnable-track { height: 2px; border-radius: 1px; background: var(--line-divider); }
	.music-range::-moz-range-track { height: 2px; border-radius: 1px; background: var(--line-divider); }
	.music-range::-webkit-slider-thumb { width: 8px; height: 8px; margin-top: -3px; appearance: none; border-radius: 50%; background: var(--primary); }
	.music-range::-moz-range-thumb { width: 8px; height: 8px; border: 0; border-radius: 50%; background: var(--primary); }
	.music-range:disabled { cursor: default; opacity: 0.35; }
	.playing-dot { animation: music-breath 2.8s ease-in-out infinite; }
	[aria-current="true"] { color: var(--primary); background: var(--page-bg); }
	@keyframes music-breath { 0%, 100% { opacity: 0.45; } 50% { opacity: 0.95; } }
	@media (prefers-reduced-motion: reduce) { .playing-dot { animation: none; } }
</style>
