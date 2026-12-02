import friendsData from "./friends.json";

export type FriendItem = {
	name: string;
	url: string;
	avatar: string;
	desc: string;
	group: string;
	tags?: string[];
};

export type FriendGroup = {
	id: string;
	name: string;
	description?: string;
};

export const friendGroups: FriendGroup[] = friendsData.friendGroups;

export const friends: FriendItem[] = friendsData.friends;
