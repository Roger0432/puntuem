export type Player = {
    id: string;
    name: string;
    avatar: string;
};

export type PlayerUpdate = Pick<Player, "id" | "name"> & { photo?: string };
export function comparePlayers(first: Player, second: Player) {
    return Number(first.avatar === "/profile-photos/default.svg") - Number(second.avatar === "/profile-photos/default.svg") ||
        first.name.localeCompare(second.name, "ca");
}
export const maxProfilePhotoBytes = 350 * 1024;
export const maxProfilePhotoSide = 512;
