import { useRef, useState } from "react";
import type { Page } from "../types/page";
import "./AppHeader.css";

type AppHeaderProps = {
    page: Page;
    dark: boolean;
    onToggleTheme: () => void;
};

const sections = [
    { page: "games", href: "#jocs", label: "Jocs" },
    { page: "ranking", href: "#ranking", label: "Rànquing" },
    { page: "players", href: "#jugadors", label: "Jugadors" },
    { page: "library", href: "#ludoteca", label: "Ludoteca" },
    { page: "paperera", href: "#paperera", label: "Paperera de partides" },
] as const;

export function AppHeader({ page, dark, onToggleTheme }: AppHeaderProps) {
    const [open, setOpen] = useState(false);
    const [closing, setClosing] = useState(false);
    const menu = useRef<HTMLDialogElement>(null);
    const currentPage = sections.some((section) => section.page === page) ? page : "games";

    function openMenu() {
        menu.current?.showModal();
        setOpen(true);
    }

    function closeMenu() {
        setClosing(true);
    }

    return (
        <header className="site-header">
            <a className="brand" href="#jocs" aria-label="Puntuem, inici">
                <span className="brand-mark" aria-hidden="true">p</span>
                <span>puntuem</span>
            </a>
            <button className="site-menu-trigger" type="button" aria-label="Menú" aria-haspopup="dialog"
                aria-expanded={open} aria-controls="site-menu-panel" onClick={openMenu}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                    <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
            </button>
            <dialog ref={menu} className="site-menu-panel" id="site-menu-panel" data-closing={closing || undefined}
                aria-labelledby="site-menu-title" onCancel={(event) => { event.preventDefault(); closeMenu(); }}
                onClick={(event) => { if (event.target === event.currentTarget) closeMenu(); }}
                onAnimationEnd={(event) => {
                    if (event.target === event.currentTarget && event.animationName === "site-menu-out") {
                        event.currentTarget.close();
                        setClosing(false);
                        setOpen(false);
                    }
                }}>
                <div className="site-menu-inner">
                    <div className="site-menu-heading">
                        <h2 id="site-menu-title">Menú</h2>
                        <button className="site-menu-trigger" type="button" aria-label="Tanca el menú" onClick={closeMenu}>
                            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                                <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                            </svg>
                        </button>
                    </div>
                    <nav className="main-nav" aria-label="Navegació principal">
                        {sections.map((section) => (
                            <a className="nav-link" href={section.href} key={section.page}
                                aria-current={currentPage === section.page ? "page" : undefined}
                                onClick={closeMenu}>
                                {section.label}
                                <span aria-hidden="true">›</span>
                            </a>
                        ))}
                    </nav>
                    <button type="button" className="theme-switch" role="switch" aria-label="Mode fosc"
                        aria-checked={dark} onClick={onToggleTheme}>
                        <span>Mode fosc</span>
                        <span className="theme-switch-track" aria-hidden="true">
                            <span className="theme-switch-thumb">{dark ? "☾" : "☀"}</span>
                        </span>
                    </button>
                </div>
            </dialog>
        </header>
    );
}
