import type { SceneLayout } from "./layout";
import { useTheme } from "./ThemeContext";

/**
 * Seasonal decorations. "back" sits on the wall behind the furniture;
 * "front" sits on the floor in front of the stands.
 */
export function ThemeDecor({ layout, layer }: { layout: SceneLayout; layer: "back" | "front" }) {
  const theme = useTheme();
  void layout;
  void layer;
  void theme;
  return null;
}
