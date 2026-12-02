<script lang="ts">
	import { onMount } from "svelte";
	import { musicConfig } from "@/config";
	import type { MusicPlaylist } from "@/data/music-playlists";

	let { playlists }: { playlists: MusicPlaylist[] } = $props();
	const pageSize = 12;
	let query = $state("");
	let page = $state(1);
	let hydrated = $state(false);
	let selectedPlaylist = $state<MusicPlaylist | null>(null);
	let root = $state<HTMLDivElement>();
	let searchInput = $state<HTMLInputElement>();

	const filteredPlaylists = $derived.by(() => {
		const term = query.trim().toLocaleLowerCase();
		return term
			? playlists.filter((playlist) => playlist.title.toLocaleLowerCase().includes(term))
			: playlists;
	});
	const pageCount = $derived(Math.max(1, Math.ceil(filteredPlaylists.length / pageSize)));
	const visiblePlaylists = $derived(filteredPlaylists.slice((page - 1) * pageSize, page * pageSize));

	onMount(() => {
		hydrated = true;
		for (const image of root?.querySelectorAll<HTMLImageElement>("img") ?? []) {
			if (image.complete && image.naturalWidth === 0) image.hidden = true;
		}
	});

	function search(event: Event) {
		query = (event.currentTarget as HTMLInputElement).value;
		page = 1;
	}

	function clearSearch() {
		query = "";
		page = 1;
		searchInput?.focus();
	}

	function selectPlaylist(event: MouseEvent, playlist: MusicPlaylist) {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		if (!musicConfig.enable) return;
		event.preventDefault();
		selectedPlaylist = playlist;
		document.dispatchEvent(new CustomEvent("music:playlist", {
			detail: { id: playlist.id, title: playlist.title },
		}));
	}
</script>

<div bind:this={root}>
	<div class="mb-5 flex flex-wrap items-center gap-3">
		<label for="music-library-search" class="sr-only">搜索歌单标题</label>
		<input
			bind:this={searchInput}
			id="music-library-search"
			type="search"
			value={query}
			oninput={search}
			disabled={!hydrated}
			placeholder="搜索歌单标题…"
			class="text-90 h-10 min-w-0 flex-1 rounded-lg border border-[var(--line-divider)] bg-[var(--license-block-bg)] px-3 text-sm outline-none focus:border-[var(--primary)] disabled:opacity-50"
		/>
		<button type="button" onclick={clearSearch} disabled={!hydrated || !query} class="btn-regular h-10 rounded-lg px-3 text-xs font-medium active:scale-95 disabled:pointer-events-none disabled:opacity-40">清空搜索</button>
		<p class="text-50 w-full text-xs" role="status">共 {filteredPlaylists.length} 个歌单</p>
	</div>

	{#if visiblePlaylists.length > 0}
		<ul class="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 sm:gap-4" aria-label="歌单列表">
			{#each visiblePlaylists as playlist (playlist.id)}
				<li class="min-w-0">
					<a
						href={playlist.url}
						target="_blank"
						rel="noopener noreferrer"
						onclick={(event) => selectPlaylist(event, playlist)}
						title={playlist.title}
						aria-current={selectedPlaylist?.id === playlist.id ? "true" : undefined}
						class="music-card group block h-full rounded-xl border border-transparent bg-[var(--license-block-bg)] p-2 transition hover:bg-[var(--btn-regular-bg-hover)] active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)] sm:p-3"
					>
						<span class="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg bg-[var(--btn-regular-bg)]">
							<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="h-10 w-10 text-[var(--primary)] opacity-50" aria-hidden="true">
								<path d="M9 18V5l12-2v13M9 9l12-2" />
								<ellipse cx="6" cy="18" rx="3" ry="2" />
								<ellipse cx="18" cy="16" rx="3" ry="2" />
							</svg>
							<img src={playlist.coverUrl} alt="" width="360" height="360" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror={(event) => { (event.currentTarget as HTMLImageElement).hidden = true; }} class="absolute inset-0 h-full w-full object-cover" />
						</span>
						<h3 class="text-90 mt-3 line-clamp-2 min-h-10 break-words text-sm font-medium leading-5 transition group-hover:text-[var(--primary)]" title={playlist.title}>{playlist.title}</h3>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-50 py-10 text-center text-sm">没有找到匹配的歌单。</p>
	{/if}

	<nav class="mt-6 flex flex-wrap items-center justify-center gap-3" aria-label="歌单分页">
		<button type="button" onclick={() => { page = Math.max(1, page - 1); }} disabled={!hydrated || page === 1} class="btn-regular h-9 rounded-lg px-3 text-xs font-medium active:scale-95 disabled:pointer-events-none disabled:opacity-40">上一页</button>
		<span class="text-75 text-sm" aria-live="polite" aria-atomic="true">第 {page} / {pageCount} 页</span>
		<button type="button" onclick={() => { page = Math.min(pageCount, page + 1); }} disabled={!hydrated || page === pageCount} class="btn-regular h-9 rounded-lg px-3 text-xs font-medium active:scale-95 disabled:pointer-events-none disabled:opacity-40">下一页</button>
	</nav>
</div>

<style>
	.music-card[aria-current="true"] {
		border-color: var(--primary);
	}
</style>
