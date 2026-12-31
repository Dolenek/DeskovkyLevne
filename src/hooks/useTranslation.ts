import { useCallback } from "react";
import { useLocale } from "../contexts/useLocale";
import { translate } from "../i18n/translations";
import type { Translator } from "../types/i18n";

export const useTranslation = () => {
  const { locale, setLocale } = useLocale();
  const t = useCallback<Translator>((key, values) => translate(locale, key, values), [locale]);
  return { locale, setLocale, t };
};
