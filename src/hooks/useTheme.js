import { useEffect, useLayoutEffect, useState } from "react";

export const THEME_PREFERENCE_STORAGE_KEY =
  document.documentElement.dataset.themeStorageKey ||
  "taskflow-team-board.theme";

function getSystemTheme() {
  return typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function loadThemePreference() {
  const bootPreference = document.documentElement.dataset.themePreference;
  if (
    bootPreference === "light" ||
    bootPreference === "dark" ||
    bootPreference === "system"
  ) {
    return bootPreference;
  }

  try {
    const preference = window.localStorage.getItem(
      THEME_PREFERENCE_STORAGE_KEY
    );
    return preference === "light" || preference === "dark"
      ? preference
      : "system";
  } catch (error) {
    console.error("Unable to restore the saved theme preference.", error);
    return "system";
  }
}

export default function useTheme() {
  const [themePreference, setThemePreference] = useState(
    loadThemePreference
  );
  const [systemTheme, setSystemTheme] = useState(getSystemTheme);
  const theme =
    themePreference === "system" ? systemTheme : themePreference;

  useLayoutEffect(() => {
    const rootElement = document.documentElement;
    rootElement.dataset.theme = theme;
    rootElement.dataset.themePreference = themePreference;
    return () => {
      delete rootElement.dataset.theme;
      delete rootElement.dataset.themePreference;
    };
  }, [theme, themePreference]);

  useEffect(() => {
    const mediaQuery = window.matchMedia?.("(prefers-color-scheme: dark)");
    if (!mediaQuery) return undefined;

    const handleSystemThemeChange = (event) => {
      setSystemTheme(event.matches ? "dark" : "light");
    };

    if (typeof mediaQuery.addEventListener === "function") {
      mediaQuery.addEventListener("change", handleSystemThemeChange);
      return () =>
        mediaQuery.removeEventListener("change", handleSystemThemeChange);
    }
    mediaQuery.addListener(handleSystemThemeChange);
    return () => mediaQuery.removeListener(handleSystemThemeChange);
  }, []);

  useEffect(() => {
    try {
      if (themePreference === "system") {
        window.localStorage.removeItem(THEME_PREFERENCE_STORAGE_KEY);
      } else {
        window.localStorage.setItem(
          THEME_PREFERENCE_STORAGE_KEY,
          themePreference
        );
      }
    } catch (error) {
      console.error("Unable to save the theme preference.", error);
    }
  }, [themePreference]);

  return {
    theme,
    themePreference,
    setThemePreference,
  };
}
