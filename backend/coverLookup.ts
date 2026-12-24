import { knownCover } from "./domain/covers.ts";
import { searchableName } from "./domain/searchableName.ts";

const catalog = "https://juegosdelamesaredonda.com";
const maxBytes = 1024 * 1024;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

function slug(name: string) {
    return searchableName(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

async function spanishCover(name: string, signal: AbortSignal) {
    const url = new URL("/buscar", catalog);
    url.searchParams.set("controller", "search");
    url.searchParams.set("s", name);
    url.searchParams.set("resultsPerPage", "100");
    const result = await fetch(url, { signal });
    if (!result.ok) return;
    const html = await result.text();
    const key = slug(name);
    const title = key === "catan" ? "(?:los-colonos-de-)?catan" : key;
    const edition = "(?:-edicion-[0-9]{4}|-castellano|-edicion-en-castellano|-nueva-edicion|-segunda-edicion)?";
    const image = html.match(new RegExp(`/(\\d+-home_default/${title}${edition}\\.jpg)"`));
    if (image) return `${catalog}/${image[1]}`;
}

async function englishCover(name: string, signal: AbortSignal) {
    const url = new URL("https://www.boardgamebliss.com/search/suggest.json");
    url.searchParams.set("q", name);
    url.searchParams.set("resources[type]", "product");
    const result = await fetch(url, { signal });
    if (!result.ok) return;
    const { resources } = await result.json();
    for (const product of resources.results.products) {
        if (slug(product.title) !== slug(name) || !product.image) continue;
        const image = new URL(product.image);
        if (image.origin !== "https://cdn.shopify.com") continue;
        image.searchParams.set("width", "360");
        return image.href;
    }
}

async function download(url: string, signal: AbortSignal) {
    const result = await fetch(url, { signal, redirect: "error" });
    const type = result.headers.get("content-type")?.split(";")[0];
    if (!result.ok || !type || !imageTypes.has(type) || !result.body) throw new Error("Invalid cover");
    const chunks: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of result.body) {
        size += chunk.length;
        if (size > maxBytes) throw new Error("Oversized cover");
        chunks.push(chunk);
    }
    if (!size) throw new Error("Empty cover");
    return { type, image: Buffer.concat(chunks) };
}

export async function findCover(name: string) {
    if (!slug(name)) return;
    const signal = AbortSignal.timeout(8500);
    const known = knownCover(name);
    if (known) {
        const image = await download(known, signal).catch(() => undefined);
        if (image) return image;
    }
    // A missing title or unavailable shop must never prevent saving the game.
    const sources = [spanishCover, englishCover];
    return Promise.any(sources.map(async (lookup) => {
        const url = await lookup(name, signal);
        if (!url) throw new Error("No matching title");
        return download(url, signal);
    })).catch(() => undefined);
}
