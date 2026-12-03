import type {
	AUTO_MODE,
	DARK_MODE,
	FONT_MODE_SANS,
	FONT_MODE_SERIF,
	LIGHT_MODE,
	POST_LAYOUT_GRID,
	POST_LAYOUT_LIST,
	WALLPAPER_BANNER,
	WALLPAPER_FULLSCREEN,
	WALLPAPER_NONE,
} from "@constants/constants";

export type FONT_MODE = typeof FONT_MODE_SANS | typeof FONT_MODE_SERIF;

export type WALLPAPER_MODE =
	| typeof WALLPAPER_BANNER
	| typeof WALLPAPER_FULLSCREEN
	| typeof WALLPAPER_NONE;

export type POST_LAYOUT_MODE =
	| typeof POST_LAYOUT_LIST
	| typeof POST_LAYOUT_GRID;

export type SiteConfig = {
	title: string;
	subtitle: string;
	siteStartDate: string;

	lang:
		| "en"
		| "zh_CN"
		| "zh_TW"
		| "ja"
		| "ko"
		| "es"
		| "th"
		| "vi"
		| "tr"
		| "id";

	themeColor: {
		hue: number;
		fixed: boolean;
	};
	wallpaperMode: WALLPAPER_MODE;
	postLayout: POST_LAYOUT_MODE;
	fontMode: FONT_MODE;
	outdatedDays: number;
	postCover?: {
		enable: boolean;
		apiUrl: string;
	};
	banner: {
		enable: boolean;
		src: string;
		position?: "top" | "center" | "bottom";
		credit: {
			enable: boolean;
			text: string;
			url?: string;
		};
	};
	hero: {
		enable: boolean;
		title: string;
		subtitle: string;
	};
	fullscreenHome: {
		enable: boolean;
		headline: string;
		subhead: string;
		backgroundImage: string;
		showScrollHint: boolean;
		showIntro: boolean;
	};
	icp?: {
		enable: boolean;
		text: string;
		url: string;
	};
	toc: {
		enable: boolean;
		depth: 1 | 2 | 3;
	};

	favicon: Favicon[];
};

export type Favicon = {
	src: string;
	theme?: "light" | "dark";
	sizes?: string;
};

export enum LinkPreset {
	Home = 0,
	Blog = 1,
	Archive = 2,
	Talks = 3,
	Links = 4,
	Guestbook = 5,
	About = 6,
}

export type NavBarLink = {
	name: string;
	url: string;
	external?: boolean;
};

export type NavBarConfig = {
	links: (NavBarLink | LinkPreset)[];
};

export type ProfileConfig = {
	avatar?: string;
	name: string;
	bio?: string;
	links: {
		name: string;
		url: string;
		icon: string;
	}[];
};

export type LicenseConfig = {
	enable: boolean;
	name: string;
	url: string;
};

export type LIGHT_DARK_MODE =
	| typeof LIGHT_MODE
	| typeof DARK_MODE
	| typeof AUTO_MODE;

export type BlogPostData = {
	body: string;
	title: string;
	published: Date;
	description: string;
	tags: string[];
	draft?: boolean;
	image?: string;
	category?: string;
	pinned?: boolean;
	password?: string;
	passwordHint?: string;
	prevTitle?: string;
	prevSlug?: string;
	nextTitle?: string;
	nextSlug?: string;
};

export type ExpressiveCodeConfig = {
	theme: string;
};

export type GiscusConfig = {
	enable: boolean;
	repo: string;
	repoId: string;
	category: string;
	categoryId: string;
	mapping: "pathname" | "url" | "title" | "og:title";
	reactionsEnabled: "0" | "1";
	emitMetadata: "0" | "1";
	inputPosition: "top" | "bottom";
	lang: string;
};

export type MusicTrack = {
	title: string;
	artist: string;
	url: string;
	cover?: string;
	lrc?: string;
};

export type CommentsConfig = {
	enable: boolean;
	provider: "giscus" | "twikoo" | "waline";
	giscus: { repo: string; repoId: string; category: string; categoryId: string };
	twikoo: { envId: string; region?: string };
	waline: { serverURL: string };
};

export type MusicConfig = {
	enable: boolean;
	tracks: MusicTrack[];
	mode?: "local" | "netease";
	defaultPlaylistId?: string;
	api?: string;
	fallbackApis?: string[];
	volume?: number;
	showLyrics?: boolean;
};

export type AnnouncementConfig = {
	enable: boolean;
	title: string;
	content: string;
	closable: boolean;
	link?: {
		enable: boolean;
		text: string;
		url: string;
		external?: boolean;
	};
};
