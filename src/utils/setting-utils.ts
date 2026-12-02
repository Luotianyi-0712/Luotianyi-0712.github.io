import {
	AUTO_MODE,
	DARK_MODE,
	DEFAULT_FONT_MODE,
	DEFAULT_POST_LAYOUT,
	DEFAULT_THEME,
	DEFAULT_WALLPAPER_MODE,
	FONT_MODE_PREFERENCE_KEY,
	FONT_MODE_SANS,
	FONT_MODE_SERIF,
	LIGHT_MODE,
	POST_LAYOUT_GRID,
	POST_LAYOUT_LIST,
	WALLPAPER_BANNER,
	WALLPAPER_FULLSCREEN,
	WALLPAPER_NONE,
} from "@constants/constants.ts";
import { expressiveCodeConfig, siteConfig } from "@/config";
import type {
	FONT_MODE,
	LIGHT_DARK_MODE,
	POST_LAYOUT_MODE,
	WALLPAPER_MODE,
} from "@/types/config";

export function getDefaultHue(): number {
	const fallback = "250";
	const configCarrier = document.getElementById("config-carrier");
	return Number.parseInt(configCarrier?.dataset.hue || fallback, 10);
}

export function getHue(): number {
	if (siteConfig.themeColor.fixed) {
		return getDefaultHue();
	}
	const stored = localStorage.getItem("hue");
	return stored ? Number.parseInt(stored, 10) : getDefaultHue();
}

export function setHue(hue: number): void {
	if (!siteConfig.themeColor.fixed) {
		localStorage.setItem("hue", String(hue));
	}
	const r = document.querySelector(":root") as HTMLElement;
	if (!r) {
		return;
	}
	r.style.setProperty("--hue", String(hue));
}

export function applyThemeToDocument(theme: LIGHT_DARK_MODE) {
	switch (theme) {
		case LIGHT_MODE:
			document.documentElement.classList.remove("dark");
			break;
		case DARK_MODE:
			document.documentElement.classList.add("dark");
			break;
		case AUTO_MODE:
			if (window.matchMedia("(prefers-color-scheme: dark)").matches) {
				document.documentElement.classList.add("dark");
			} else {
				document.documentElement.classList.remove("dark");
			}
			break;
	}

	// Set the theme for Expressive Code
	document.documentElement.setAttribute(
		"data-theme",
		expressiveCodeConfig.theme,
	);
}

export function setTheme(theme: LIGHT_DARK_MODE): void {
	localStorage.setItem("theme", theme);
	applyThemeToDocument(theme);
}

export function getStoredTheme(): LIGHT_DARK_MODE {
	return (localStorage.getItem("theme") as LIGHT_DARK_MODE) || DEFAULT_THEME;
}

export function getDefaultPostLayout(): POST_LAYOUT_MODE {
	return siteConfig.postLayout || DEFAULT_POST_LAYOUT;
}

export function getStoredPostLayout(): POST_LAYOUT_MODE {
	const stored = localStorage.getItem("postLayout");
	if (stored === POST_LAYOUT_LIST || stored === POST_LAYOUT_GRID) {
		return stored;
	}
	return getDefaultPostLayout();
}

export function setPostLayout(layout: POST_LAYOUT_MODE): void {
	localStorage.setItem("postLayout", layout);
	document.documentElement.dataset.postLayout = layout;
}

export function getDefaultWallpaperMode(): WALLPAPER_MODE {
	return siteConfig.wallpaperMode || DEFAULT_WALLPAPER_MODE;
}

export function getStoredWallpaperMode(): WALLPAPER_MODE {
	const stored = localStorage.getItem("wallpaperMode");
	if (
		stored === WALLPAPER_BANNER ||
		stored === WALLPAPER_FULLSCREEN ||
		stored === WALLPAPER_NONE
	) {
		return stored;
	}
	return getDefaultWallpaperMode();
}

export function setWallpaperMode(mode: WALLPAPER_MODE): void {
	localStorage.setItem("wallpaperMode", mode);
	document.documentElement.dataset.wallpaper = mode;
}

export function getDefaultFontMode(): FONT_MODE {
	return siteConfig.fontMode || DEFAULT_FONT_MODE;
}

export function getStoredFontMode(): FONT_MODE {
	const stored = localStorage.getItem(FONT_MODE_PREFERENCE_KEY);
	if (stored === FONT_MODE_SANS || stored === FONT_MODE_SERIF) {
		return stored;
	}
	return getDefaultFontMode();
}

export function applyFontModeToDocument(mode: FONT_MODE): void {
	document.documentElement.dataset.font = mode;
}

export function setFontMode(mode: FONT_MODE): void {
	localStorage.setItem(FONT_MODE_PREFERENCE_KEY, mode);
	applyFontModeToDocument(mode);
}
