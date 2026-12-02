<script lang="ts">
import {
	FONT_MODE_SANS,
	FONT_MODE_SERIF,
	POST_LAYOUT_GRID,
	POST_LAYOUT_LIST,
	WALLPAPER_BANNER,
	WALLPAPER_FULLSCREEN,
	WALLPAPER_NONE,
} from "@constants/constants";
import I18nKey from "@i18n/i18nKey";
import { i18n } from "@i18n/translation";
import Icon from "./LocalIcon.svelte";
import {
	getDefaultFontMode,
	getDefaultHue,
	getHue,
	getStoredFontMode,
	getStoredPostLayout,
	getStoredWallpaperMode,
	setFontMode,
	setHue,
	setPostLayout,
	setWallpaperMode,
} from "@utils/setting-utils";
import { onMount } from "svelte";
import { siteConfig } from "@/config";
import type { FONT_MODE, POST_LAYOUT_MODE, WALLPAPER_MODE } from "@/types/config";

let hue = $state(siteConfig.themeColor.hue);
let defaultHue = $state(siteConfig.themeColor.hue);
let postLayout = $state<POST_LAYOUT_MODE>(siteConfig.postLayout);
let wallpaperMode = $state<WALLPAPER_MODE>(siteConfig.wallpaperMode);
let fontMode = $state<FONT_MODE>(getDefaultFontMode());

onMount(() => {
	defaultHue = getDefaultHue();
	hue = getHue();
	postLayout = getStoredPostLayout();
	wallpaperMode = getStoredWallpaperMode();
	fontMode = getStoredFontMode();
});

function togglePanel() {
	const panel = document.getElementById("display-setting");
	panel?.classList.toggle("float-panel-closed");
}

function handleHueInput(event: Event) {
	const value = Number((event.currentTarget as HTMLInputElement).value);
	hue = value;
	setHue(value);
}

function resetHue() {
	hue = defaultHue;
	setHue(defaultHue);
}

function selectLayout(mode: POST_LAYOUT_MODE) {
	postLayout = mode;
	setPostLayout(mode);
}

function selectWallpaper(mode: WALLPAPER_MODE) {
	wallpaperMode = mode;
	setWallpaperMode(mode);
}

function selectFont(mode: FONT_MODE) {
	fontMode = mode;
	setFontMode(mode);
}
</script>

<div class="relative z-50">
	<button
		id="display-settings-switch"
		type="button"
		aria-label={i18n(I18nKey.displaySettings)}
		class="btn-plain scale-animation rounded-lg h-11 w-11 active:scale-90"
		onclick={togglePanel}
	>
		<Icon icon="material-symbols:palette-outline" class="text-[1.25rem]" />
	</button>

	<div
		id="display-setting"
		class="float-panel float-panel-closed fixed inset-x-4 top-[5.25rem] w-auto sm:absolute sm:inset-x-auto sm:right-0 sm:top-[3.75rem] sm:w-80 p-4 shadow-xl"
	>
		{#if !siteConfig.themeColor.fixed}
			<div class="mb-4">
				<div class="flex items-center justify-between mb-2.5">
					<div class="flex items-center gap-2 font-bold text-sm text-90 relative pl-3 before:w-1 before:h-3.5 before:rounded-md before:bg-[var(--primary)] before:absolute before:left-0">
						{i18n(I18nKey.themeColor)}
						<button
							type="button"
							aria-label="重置主题色"
							class="btn-regular w-6 h-6 rounded-md active:scale-90 transition"
							class:opacity-0={hue === defaultHue}
							class:pointer-events-none={hue === defaultHue}
							onclick={resetHue}
						>
							<Icon icon="fa6-solid:arrow-rotate-left" class="text-[0.75rem]" />
						</button>
					</div>
					<span class="px-2 py-0.5 rounded-md text-xs font-bold bg-[var(--btn-regular-bg)] text-[var(--btn-content)] tabular-nums">
						{hue}
					</span>
				</div>
				<div class="w-full h-6 px-1 rounded-lg select-none flex items-center hue-slider-track">
					<input
						aria-label={i18n(I18nKey.themeColor)}
						type="range"
						min="0"
						max="360"
						step="1"
						value={hue}
						oninput={handleHueInput}
						class="hue-slider w-full"
					/>
				</div>
			</div>
		{/if}

		<div class="mb-4">
			<div class="font-bold text-sm text-90 mb-2 relative pl-3 before:w-1 before:h-3.5 before:rounded-md before:bg-[var(--primary)] before:absolute before:left-0">
				{i18n(I18nKey.postLayout)}
			</div>
			<div class="grid grid-cols-2 gap-2">
				<button
					type="button"
					class="btn-regular rounded-lg h-9 text-xs font-medium gap-1.5 active:scale-95"
					class:active-setting={postLayout === POST_LAYOUT_LIST}
					onclick={() => selectLayout(POST_LAYOUT_LIST)}
				>
					<Icon icon="material-symbols:view-agenda-outline-rounded" class="text-base" />
					{i18n(I18nKey.listLayout)}
				</button>
				<button
					type="button"
					class="btn-regular rounded-lg h-9 text-xs font-medium gap-1.5 active:scale-95"
					class:active-setting={postLayout === POST_LAYOUT_GRID}
					onclick={() => selectLayout(POST_LAYOUT_GRID)}
				>
					<Icon icon="material-symbols:grid-view-outline-rounded" class="text-base" />
					{i18n(I18nKey.gridLayout)}
				</button>
			</div>
		</div>

		<div>
			<div class="font-bold text-sm text-90 mb-2 relative pl-3 before:w-1 before:h-3.5 before:rounded-md before:bg-[var(--primary)] before:absolute before:left-0">
				{i18n(I18nKey.wallpaperMode)}
			</div>
			<div class="grid grid-cols-3 gap-2 mb-4">
				<button
					type="button"
					class="btn-regular rounded-lg h-9 text-xs font-medium active:scale-95"
					class:active-setting={wallpaperMode === WALLPAPER_BANNER}
					onclick={() => selectWallpaper(WALLPAPER_BANNER)}
				>
					{i18n(I18nKey.wallpaperBanner)}
				</button>
				<button
					type="button"
					class="btn-regular rounded-lg h-9 text-xs font-medium active:scale-95"
					class:active-setting={wallpaperMode === WALLPAPER_FULLSCREEN}
					onclick={() => selectWallpaper(WALLPAPER_FULLSCREEN)}
				>
					{i18n(I18nKey.wallpaperFullscreen)}
				</button>
				<button
					type="button"
					class="btn-regular rounded-lg h-9 text-xs font-medium active:scale-95"
					class:active-setting={wallpaperMode === WALLPAPER_NONE}
					onclick={() => selectWallpaper(WALLPAPER_NONE)}
				>
					{i18n(I18nKey.wallpaperNone)}
				</button>
			</div>
		</div>

		<div>
			<div class="font-bold text-sm text-90 mb-2 relative pl-3 before:w-1 before:h-3.5 before:rounded-md before:bg-[var(--primary)] before:absolute before:left-0">
				字体风格
			</div>
			<div class="grid grid-cols-2 gap-2">
				<button
					type="button"
					class="btn-regular rounded-lg h-9 text-xs font-medium active:scale-95"
					class:active-setting={fontMode === FONT_MODE_SANS}
					onclick={() => selectFont(FONT_MODE_SANS)}
				>
					无衬线黑体
				</button>
				<button
					type="button"
					class="btn-regular rounded-lg h-9 text-xs font-medium active:scale-95"
					class:active-setting={fontMode === FONT_MODE_SERIF}
					onclick={() => selectFont(FONT_MODE_SERIF)}
				>
					衬线宋体
				</button>
			</div>
		</div>
	</div>
</div>

<style>
	.hue-slider-track {
		background: linear-gradient(
			to right,
			oklch(0.7 0.14 0),
			oklch(0.7 0.14 60),
			oklch(0.7 0.14 120),
			oklch(0.7 0.14 180),
			oklch(0.7 0.14 240),
			oklch(0.7 0.14 300),
			oklch(0.7 0.14 360)
		);
	}
	.hue-slider {
		appearance: none;
		background: transparent;
		height: 1.25rem;
		cursor: pointer;
	}
	.hue-slider::-webkit-slider-thumb {
		appearance: none;
		width: 0.55rem;
		height: 1.15rem;
		border-radius: 0.2rem;
		background: rgba(255, 255, 255, 0.9);
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
	}
	.hue-slider::-moz-range-thumb {
		width: 0.55rem;
		height: 1.15rem;
		border: none;
		border-radius: 0.2rem;
		background: rgba(255, 255, 255, 0.9);
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
	}
	.active-setting {
		background: var(--primary) !important;
		color: #ffffff !important;
	}
	:global(.dark) .active-setting {
		color: rgba(0, 0, 0, 0.85) !important;
	}
</style>
