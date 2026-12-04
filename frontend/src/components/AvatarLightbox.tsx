import { useEffect, useRef } from "react";
import type { Player } from "../types/player";
import "./AvatarLightbox.css";

export function AvatarLightbox({ player, onClose }: { player: Player; onClose: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        dialog.current?.showModal();
    }, []);

    return (
        <dialog ref={dialog} className="avatar-lightbox" aria-label={`Foto de ${player.name}`}
            onCancel={onClose} onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}>
            <div className="avatar-lightbox-content">
                <button className="lightbox-close" type="button" onClick={onClose} aria-label="Tanca la foto">
                    ×
                </button>
                <img src={player.avatar} alt={`Foto de perfil de ${player.name}`} />
                <h2>{player.name}</h2>
            </div>
        </dialog>
    );
}
