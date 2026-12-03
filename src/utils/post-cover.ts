import type { SiteConfig } from "../types/config";

function getPostCoverSeed(slug: string): string {
	let hash = 2166136261;
	for (let index = 0; index < slug.length; index++) {
		hash = Math.imul(hash ^ slug.charCodeAt(index), 16777619);
	}
	return (hash >>> 0).toString(36);
}

export function resolvePostCover(
	image: string | null | undefined,
	slug: string,
	config?: SiteConfig["postCover"],
): string {
	if (image?.trim()) return image;
	if (config?.enable !== true || typeof config.apiUrl !== "string") return "";

	const apiUrl = config.apiUrl.trim();
	if (!/^https?:\/\//i.test(apiUrl) || /[\s\\]/.test(apiUrl)) return "";

	const resolvedUrl = apiUrl
		.replaceAll("{seed}", getPostCoverSeed(slug))
		.replaceAll("{slug}", encodeURIComponent(slug));
	if (/[{}]/.test(resolvedUrl)) return "";

	let coverUrl: URL;
	try {
		coverUrl = new URL(resolvedUrl);
	} catch {
		return "";
	}
	if (
		(coverUrl.protocol !== "http:" && coverUrl.protocol !== "https:") ||
		coverUrl.username ||
		coverUrl.password
	) {
		return "";
	}

	if (/\{(?:seed|slug)\}/.test(apiUrl.split("#", 1)[0])) {
		return coverUrl.href;
	}

	const fragmentIndex = coverUrl.href.indexOf("#");
	const requestUrl =
		fragmentIndex < 0 ? coverUrl.href : coverUrl.href.slice(0, fragmentIndex);
	const fragment = fragmentIndex < 0 ? "" : coverUrl.href.slice(fragmentIndex);
	const separator = requestUrl.includes("?") ? "&" : "?";
	return `${requestUrl}${separator}__post_cover=${encodeURIComponent(slug)}${fragment}`;
}
