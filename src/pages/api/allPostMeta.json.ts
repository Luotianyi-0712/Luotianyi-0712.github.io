import { getSortedPostsList } from "@utils/content-utils";
import { formatDateToYYYYMMDD } from "@utils/date-utils";
import type { APIRoute } from "astro";

export const GET: APIRoute = async () => {
	const posts = await getSortedPostsList();
	const payload = posts.map((post) => ({
		slug: post.slug,
		title: post.data.title,
		published: formatDateToYYYYMMDD(post.data.published),
		category: post.data.category || "",
		tags: post.data.tags || [],
		pinned: Boolean(post.data.pinned),
		isProtected: Boolean(post.data.isProtected),
	}));
	return new Response(JSON.stringify(payload), {
		headers: {
			"Content-Type": "application/json; charset=utf-8",
		},
	});
};
