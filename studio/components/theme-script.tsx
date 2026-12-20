const THEME_CSS_KEY = "fenix-theme-css";
const THEME_STYLE_ID = "fenix-theme";
const LIQUID_GLASS_KEY = "fenix-liquid-glass";

const source = `(function(){try{var c=localStorage.getItem("${THEME_CSS_KEY}");if(c){var s=document.createElement("style");s.id="${THEME_STYLE_ID}";s.textContent=c;document.head.appendChild(s)}var g=JSON.parse(localStorage.getItem("${LIQUID_GLASS_KEY}")||"null");if(g&&g.enabled===true){var r=document.documentElement,d=r.dataset,n=function(v,f){return typeof v==="number"&&isFinite(v)?v:f};d.liquidGlass=String(g.preset);d.glassWallpaper=String(g.wallpaper);d.glassLens=g.refraction===false?"off":typeof g.refraction==="string"?g.refraction:"soft";if(g.scope==="everything")d.glassScope="everything";if(g.controls!==false)r.setAttribute("data-glass-controls","");if(g.floating!==false)r.setAttribute("data-glass-floating","");if(g.light!==false)r.setAttribute("data-glass-light","");r.style.setProperty("--lg-tint",n(g.tint,18)+"%");r.style.setProperty("--lg-blur",n(g.blur,12)+"px");r.style.setProperty("--lg-specular",String(n(g.specular,65)/100))}}catch(e){}})()`;

export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: source }} />;
}

export { LIQUID_GLASS_KEY, THEME_CSS_KEY, THEME_STYLE_ID };
