import talksData from "./talks.json";

export type TalkItem = {
	id: string;
	date: string;
	content: string;
	tags?: string[];
	mood?: string;
	images?: string[];
	location?: string;
	pinned?: boolean;
};

export const talks: TalkItem[] = talksData.talks;

export function getSortedTalks(): TalkItem[] {
	return [...talks].sort(
		(left, right) =>
			Number(Boolean(right.pinned)) - Number(Boolean(left.pinned)) ||
			Date.parse(right.date) - Date.parse(left.date),
	);
}
