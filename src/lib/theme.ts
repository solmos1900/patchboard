/** Dark is the default; only a choice of light is remembered. */
export const THEME_KEY = "patchboard-theme";
/** Matches --background in globals.css. */
export const DARK_BACKGROUND = "#0b1117";

/** Runs before the first paint so light never flashes dark. */
export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="light")document.documentElement.classList.remove("dark")}catch{}`;
