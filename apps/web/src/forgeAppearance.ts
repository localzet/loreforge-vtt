import type {ForgeMaterial,ForgeAtmosphere,ForgeLight} from "@loreforge/contracts";
export const defaultMaterial:ForgeMaterial={color:"#ffffff",roughness:.8,metallic:0,emissive:"#000000",emission:0};
export const defaultAtmosphere:ForgeAtmosphere={weather:"none",fogDensity:.025,fogColor:"#3b404a",ambient:1.05,exposure:1.05,sunColor:"#ffdeba",sunIntensity:1.05,glow:.38,particleRate:180,wind:0};
export const defaultLight:ForgeLight={color:"#ff8a2e",intensity:1.8,flicker:.22,height:1.85};
export const materialPresets:Record<string,ForgeMaterial>={
 "Камень":{...defaultMaterial,color:"#b5a99a",roughness:.93},
 "Старое дерево":{...defaultMaterial,color:"#b98e65",roughness:.86},
 "Сталь":{...defaultMaterial,color:"#c0c6ce",roughness:.32,metallic:.9},
 "Золото":{...defaultMaterial,color:"#e5b34f",roughness:.28,metallic:.85},
 "Кристалл":{...defaultMaterial,color:"#6fc3e6",roughness:.2,metallic:.15,emissive:"#398dff",emission:.65},
 "Лава":{...defaultMaterial,color:"#d66c32",roughness:.68,emissive:"#ff4d12",emission:1.3}
};
export const atmospherePresets:Record<string,ForgeAtmosphere>={
 "Дневной свет":{...defaultAtmosphere,ambient:1.2,sunIntensity:1.3},
 "Катакомбы":{...defaultAtmosphere,weather:"mist",ambient:.28,exposure:1.1,sunIntensity:.24,sunColor:"#b6b8ca",fogDensity:.018,glow:.7},
 "Лунная ночь":{...defaultAtmosphere,ambient:.32,sunIntensity:.42,sunColor:"#8ba9ff",exposure:1.2},
 "Гроза":{...defaultAtmosphere,weather:"rain",ambient:.5,sunIntensity:.5,sunColor:"#a3b8d5",particleRate:230,wind:1.2},
 "Метель":{...defaultAtmosphere,weather:"snow",ambient:.75,sunColor:"#c2d7ff",particleRate:200,wind:1.4},
 "Пепельный мир":{...defaultAtmosphere,weather:"embers",ambient:.4,sunColor:"#ff8a55",sunIntensity:.6,glow:.8,particleRate:110,wind:.6}
};
