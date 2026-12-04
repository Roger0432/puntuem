import { useEffect, useRef, useState } from "react";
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
] as const;

export function AppHeader({ page, dark, onToggleTheme }: AppHeaderProps) {
    const [open, setOpen] = useState(false);
    const menu = useRef<HTMLDivElement>(null);
    const button = useRef<HTMLButtonElement>(null);
    const currentPage = sections.some((section) => section.page === page) ? page : "games";

    useEffect(() => {
        if (!open) return;
        function closeOutside(event: PointerEvent) {
            if (event.target instanceof Node && !menu.current?.contains(event.target)) setOpen(false);
        }
        function closeOnEscape(event: KeyboardEvent) {
            if (event.key !== "Escape") return;
            setOpen(false);
            button.current?.focus();
        }
        document.addEventListener("pointerdown", closeOutside);
        document.addEventListener("keydown", closeOnEscape);
        return () => {
            document.removeEventListener("pointerdown", closeOutside);
            document.removeEventListener("keydown", closeOnEscape);
        };
    }, [open]);

    return (
        <header className="site-header">
            <a className="brand" href="#jocs" aria-label="Puntuem, inici">
                <span className="brand-mark" aria-hidden="true">p</span>
                <span>puntuem</span>
            </a>
            <div className="site-menu" ref={menu}>
                <button className="site-menu-trigger" type="button" ref={button} aria-label="Menú"
                    aria-expanded={open} aria-controls="site-menu-panel" onClick={() => setOpen((current) => !current)}>
                    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none">
                        <path d={open ? "M6 6l12 12M18 6 6 18" : "M4 6h16M4 12h16M4 18h16"}
                            stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    </svg>
                </button>
                <div className="site-menu-panel" id="site-menu-panel" hidden={!open}>
                    <nav className="main-nav" aria-label="Navegació principal">
                        {sections.map((section) => (
                            <a className="nav-link" href={section.href} key={section.page}
                                aria-current={currentPage === section.page ? "page" : undefined}
                                onClick={() => { setOpen(false); button.current?.focus(); }}>
                                {section.label}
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
            </div>
        </header>
    );
}
