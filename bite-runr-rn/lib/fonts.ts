import { BR, BR_FONT } from "./br-theme";

export const FONTS = {
  display: {
    regular: BR_FONT.displayRegular,
    medium: BR_FONT.displayMedium,
    semibold: BR_FONT.displaySemibold,
    bold: BR_FONT.display,
    extrabold: BR_FONT.displayExtraBold,
  },
  mono: {
    regular: BR_FONT.mono,
    medium: BR_FONT.mono,
    semibold: BR_FONT.monoSemibold,
    bold: BR_FONT.monoBold,
  },
};
export const COLORS = { ...BR, mintDeep: BR.mintInk, coralDeep: BR.coralInk };
