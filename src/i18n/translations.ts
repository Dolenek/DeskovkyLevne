import { cs } from "./cs";
import { en } from "./en";

const translations = { cs, en };
export type LocaleKey = keyof typeof translations;
export type TranslationKey = keyof typeof cs;
export type TranslationValues = Record<string, string | number>;

export const translate = (locale: LocaleKey, key: TranslationKey, values?: TranslationValues): string => {
  const template = translations[locale][key];
  if (!values) return template;
  return Object.entries(values).reduce(
    (message, [name, value]) => message.replaceAll(`{{${name}}}`, String(value)),
    template,
  );
};
