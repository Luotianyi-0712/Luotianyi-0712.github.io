import rss from "@astrojs/rss";
import {
	PROTECTED_POST_DESCRIPTION,
	getPostSlug,
	getSortedPosts,
	isPostProtected,
} from "@utils/content-utils";
import { url } from "@utils/url-utils";
import type { APIContext } from "astro";
import MarkdownIt from "markdown-it";
import sanitizeHtml from "sanitize-html";
import { siteConfig } from "@/config";

const parser = new MarkdownIt({ html: true });

function stripInvalidXmlChars(str: string): string {
	return str.replace(
		// biome-ignore lint/suspicious/noControlCharactersInRegex: https://www.w3.org/TR/xml/#charsets
		/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F\uFDD0-\uFDEF\uFFFE\uFFFF]/g,
		"",
	);
}

export async function GET(context: APIContext) {
	const blog = await getSortedPosts();

	return rss({
		title: siteConfig.title,
		description: siteConfig.subtitle || "No description",
		site: context.site ?? "https://cupcat.eu.org/",
		items: blog.map((post) => {
			const isProtected = isPostProtected(post);
			const content =
				typeof post.body === "string" ? post.body : String(post.body || "");
			const cleanedContent = stripInvalidXmlChars(content);
			return {
				title: post.data.title,
				pubDate: post.data.published,
				description: isProtected
					? PROTECTED_POST_DESCRIPTION
					: post.data.description || "",
				link: url(`/posts/${getPostSlug(post)}/`),
				content: isProtected
					? `<p>${PROTECTED_POST_DESCRIPTION}</p>`
					: sanitizeHtml(parser.render(cleanedContent), {
							allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img"]),
						}),
			};
		}),
		customData: `<language>${siteConfig.lang}</language>`,
	});
}
