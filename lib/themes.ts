import { PALETTE } from "@/sprites/palette";

/**
 * Seasonal looks for the courtroom. Each theme recolors the room, adds its own
 * decorations, weather, accessories, confetti and jingle flavor. The judge,
 * litigants and verdict document keep their core colors so text stays legible.
 */

export const THEME_IDS = ["winter", "spring", "summer", "autumn", "disco"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export type Weather = "snow" | "petals" | "motes" | "leaves" | "sparkles";

/** Colors the room is painted with. Keys mirror the PALETTE entries they replace. */
export interface RoomPalette {
  wall: string;
  wallDark: string;
  wood: string;
  woodLight: string;
  woodDark: string;
  rug: string;
  rugTrim: string;
  flagA: string;
  flagB: string;
  sky: string;
  /** Page and header backgrounds around the stage. */
  page: string;
  pageDark: string;
}

export interface Theme {
  id: ThemeId;
  name: string;
  /** One-line description shown in the theme picker. */
  blurb: string;
  room: RoomPalette;
  weather: Weather;
  weatherColors: string[];
  confetti: string[];
}

export const THEMES: Record<ThemeId, Theme> = {
  winter: {
    id: "winter",
    name: "Winter Holidays",
    blurb: "Snow outside, a tree inside, and the judge in a festive hat.",
    room: {
      wall: "#2F4A6B",
      wallDark: "#233953",
      wood: "#B5653A",
      woodLight: "#E39B5A",
      woodDark: "#8A4728",
      rug: "#C4283F",
      rugTrim: "#FFC94A",
      flagA: "#D9364F",
      flagB: "#3E9E5A",
      sky: "#1E2C52",
      page: "#1B2740",
      pageDark: "#111A2C",
    },
    weather: "snow",
    weatherColors: ["#FFFFFF", "#DDEBFF"],
    confetti: ["#D9364F", "#3E9E5A", "#FFFFFF", "#FFC94A", "#8FD3F4"],
  },
  spring: {
    id: "spring",
    name: "Spring Blossom",
    blurb: "Tulips on the bench, blossoms in the window, petals in the air.",
    room: {
      wall: "#5E8C6A",
      wallDark: "#4C7457",
      wood: "#C98A55",
      woodLight: "#EDB97E",
      woodDark: "#9A6236",
      rug: "#E06C9F",
      rugTrim: "#FFF3D6",
      flagA: "#FF8FA8",
      flagB: "#FFC94A",
      sky: "#9EDCF7",
      page: "#2C3D33",
      pageDark: "#1E2B24",
    },
    weather: "petals",
    weatherColors: ["#FFB3C4", "#FFFFFF", "#FF8FA8"],
    confetti: ["#FF8FA8", "#FFC94A", "#7FDDBE", "#FFFFFF", "#C9A2F0"],
  },
  summer: {
    id: "summer",
    name: "Summer Beach",
    blurb: "Sunshine, sunglasses, and a beach ball nobody admits to bringing.",
    room: {
      wall: "#2F8FA3",
      wallDark: "#257585",
      wood: "#D9A066",
      woodLight: "#F4CE8F",
      woodDark: "#A8733E",
      rug: "#FF7A45",
      rugTrim: "#FFF3D6",
      flagA: "#FF7A45",
      flagB: "#FFC94A",
      sky: "#7FD6F7",
      page: "#173F4A",
      pageDark: "#0F2C34",
    },
    weather: "motes",
    weatherColors: ["#FFF3D6", "#FFE58A"],
    confetti: ["#FF7A45", "#FFC94A", "#2FC4D6", "#FFFFFF", "#FF8FA8"],
  },
  autumn: {
    id: "autumn",
    name: "Autumn Harvest",
    blurb: "Falling leaves, pumpkins by the stand, and cozy knit hats.",
    room: {
      wall: "#7A3B2E",
      wallDark: "#622E24",
      wood: "#9C5A2E",
      woodLight: "#CF8A4E",
      woodDark: "#6E3B1C",
      rug: "#D97A1E",
      rugTrim: "#FFC94A",
      flagA: "#E0862B",
      flagB: "#B8402B",
      sky: "#F4B66A",
      page: "#3A1F1A",
      pageDark: "#271410",
    },
    weather: "leaves",
    weatherColors: ["#E0862B", "#C8452B", "#FFC94A", "#9C5A2E"],
    confetti: ["#E0862B", "#C8452B", "#FFC94A", "#7A9E3B", "#FFF3D6"],
  },
  disco: {
    id: "disco",
    name: "Disco Night Court",
    blurb: "Surprise! A mirror ball, a light-up floor, and order in the groove.",
    room: {
      wall: "#2A1748",
      wallDark: "#1D0F35",
      wood: "#7B4BB8",
      woodLight: "#A77BE0",
      woodDark: "#55308A",
      rug: "#FF4FA3",
      rugTrim: "#4FF0FF",
      flagA: "#FF4FA3",
      flagB: "#4FF0FF",
      sky: "#120A2A",
      page: "#150A28",
      pageDark: "#0B0518",
    },
    weather: "sparkles",
    weatherColors: ["#FFFFFF", "#4FF0FF", "#FF4FA3", "#FFE45C"],
    confetti: ["#FF4FA3", "#4FF0FF", "#FFE45C", "#B26BFF", "#FFFFFF"],
  },
};

export const DEFAULT_ROOM: RoomPalette = {
  wall: PALETTE.plum,
  wallDark: PALETTE.plumDark,
  wood: PALETTE.wood,
  woodLight: PALETTE.woodLight,
  woodDark: PALETTE.woodDark,
  rug: PALETTE.red,
  rugTrim: PALETTE.gold,
  flagA: PALETTE.pink,
  flagB: PALETTE.mint,
  sky: PALETTE.sky,
  page: PALETTE.ink,
  pageDark: "#1A0F26",
};

export function getTheme(id: ThemeId): Theme {
  return THEMES[id] ?? THEMES.winter;
}

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === "string" && (THEME_IDS as readonly string[]).includes(v);
}

/** Northern-hemisphere season for a date: Dec–Feb winter, Mar–May spring, and so on. */
export function themeForDate(d: Date): ThemeId {
  const m = d.getMonth();
  if (m === 11 || m <= 1) return "winter";
  if (m <= 4) return "spring";
  if (m <= 7) return "summer";
  return "autumn";
}

const STORAGE_KEY = "tinycourt:theme";

export function loadTheme(now = new Date()): ThemeId {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (isThemeId(v)) return v;
  } catch {
    /* storage unavailable */
  }
  return themeForDate(now);
}

export function saveTheme(id: ThemeId) {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* storage unavailable: keep the in-memory choice */
  }
}
