import { createContext, useContext } from "react";

interface ThemeContextValue {
  theme: "light" | "dark";
  toggle: () => void;
  isDark: boolean;
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  toggle: () => {},
  isDark: false,
});

export const useThemeContext = () => useContext(ThemeContext);
