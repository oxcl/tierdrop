/** "pedro-pascal_1200x800.jpg" says who it is. "IMG_4032.jpg" doesn't. */
export function nameFrom(file: string): string {
  const s = file.replace(/\.\w+$/, "").replace(/[_\-.+]+/g, " ").replace(/\b(\d{2,4}x\d{2,4}|logo|icon|copy|final|png|jpe?g|hd|4k|wallpaper)\b|\(\d+\)/gi, " ").replace(/\s+/g, " ").trim();
  if (!/\p{L}{2}/u.test(s) || /^(img|dsc|dcim|pxl|mvimg|image|photo|picture|screen ?shot|whatsapp|signal|unnamed|download|untitled|received|fb)\b/i.test(s) || /\b(?=\w*\d)[0-9a-f]{8,}\b/i.test(s)) return "";
  return s.slice(0, 40).replace(/(^|\s)\p{Ll}/gu, (c) => c.toUpperCase()).trim();
}
/** What someone's page is called: "Rosé" is rose and "Shaquille O'Neal" is shaquille-oneal. */
export const slugOf = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f'’.]/g, "").replace(/\$/g, "s").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Where two of them face each other. It's the same page whoever comes first. */
export const duelPath = (a: string, b: string) => `/vs/${[a, b].sort().join("-vs-")}`;
