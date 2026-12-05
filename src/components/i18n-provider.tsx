"use client";

import { createContext, useContext, type ReactNode } from "react";
import { makeT, type Locale } from "@/lib/i18n";

const LocaleContext = createContext<Locale>("de");

export function I18nProvider({ locale, children }: { locale: Locale; children: ReactNode }) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

/** Übersetzungsfunktion für Client-Komponenten. */
export function useT() {
  return makeT(useContext(LocaleContext));
}
