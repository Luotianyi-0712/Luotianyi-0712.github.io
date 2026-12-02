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
import { profileConfig, siteConfig } from "@/config";

const parser = new MarkdownIt({ html: true });

function escapeXml(value: string): string {
	return value
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;")
		.replaceAll("'", "&apos;");
}

export async function GET(context: APIContext) {
	const site = String(context.site ?? "https://cupcat.eu.org/").replace(/\/$/, "");
	const posts = await getSortedPosts();
	const updated = posts[0]
		? (posts[0].data.updated ?? posts[0].data.published).toISOString()
		: new Date().toISOString();

	const entries = posts
		.map((post) => {
			const slug = getPostSlug(post);
			const postUrl = `${site}${url(`/posts/${slug}/`)}`;
			const isProtected = isPostProtected(post);
			const description = isProtected
				? PROTECTED_POST_DESCRIPTION
				: post.data.description;
			const html = isProtected
				? `<p>${PROTECTED_POST_DESCRIPTION}</p>`
				: sanitizeHtml(parser.render(post.body || ""), {
						allowedTags: sanitizeHtml.defaults.allowedTags.concat(["img"]),
					});
			const entryUpdated = (post.data.updated ?? post.data.published).toISOString();
			return [
				"  <entry>",
				`    <title>${escapeXml(post.data.title)}</title>`,
				`    <link href="${escapeXml(postUrl)}" />`,
				`    <id>${escapeXml(postUrl)}</id>`,
				`    <published>${post.data.published.toISOString()}</published>`,
				`    <updated>${entryUpdated}</updated>`,
				description
					? `    <summary>${escapeXml(description)}</summary>`
					: "",
				`    <content type="html">${escapeXml(html)}</content>`,
				"  </entry>",
			]
				.filter(Boolean)
				.join("\n");
		})
		.join("\n");

	const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${escapeXml(siteConfig.title)}</title>
  <subtitle>${escapeXml(siteConfig.subtitle)}</subtitle>
  <link href="${escapeXml(`${site}${url("/atom.xml")}`)}" rel="self" />
  <link href="${escapeXml(`${site}/`)}" />
  <id>${escapeXml(`${site}/`)}</id>
  <updated>${updated}</updated>
  <author><name>${escapeXml(profileConfig.name)}</name></author>
${entries}
</feed>`;

	return new Response(xml, {
		headers: {
			"Content-Type": "application/atom+xml; charset=utf-8",
		},
	});
}
