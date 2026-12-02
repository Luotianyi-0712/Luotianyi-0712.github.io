import musicPlaylistsData from "./music-playlists.json";

export type MusicPlaylist = {
	id: number;
	title: string;
	coverUrl: string;
	url: string;
};

export const musicPlaylists: MusicPlaylist[] = musicPlaylistsData.musicPlaylists;
