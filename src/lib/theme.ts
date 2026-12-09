import { useEffect, useSyncExternalStore } from "react";

/** A aparência é de cada aparelho: o computador do balcão e o celular podem usar temas diferentes. */
export type Theme = "system" | "light" | "dark";

const KEY = "caixa-central:theme";
const listeners = new Set<() => void>();
const read = (): Theme => (window.localStorage.getItem(KEY) as Theme | null) ?? "system";
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => "system" as Theme);
  const dark =
    typeof window !== "undefined" &&
    (theme === "dark" ||
      (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches));

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const setTheme = (next: Theme) => {
    window.localStorage.setItem(KEY, next);
    listeners.forEach((listener) => listener());
  };
  return { theme, dark, setTheme };
}
