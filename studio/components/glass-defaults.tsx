import { LIQUID_GLASS_KEY } from "@/components/theme-script";

const DEFAULTS = {
  enabled: true,
  preset: "water",
  tint: 18,
  blur: 12,
  specular: 65,
  refraction: "soft",
  wallpaper: "aurora",
  scope: "bars",
  controls: true,
  floating: true,
  light: true,
};

const source = `(function(){try{if(!localStorage.getItem(${JSON.stringify(LIQUID_GLASS_KEY)}))localStorage.setItem(${JSON.stringify(LIQUID_GLASS_KEY)},${JSON.stringify(JSON.stringify(DEFAULTS))})}catch(e){}})()`;

export function GlassDefaults() {
  return <script dangerouslySetInnerHTML={{ __html: source }} />;
}
