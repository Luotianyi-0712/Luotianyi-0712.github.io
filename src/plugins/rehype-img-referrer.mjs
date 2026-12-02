import { visit } from "unist-util-visit";

export function rehypeImgReferrer() {
	return (tree) => {
		visit(tree, "element", (node) => {
			if (node.tagName === "img") {
				node.properties = node.properties || {};
				if (!node.properties.referrerpolicy) {
					node.properties.referrerpolicy = "no-referrer";
				}
				if (!node.properties.loading) {
					node.properties.loading = "lazy";
				}
			}
		});
	};
}
