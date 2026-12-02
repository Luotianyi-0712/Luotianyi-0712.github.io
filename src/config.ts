import settings from "./data/settings.json";
import type {
	AnnouncementConfig,
	ExpressiveCodeConfig,
	GiscusConfig,
	LicenseConfig,
	MusicConfig,
	NavBarConfig,
	ProfileConfig,
	SiteConfig,
} from "./types/config";
import { LinkPreset } from "./types/config";

export const siteConfig: SiteConfig = {
	...settings.site,
	lang: settings.site.lang as SiteConfig["lang"],
	wallpaperMode: settings.site.wallpaperMode as SiteConfig["wallpaperMode"],
	postLayout: settings.site.postLayout as SiteConfig["postLayout"],
	fontMode: settings.site.fontMode as SiteConfig["fontMode"],
	banner: {
		...settings.site.banner,
		position: settings.site.banner.position as SiteConfig["banner"]["position"],
	},
	toc: {
		...settings.site.toc,
		depth: settings.site.toc.depth as SiteConfig["toc"]["depth"],
	},
};

export const navBarConfig: NavBarConfig = {
	links: [
		LinkPreset.Home,
		LinkPreset.Blog,
		LinkPreset.Archive,
		LinkPreset.Talks,
		{ name: "歌单", url: "/music/" },
		LinkPreset.Links,
		LinkPreset.Guestbook,
		LinkPreset.About,
	],
};

export const profileConfig: ProfileConfig = settings.profile;

export const licenseConfig: LicenseConfig = {
	enable: true,
	name: "CC BY-NC-SA 4.0",
	url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
};

export const expressiveCodeConfig: ExpressiveCodeConfig = {
	// Note: Some styles (such as background color) are being overridden, see the astro.config.mjs file.
	// Please select a dark theme, as this blog theme currently only supports dark background color
	theme: "github-dark-dimmed",
};

export const giscusConfig: GiscusConfig = {
	enable: true,
	repo: "Luotianyi-0712/Luotianyi-0712.github.io",
	repoId: "",
	category: "Announcements",
	categoryId: "",
	mapping: "pathname",
	reactionsEnabled: "1",
	emitMetadata: "0",
	inputPosition: "top",
	lang: "zh-CN",
};

export const musicConfig: MusicConfig = settings.music;

export const announcementConfig: AnnouncementConfig = settings.announcement;
