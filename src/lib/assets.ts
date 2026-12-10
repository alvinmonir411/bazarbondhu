import type { CatalogImageKey } from '../shared/types';

// Static public asset paths served natively by Next.js 16 from /public
export const ASSETS = {
  brandLogo: '/assets/aistudio/Fresh_Market_Handshake_Logo_e763f942.png',
  heroBazar: '/assets/images/hero_dhaka_bazar_1796880353673.jpg',
  heroShopper: '/assets/images/bazar_hero_shopper_1796895266639.jpg',
  catVegetables: '/assets/images/bazar_cat_vegetables_1796894885354.jpg',
  catFish: '/assets/images/bazar_cat_fish_1796895014352.jpg',
  catMeat: '/assets/images/bazar_cat_meat_1796895154941.jpg',
  catFruits: '/assets/images/bazar_cat_fruits_1796894884135.jpg',
  preferenceHands: '/assets/images/bazar_preference_hands_1796895040010.jpg',
  freshVegetables: '/assets/images/service_fresh_vegetables_1796880355563.jpg',
  fishMeat: '/assets/images/service_fish_meat_1796880381444.jpg',
  eveningDelivery: '/assets/images/service_evening_delivery_1796880406840.jpg',
  catalogVegetables: '/assets/images/catalog_vegetables_1796882184716.jpg',
  catalogFruits: '/assets/images/catalog_fruits_1796882185721.jpg',
  catalogFish: '/assets/images/catalog_fish_1796882228237.jpg',
  catalogMeat: '/assets/images/catalog_meat_1796882190258.jpg',
  catalogDairyEggs: '/assets/images/catalog_dairy_eggs_1796882185953.jpg',
  catalogSpicesPantry: '/assets/images/catalog_spices_pantry_1796882235884.jpg',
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
  (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/[^\d]/g, '') ||
  '8801979915165';

export const PUBLIC_PHONE_DISPLAY = '01979-915165';

export const FACEBOOK_URL = (process.env.NEXT_PUBLIC_FACEBOOK_URL || '').trim();

export const INSTAGRAM_URL = (process.env.NEXT_PUBLIC_INSTAGRAM_URL || '').trim();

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
