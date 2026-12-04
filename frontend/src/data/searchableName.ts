export function searchableName(value: string) {
    return value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("ca");
}
