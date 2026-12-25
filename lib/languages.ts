export const languages = {
  en: "English",
  hi: "हिन्दी",
  gu: "ગુજરાતી",
  mr: "मराठी",
  bn: "বাংলা",
  pa: "ਪੰਜਾਬੀ",
  ta: "தமிழ்",
  te: "తెలుగు",
  kn: "ಕನ್ನಡ",
  ml: "മലയാളം",
  or: "ଓଡ଼ିଆ",
} as const;
export type Language = keyof typeof languages;
export const languageIds = Object.keys(languages) as Language[];
export function code(
  id: Language,
  product: "dictate" | "dub",
): `${Language}-IN`;
export function code(
  id: Language,
  product: "speech" | "translate" | "speak" | "document",
): `${Exclude<Language, "or"> | "od"}-IN`;
export function code(
  id: Language,
  product: "speech" | "dictate" | "translate" | "speak" | "document" | "dub",
) {
  return (
    (id === "or" && !["dictate", "dub"].includes(product) ? "od" : id) + "-IN"
  );
}
