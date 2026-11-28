// Shared by the theme switch and the layout's before-paint script (plain module: the layout is a server component).
export const THEME_KEY = "siope-theme";
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;
