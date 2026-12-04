export type Player = {
    id: string;
    name: string;
    avatar: string;
};

export type PlayerUpdate = Pick<Player, "id" | "name"> & { photo?: string };
export const maxProfilePhotoBytes = 350 * 1024;
export const maxProfilePhotoSide = 512;
