import { maxProfilePhotoBytes, maxProfilePhotoSide } from "../../../../backend/domain/player.ts";

const photoTypes = ["image/jpeg", "image/png", "image/webp"];
export const photoAccept = photoTypes.join(",");

export async function encodePhoto(file: File) {
    if (!photoTypes.includes(file.type) || file.size > 20 * 1024 * 1024) {
        throw new Error("Tria una foto JPG, PNG o WebP de fins a 20 MB.");
    }

    const image = await createImageBitmap(file).catch(() => {
        throw new Error("No s'ha pogut obrir la foto. Prova amb un altre fitxer.");
    });
    try {
        const scale = Math.min(1, maxProfilePhotoSide / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext("2d");
        if (!context) throw new Error("No s'ha pogut preparar la foto.");
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);

        for (const quality of [.84, .68]) {
            const photo = canvas.toDataURL("image/jpeg", quality).split(",")[1];
            if (photo && Math.ceil(photo.length * 3 / 4) <= maxProfilePhotoBytes) return photo;
        }
        throw new Error("La foto pesa massa. Prova amb una imatge més petita.");
    } finally {
        image.close();
    }
}
