import type { MusicTrack } from "@/types/config";

export const DEFAULT_METING_APIS = [
	"https://api.injahow.cn/meting/?server=:server&type=:type&id=:id",
	"https://api.i-meto.com/meting/api?server=:server&type=:type&id=:id&r=:r",
];

export const MUSIC_PREFERENCES_KEY = "fuwari:music:v1";

export type PlaybackMode = "list" | "single" | "shuffle";
export type PlayerTrack = MusicTrack & { lrc?: string; sourceUrl?: string };
export type LyricLine = { time: number; text: string };
export type MusicPreferences = {
	volume: number;
	muted: boolean;
	mode: PlaybackMode;
	showLyrics: boolean;
};
export type PlaylistSelection = { id: string; title: string };

function record(value: unknown): Record<string, unknown> | undefined {
	return value !== null && typeof value === "object" && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined;
}

export function playlistId(value: unknown): string | undefined {
	const id = typeof value === "number" || typeof value === "string" ? String(value) : "";
	return /^\d{1,20}$/.test(id) && !/^0+$/.test(id) ? id : undefined;
}

export function playlistSelection(value: unknown): PlaylistSelection | undefined {
	const detail = record(value);
	const id = playlistId(detail?.id);
	return id
		? { id, title: typeof detail?.title === "string" ? detail.title.slice(0, 200) : "网易云歌单" }
		: undefined;
}

export function safeMusicUrl(value: unknown, base?: string): string | undefined {
	if (typeof value !== "string" || !value.trim()) return undefined;
	try {
		const url = new URL(value.trim(), base ?? (typeof document === "undefined" ? "https://localhost/" : document.baseURI));
		return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : undefined;
	} catch {
		return undefined;
	}
}

export function normalizeTracks(value: unknown, netease = false): PlayerTrack[] {
	const items = Array.isArray(value) ? value : record(value)?.data;
	if (!Array.isArray(items)) return [];
	return items.flatMap((item: unknown) => {
		const entry = record(item);
		const url = safeMusicUrl(entry?.url);
		if (!entry || !url) return [];
		const title = typeof entry.title === "string" ? entry.title : entry.name;
		const artist = typeof entry.artist === "string" ? entry.artist : entry.author;
		const id = playlistId(entry.id) ?? playlistId(new URL(url).searchParams.get("id"));
		return [{
			title: typeof title === "string" && title.trim() ? title : "未命名曲目",
			artist: typeof artist === "string" && artist.trim() ? artist : "未知歌手",
			url,
			cover: safeMusicUrl(entry.cover ?? entry.pic),
			lrc: typeof entry.lrc === "string" ? entry.lrc : undefined,
			sourceUrl: netease && id ? `https://music.163.com/#/song?id=${id}` : undefined,
		}];
	});
}

export function metingUrl(template: string, id: string): string {
	const expanded = template.replace(/:(server|type|id|r)\b/g, (_, key: string) => {
		const values: Record<string, string> = { server: "netease", type: "playlist", id, r: String(Math.random()) };
		return encodeURIComponent(values[key]);
	});
	const safe = safeMusicUrl(expanded);
	if (!safe) throw new Error("歌单接口地址无效。");
	const url = new URL(safe);
	url.searchParams.set("server", "netease");
	url.searchParams.set("type", "playlist");
	url.searchParams.set("id", id);
	return url.href;
}

export async function fetchMusicText(url: string, signal: AbortSignal, timeout = 8_000): Promise<string> {
	const safe = safeMusicUrl(url);
	if (!safe) throw new Error("资源地址不受支持。");
	const controller = new AbortController();
	const abort = () => controller.abort();
	signal.addEventListener("abort", abort, { once: true });
	if (signal.aborted) controller.abort();
	const timer = setTimeout(abort, timeout);
	try {
		const response = await fetch(safe, {
			signal: controller.signal,
			credentials: "omit",
			referrerPolicy: "no-referrer",
		});
		if (!response.ok) throw new Error(`接口返回 HTTP ${response.status}。`);
		if (Number(response.headers.get("content-length")) > 4_000_000) throw new Error("资源内容过大。");
		const text = await response.text();
		if (text.length > 4_000_000) throw new Error("资源内容过大。");
		return text;
	} catch (error) {
		if (signal.aborted) throw new DOMException("请求已取消", "AbortError");
		if (controller.signal.aborted) throw new Error("请求超时，请稍后重试。");
		throw error;
	} finally {
		clearTimeout(timer);
		signal.removeEventListener("abort", abort);
	}
}

export async function loadMetingPlaylist(id: string, apis: string[], signal: AbortSignal): Promise<PlayerTrack[]> {
	if (!playlistId(id)) throw new Error("歌单 ID 无效。");
	let failure = "未能载入歌单。";
	for (const api of [...new Set(apis)]) {
		if (signal.aborted) throw new DOMException("请求已取消", "AbortError");
		try {
			const tracks = normalizeTracks(JSON.parse(await fetchMusicText(metingUrl(api, id), signal)), true);
			if (!tracks.length) throw new Error("歌单为空，或接口暂时无法提供可播放曲目。");
			return tracks;
		} catch (error) {
			if (signal.aborted) throw error;
			failure = error instanceof Error ? error.message : "接口暂时不可用。";
		}
	}
	throw new Error(`${failure} 可手动重试或前往网易云。`);
}

export function parseLrc(value: string): LyricLine[] {
	const offsetMatch = value.match(/\[offset:\s*([+-]?\d+)\]/i);
	const offset = offsetMatch ? Number(offsetMatch[1]) / 1000 : 0;
	const lines: LyricLine[] = [];
	for (const line of value.replace(/^\uFEFF/, "").split(/\r?\n/)) {
		const timestamps = [...line.matchAll(/\[(\d{1,3}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g)];
		if (!timestamps.length) continue;
		const text = line.replace(/\[\d{1,3}:[0-5]\d(?:[.:]\d{1,3})?\]/g, "").trim();
		for (const timestamp of timestamps) {
			const fraction = timestamp[3] ? Number(`0.${timestamp[3]}`) : 0;
			lines.push({ time: Math.max(0, Number(timestamp[1]) * 60 + Number(timestamp[2]) + fraction + offset), text });
		}
	}
	return lines.sort((first, second) => first.time - second.time);
}

export function activeLyricIndex(lines: LyricLine[], seconds: number): number {
	let start = 0;
	let end = lines.length - 1;
	let result = -1;
	while (start <= end) {
		const middle = Math.floor((start + end) / 2);
		if (lines[middle].time <= seconds) {
			result = middle;
			start = middle + 1;
		} else end = middle - 1;
	}
	while (result > 0 && lines[result - 1].time === lines[result].time) result -= 1;
	return result;
}

export function nextTrackIndex(index: number, count: number, mode: PlaybackMode, direction = 1, random = Math.random()): number {
	if (count <= 1) return 0;
	if (mode === "shuffle") return (index + 1 + Math.floor(Math.max(0, Math.min(0.999999, random)) * (count - 1))) % count;
	return ((index + direction) % count + count) % count;
}

export function readMusicPreferences(value: unknown, defaults: MusicPreferences): MusicPreferences {
	const preferences = record(value);
	return {
		volume: typeof preferences?.volume === "number" && Number.isFinite(preferences.volume)
			? Math.max(0, Math.min(1, preferences.volume)) : defaults.volume,
		muted: typeof preferences?.muted === "boolean" ? preferences.muted : defaults.muted,
		mode: preferences?.mode === "list" || preferences?.mode === "single" || preferences?.mode === "shuffle"
			? preferences.mode : defaults.mode,
		showLyrics: typeof preferences?.showLyrics === "boolean" ? preferences.showLyrics : defaults.showLyrics,
	};
}
