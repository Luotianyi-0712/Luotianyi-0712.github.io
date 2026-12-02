// biome-ignore lint/suspicious/noShadowRestrictedNames: <toString from mdast-util-to-string>
import { toString } from "mdast-util-to-string";

export function remarkReadingTime() {
	return (tree, { data }) => {
		const textOnPage = toString(tree);
		const cjkMatches = textOnPage.match(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g) || [];
		const nonCjkText = textOnPage.replace(/[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g, " ");
		const latinWords = nonCjkText.match(/[A-Za-z0-9_]+/g) || [];
		const totalWords = cjkMatches.length + latinWords.length;
		data.astro.frontmatter.minutes = Math.max(1, Math.round(totalWords / 320));
		data.astro.frontmatter.words = totalWords;
	};
}
