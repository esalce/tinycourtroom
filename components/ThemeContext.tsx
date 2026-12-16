"use client";

import { createContext, useContext } from "react";
import { getTheme, type Theme } from "@/lib/themes";

const ThemeContext = createContext<Theme>(getTheme("winter"));

export const ThemeProvider = ThemeContext.Provider;

/** The active seasonal theme. Scene pieces read their colors and accessories from it. */
export function useTheme(): Theme {
  return useContext(ThemeContext);
}
