/** How a brand's name is spelled in file names. */
export const key = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replaceAll("+", "plus").replaceAll("&", "and").replace(/[^a-z0-9]/g, "");
