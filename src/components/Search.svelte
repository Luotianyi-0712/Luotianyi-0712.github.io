<script lang="ts">
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "./LocalIcon.svelte";
import { onMount, tick } from "svelte";
import type { Pagefind, SearchResult } from "@/global";

type SearchStatus = "idle" | "loading" | "results" | "empty" | "unavailable";

const resultLimit = 8;
let query = "";
let results: SearchResult[] = [];
let status: SearchStatus = "idle";
let hasMoreResults = false;
let selectedIndex = -1;
let panelOpen = false;
let panelInputVisible = false;
let isComposing = false;
let mounted = false;
let restoringFocus = false;
let requestVersion = 0;
let searchTimer: ReturnType<typeof setTimeout> | undefined;
let previousFocus: HTMLElement | null = null;
let desktopInput: HTMLInputElement;
let panelInput: HTMLInputElement;
let searchPanel: HTMLDivElement;

const mountPanel = (panel: HTMLDivElement) => {
	document.body.append(panel);
	return { destroy: () => panel.remove() };
};

const search = async (keyword: string, version: number): Promise<void> => {
	if (!mounted || version !== requestVersion) return;
	let pagefindPromise: Promise<Pagefind> | undefined;
	let timeoutTimer: ReturnType<typeof setTimeout> | undefined;
	try {
		if (import.meta.env.DEV || !window.loadPagefind) {
			throw new Error("Pagefind is unavailable");
		}
		pagefindPromise = window.loadPagefind();
		const timeout = new Promise<never>((_resolve, reject) => {
			timeoutTimer = setTimeout(() => reject(new Error("Search timed out")), 20_000);
		});
		function waitFor<Value>(operation: Promise<Value>) {
			return Promise.race([operation, timeout]);
		}
		const pagefind = await waitFor(pagefindPromise);
		if (!mounted || version !== requestVersion) return;
		if (!keyword) {
			status = "idle";
			return;
		}
		const response = await waitFor(pagefind.search(keyword));
		if (!mounted || version !== requestVersion) return;
		const searchResults = await waitFor(Promise.all(
			response.results.slice(0, resultLimit).map((item) => item.data()),
		));
		if (!mounted || version !== requestVersion) return;
		results = searchResults;
		hasMoreResults = response.results.length > resultLimit;
		status = results.length ? "results" : "empty";
	} catch {
		if (!mounted || version !== requestVersion) return;
		requestVersion += 1;
		if (pagefindPromise && window.pagefindPromise === pagefindPromise) {
			window.pagefindPromise = undefined;
		}
		status = "unavailable";
	} finally {
		clearTimeout(timeoutTimer);
	}
};

const scheduleSearch = () => {
	clearTimeout(searchTimer);
	requestVersion += 1;
	results = [];
	hasMoreResults = false;
	selectedIndex = -1;
	const keyword = query.trim();
	if (!keyword || isComposing) {
		status = "idle";
		return;
	}
	status = "loading";
	const version = requestVersion;
	searchTimer = setTimeout(() => void search(keyword, version), 200);
};

const prepareSearch = () => {
	if (!mounted || status === "loading" || status === "results" || status === "empty") return;
	if (query.trim()) {
		scheduleSearch();
		return;
	}
	status = "loading";
	void search("", requestVersion);
};

const handleInput = (event: Event) => {
	if (!(event.currentTarget instanceof HTMLInputElement)) return;
	query = event.currentTarget.value;
	scheduleSearch();
	if (!panelOpen && event.currentTarget === desktopInput) {
		void openPanel(false, desktopInput);
	}
};

const startComposition = () => {
	isComposing = true;
	scheduleSearch();
};

const endComposition = (event: CompositionEvent) => {
	isComposing = false;
	handleInput(event);
};

const openPanel = async (
	focusInput: boolean,
	triggerFocus: HTMLElement | null = null,
) => {
	if (!panelOpen) {
		previousFocus =
			triggerFocus ??
			(document.activeElement instanceof HTMLElement
				? document.activeElement
				: null);
		panelInputVisible = focusInput;
	} else if (focusInput) {
		panelInputVisible = true;
	}
	panelOpen = true;
	prepareSearch();
	await tick();
	if (!mounted || !panelOpen || !searchPanel?.isConnected) return;
	searchPanel.classList.remove("float-panel-closed");
	if (
		typeof searchPanel.showPopover === "function" &&
		!searchPanel.matches(":popover-open")
	) {
		searchPanel.showPopover();
	}
	if (focusInput) panelInput.focus({ preventScroll: true });
};

const closePanel = (restoreFocus = false) => {
	if (!panelOpen) return;
	panelOpen = false;
	selectedIndex = -1;
	if (
		typeof searchPanel?.hidePopover === "function" &&
		searchPanel.matches(":popover-open")
	) {
		searchPanel.hidePopover();
	}
	if (restoreFocus && previousFocus?.isConnected) {
		restoringFocus = true;
		previousFocus.focus({ preventScroll: true });
		restoringFocus = false;
	}
	previousFocus = null;
};

const handleDesktopFocus = (event: FocusEvent) => {
	if (restoringFocus || panelOpen) return;
	const triggerFocus =
		event.relatedTarget instanceof HTMLElement ? event.relatedTarget : desktopInput;
	void openPanel(false, triggerFocus);
};

const togglePanel = (event: MouseEvent) => {
	if (panelOpen) {
		closePanel(true);
		return;
	}
	void openPanel(
		true,
		event.currentTarget instanceof HTMLElement ? event.currentTarget : null,
	);
};

const isSearchTarget = (target: EventTarget | null) =>
	target instanceof Node &&
	(searchPanel?.contains(target) ||
		document.getElementById("search-bar")?.contains(target) ||
		document.getElementById("search-switch")?.contains(target));

const handleOutsideInteraction = (event: Event) => {
	if (panelOpen && !isSearchTarget(event.target)) closePanel();
};

const handleNavigation = () => closePanel();

const handleKeydown = (event: KeyboardEvent) => {
	if (event.isComposing || isComposing || event.keyCode === 229) return;
	if (
		(event.ctrlKey || event.metaKey) &&
		event.key.toLowerCase() === "k" &&
		!event.altKey
	) {
		event.preventDefault();
		void openPanel(true);
		return;
	}
	if (!panelOpen) return;
	if (event.key === "Escape") {
		event.preventDefault();
		event.stopPropagation();
		closePanel(true);
		return;
	}
	if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
	const target = event.target;
	const isResultLink = target instanceof HTMLAnchorElement && searchPanel.contains(target);
	if (target !== desktopInput && target !== panelInput && !isResultLink) return;
	if (!results.length) return;
	if (event.key === "ArrowDown" || event.key === "ArrowUp") {
		event.preventDefault();
		const direction = event.key === "ArrowDown" ? 1 : -1;
		selectedIndex =
			selectedIndex < 0
				? direction > 0 ? 0 : results.length - 1
				: (selectedIndex + direction + results.length) % results.length;
		const selectedLink = searchPanel.querySelector<HTMLAnchorElement>(
			`#search-result-${selectedIndex}`,
		);
		if (isResultLink) selectedLink?.focus({ preventScroll: true });
		selectedLink?.scrollIntoView({ block: "nearest" });
	} else if (event.key === "Enter" && selectedIndex >= 0) {
		event.preventDefault();
		searchPanel
			.querySelector<HTMLAnchorElement>(`#search-result-${selectedIndex}`)
			?.click();
	}
};

onMount(() => {
	mounted = true;
	document.addEventListener("keydown", handleKeydown, true);
	document.addEventListener("click", handleOutsideInteraction);
	document.addEventListener("focusin", handleOutsideInteraction);
	document.addEventListener("swup:visit:start", handleNavigation);
	return () => {
		mounted = false;
		requestVersion += 1;
		clearTimeout(searchTimer);
		document.removeEventListener("keydown", handleKeydown, true);
		document.removeEventListener("click", handleOutsideInteraction);
		document.removeEventListener("focusin", handleOutsideInteraction);
		document.removeEventListener("swup:visit:start", handleNavigation);
		closePanel();
	};
});
</script>

<div id="search-bar" class="hidden xl:flex relative shrink-0 transition-all items-center h-11 mr-2 rounded-lg
	bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06]
	dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10">
	<Icon icon="material-symbols:search" class="absolute text-[1.25rem] pointer-events-none ml-3 transition my-auto text-black/30 dark:text-white/30" />
	<input type="search" placeholder={i18n(I18nKey.search)} aria-label={i18n(I18nKey.search)}
		role="combobox" aria-autocomplete="list" aria-expanded={panelOpen} aria-controls="search-results"
		aria-activedescendant={panelOpen && selectedIndex >= 0 ? `search-result-${selectedIndex}` : undefined}
		aria-keyshortcuts="Control+K Meta+K" bind:this={desktopInput} bind:value={query}
		on:input={handleInput} on:focus={handleDesktopFocus}
		on:compositionstart={startComposition} on:compositionend={endComposition}
		class="transition-all pl-10 pr-3 text-sm bg-transparent outline-0 h-full w-40 text-black/50 dark:text-white/50" />
</div>

<button type="button" on:click={togglePanel} aria-label={i18n(I18nKey.search)} id="search-switch"
	aria-expanded={panelOpen} aria-controls="search-panel" aria-keyshortcuts="Control+K Meta+K"
	class="btn-plain scale-animation xl:!hidden rounded-lg w-11 h-11 active:scale-90">
	<Icon icon="material-symbols:search" class="text-[1.25rem]" />
</button>

<div id="search-panel" bind:this={searchPanel} use:mountPanel popover="manual" hidden={!panelOpen}
	role="search" aria-label={i18n(I18nKey.search)} class:float-panel-closed={!panelOpen}
	class="float-panel search-panel shadow-2xl rounded-2xl p-2">
	<div id="search-bar-inside" class="relative flex min-w-0 transition-all items-center h-11 rounded-xl
		bg-black/[0.04] hover:bg-black/[0.06] focus-within:bg-black/[0.06]
		dark:bg-white/5 dark:hover:bg-white/10 dark:focus-within:bg-white/10 {panelInputVisible ? '' : 'xl:hidden'}">
		<Icon icon="material-symbols:search" class="absolute text-[1.25rem] pointer-events-none ml-3 transition my-auto text-black/30 dark:text-white/30" />
		<input type="search" placeholder={i18n(I18nKey.search)} aria-label={i18n(I18nKey.search)}
			role="combobox" aria-autocomplete="list" aria-expanded={panelOpen} aria-controls="search-results"
			aria-activedescendant={panelOpen && selectedIndex >= 0 ? `search-result-${selectedIndex}` : undefined}
			bind:this={panelInput} bind:value={query} on:input={handleInput} on:focus={prepareSearch}
			on:compositionstart={startComposition} on:compositionend={endComposition}
			class="pl-10 pr-3 min-w-0 w-full h-full text-sm bg-transparent outline-0 text-black/50 dark:text-white/50" />
	</div>
	<p role="status" aria-live="polite" class="text-sm text-50 px-3 py-3">
		{#if status === "loading"}
			{query.trim() ? "正在搜索…" : "正在准备搜索…"}
		{:else if status === "empty"}
			没有找到匹配结果，试试其他关键词。
		{:else if status === "unavailable"}
			{import.meta.env.DEV ? "本地搜索索引尚未生成，请在构建后的预览中搜索。" : "本地搜索加载失败，请检查网络后重试。"}
		{:else if status === "results"}
			{hasMoreResults ? `显示前 ${results.length} 条匹配结果` : `显示 ${results.length} 条匹配结果`}
		{:else}
			输入关键词搜索文章。
		{/if}
	</p>
	{#if status === "unavailable"}
		<button type="button" on:click={prepareSearch}
			class="btn-regular mx-3 mb-3 rounded-lg px-3 py-2 text-sm active:scale-95">
			重试搜索
		</button>
	{/if}
	<div id="search-results" role="listbox" aria-label="搜索结果" aria-busy={status === "loading"}>
		{#each results as item, index}
			<a id={`search-result-${index}`} href={item.url} role="option" aria-selected={selectedIndex === index}
				on:focus={() => selectedIndex = index} on:click={handleNavigation}
				class:search-result-selected={selectedIndex === index}
				class="transition group block rounded-xl text-lg px-3 py-2 break-words
					hover:bg-[var(--btn-plain-bg-hover)] active:bg-[var(--btn-plain-bg-active)]">
				<div class="transition text-90 flex min-w-0 font-bold group-hover:text-[var(--primary)]">
					<span class="min-w-0">{item.meta.title}</span><Icon icon="fa6-solid:chevron-right" class="transition shrink-0 text-[0.75rem] translate-x-1 my-auto text-[var(--primary)]" />
				</div>
				<div class="transition text-sm text-50">
					{@html item.excerpt}
				</div>
			</a>
		{/each}
	</div>
	<p class="text-xs text-50 px-3 pt-2 pb-1">↑/↓ 选择 · Enter 打开 · Esc 关闭</p>
</div>

<style>
	input:focus {
		outline: 0;
	}
	.search-panel {
		position: fixed;
		inset: 5rem 1rem auto auto;
		margin: 0;
		border: 0;
		box-sizing: border-box;
		width: min(30rem, calc(100vw - 2rem));
		max-height: calc(100dvh - 6rem);
		overflow-x: hidden;
		overflow-y: auto;
		overflow-wrap: anywhere;
		overscroll-behavior: contain;
	}
	.search-result-selected {
		background: var(--btn-plain-bg-hover);
	}
	.search-result-selected > div:first-child {
		color: var(--primary);
	}
</style>
