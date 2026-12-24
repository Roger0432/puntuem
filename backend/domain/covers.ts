import { searchableName } from "./searchableName.ts";

const catalog = (id: number, slug: string) =>
    `https://juegosdelamesaredonda.com/${id}-home_default/${slug}.jpg`;

const covers = new Map([
    ["7 wonders", catalog(45366, "7-wonders-nueva-edicion")],
    ["a cagar a la via", "https://www.cpnl.cat/media/upload/cache/Acagaralavia_1665135750_w550.jpg"],
    ["bang", catalog(814, "bang")],
    ["bang (daus)", catalog(3333, "bang-el-juego-de-dados")],
    ["bar bestial", catalog(10696, "bar-bestial")],
    ["bohnanza", catalog(31482, "bohnanza")],
    ["carcassonne", catalog(53693, "carcassonne-nueva-edicion")],
    ["castellers", "https://www.cpnl.cat/media/upload/cache/Castellers_caja_web_1598349223.jpg"],
    ["cat in the box", catalog(62751, "cat-in-the-box-castellano")],
    ["codi secret", catalog(71093, "codigo-secreto")],
    ["flip 7", catalog(72026, "flip-7")],
    ["hitster", catalog(59556, "hitster")],
    ["ligretto", catalog(2687, "ligretto-azul")],
    ["llop", catalog(44637, "hombres-lobo-de-castronegro")],
    ["love letter", catalog(69251, "love-letter")],
    ["mal trago", catalog(43338, "mal-trago")],
    ["polilla tramposa", catalog(1122, "polilla-tramposa")],
    ["rummikub", catalog(71022, "rummikub-original")],
    ["saboteur", catalog(73099, "saboteur")],
    ["skull king", catalog(61707, "skull-king-nueva-edicion")],
    ["expansio skull king", catalog(73348, "skull-king-pack-de-expansion")],
    ["skyjo", catalog(60537, "skyjo")],
    ["sushi go", catalog(4941, "sushi-go")],
    ["the mind", catalog(27305, "the-mind-castellano")],
    ["tiro al pato", catalog(38840, "tiro-al-pato-nueva-edicion-castellano")],
    ["toma 6", catalog(11930, "toma-6-edicion-en-castellano")],
    ["virus", catalog(8710, "virus")],
]);

const aliases = new Map([
    ["bang (cartes)", "bang"],
    ["carcassone", "carcassonne"],
    ["hitser", "hitster"],
    ["skull king expansio", "expansio skull king"],
    ["skull king: pack de expansion", "expansio skull king"],
]);

export function knownCover(name: string) {
    const key = searchableName(name).replace(/[!¡]/g, "");
    return covers.get(aliases.get(key) ?? key);
}
