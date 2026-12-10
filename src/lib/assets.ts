import type { CatalogImageKey } from '../shared/types';

// Exact paths returned by generate_image & user-attached logo asset
export const ASSETS = {
  brandLogo: '/assets/aistudio/Fresh_Market_Handshake_Logo_e763f942.png',
  heroBazar: '/src/assets/images/hero_dhaka_bazar_1796880353673.jpg',
  freshVegetables: '/src/assets/images/service_fresh_vegetables_1796880355563.jpg',
  fishMeat: '/src/assets/images/service_fish_meat_1796880381444.jpg',
  eveningDelivery: '/src/assets/images/service_evening_delivery_1796880406840.jpg',
  catalogVegetables: '/src/assets/images/catalog_vegetables_1796882184716.jpg',
  catalogFruits: '/src/assets/images/catalog_fruits_1796882185721.jpg',
  catalogFish: '/src/assets/images/catalog_fish_1796882228237.jpg',
  catalogMeat: '/src/assets/images/catalog_meat_1796882190258.jpg',
  catalogDairyEggs: '/src/assets/images/catalog_dairy_eggs_1796882185953.jpg',
  catalogSpicesPantry: '/src/assets/images/catalog_spices_pantry_1796882235884.jpg',
} as const;

export const CATALOG_IMAGES: Record<CatalogImageKey, string> = {
  vegetables: ASSETS.catalogVegetables,
  fruits: ASSETS.catalogFruits,
  fish: ASSETS.catalogFish,
  meat: ASSETS.catalogMeat,
  dairy_eggs: ASSETS.catalogDairyEggs,
  spices_pantry: ASSETS.catalogSpicesPantry,
};

export const WHATSAPP_NUMBER =
  (import.meta.env.VITE_WHATSAPP_NUMBER as string | undefined)?.replace(/[^\d]/g, '') ||
  '8801979915165';

export const PUBLIC_PHONE_DISPLAY = '01979-915165';

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function buildDirectWhatsAppUrl(phone: string, message: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const intl = digits.startsWith('880')
    ? digits
    : digits.startsWith('0')
      ? `88${digits}`
      : `880${digits}`;
  return `https://wa.me/${intl}?text=${encodeURIComponent(message)}`;
}
