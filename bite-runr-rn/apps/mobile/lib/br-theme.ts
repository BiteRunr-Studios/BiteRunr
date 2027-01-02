export const BR = {
  orange: "#FF6A1F",
  orangeDeep: "#993705",
  orangeSoft: "#FFD5A1",
  orangeTint: "#FFEACB",

  paper: "#FFF5DC",
  paper2: "#FFE8BD",
  card: "#FFFCF0",
  ink: "#531C10",
  ink2: "#68392A",
  ink3: "#80523F",
  line: "rgba(83, 28, 16, 0.14)",
  line2: "rgba(83, 28, 16, 0.32)",

  mint: "#2EBE7B",
  mintSoft: "#DDF5E8",
  mintInk: "#1B6B43",
  lilac: "#6E5BFF",
  lilacSoft: "#E6E2FF",
  lilacInk: "#3A2DC2",
  coral: "#FF4D6D",
  coralSoft: "#FFE0E6",
  coralInk: "#B82340",
  yolk: "#FFC542",
  yolkSoft: "#FFF1C4",
} as const;

export const BR_RADIUS = {
  sm: 10,
  md: 13,
  lg: 16,
  xl: 21,
} as const;

export const BR_FONT = {
  serif: "Fraunces_900Black",
  display: "DMSans_700Bold",
  displayRegular: "DMSans_400Regular",
  displayMedium: "DMSans_500Medium",
  displaySemibold: "DMSans_600SemiBold",
  displayExtraBold: "DMSans_800ExtraBold",
  mono: "JetBrainsMono_500Medium",
  monoSemibold: "JetBrainsMono_600SemiBold",
  monoBold: "JetBrainsMono_700Bold",
} as const;

/**
 * `style` presets for Text / TextInput with NativeWind className.
 * Use these instead of Tailwind `font-bold` / `font-semibold` — RN ignores
 * custom fontFamily when fontWeight is set separately.
 */
export const BR_FONT_STYLE = {
  display: { fontFamily: BR_FONT.display },
  displayMedium: { fontFamily: BR_FONT.displayMedium },
  displaySemibold: { fontFamily: BR_FONT.displaySemibold },
  displayExtraBold: { fontFamily: BR_FONT.displayExtraBold },
  mono: { fontFamily: BR_FONT.mono },
  monoSemibold: { fontFamily: BR_FONT.monoSemibold },
  monoBold: { fontFamily: BR_FONT.monoBold },
} as const;

export const BR_SHADOW = {
  card: {
    shadowColor: BR.ink,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 2,
  },
  pop: {
    shadowColor: BR.ink,
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.25,
    shadowRadius: 30,
    elevation: 8,
  },
  primary: {
    shadowColor: BR.orangeDeep,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.5,
    shadowRadius: 0,
    elevation: 3,
  },
  mint: {
    shadowColor: "#2EBE7B",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 16,
    elevation: 6,
  },
} as const;

const palette: [string, string][] = [
  [BR.orangeSoft, BR.orangeDeep],
  [BR.lilacSoft, BR.lilacInk],
  [BR.mintSoft, BR.mintInk],
  [BR.coralSoft, BR.coralInk],
  [BR.paper2, "#7A4A20"],
];

export function avatarColors(name: string): { bg: string; fg: string } {
  const idx = (name.charCodeAt(0) || 0) % palette.length;
  const [bg, fg] = palette[idx];
  return { bg, fg };
}
