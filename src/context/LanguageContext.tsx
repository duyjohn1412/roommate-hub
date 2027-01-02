import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  LANGUAGE_OPTIONS,
  TRANSLATIONS,
  type AppStrings,
  type LanguageOption,
  type SupportedLanguage,
} from '../lib/i18n';

const STORAGE_KEY = 'roommate_hub_language_v1';

interface LanguageContextValue {
  language: SupportedLanguage;
  t: AppStrings;
  languages: readonly LanguageOption[];
  setLanguage: (lang: SupportedLanguage) => Promise<void>;
}

const LanguageContext = createContext<LanguageContextValue>({
  language: 'en',
  t: TRANSLATIONS.en,
  languages: LANGUAGE_OPTIONS,
  setLanguage: async () => {},
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<SupportedLanguage>('en');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'en' || saved === 'vi' || saved === 'de' || saved === 'ja') {
          setLanguageState(saved);
        }
      })
      .catch(() => {});
  }, []);

  const setLanguage = useCallback(async (lang: SupportedLanguage) => {
    setLanguageState(lang);
    await AsyncStorage.setItem(STORAGE_KEY, lang).catch(() => {});
  }, []);

  return (
    <LanguageContext.Provider
      value={{
        language,
        t: TRANSLATIONS[language],
        languages: LANGUAGE_OPTIONS,
        setLanguage,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useI18n(): LanguageContextValue {
  return useContext(LanguageContext);
}
