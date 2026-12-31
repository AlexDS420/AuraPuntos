import type { AppAspectMode, BusinessType } from '../../../../types/loyalty';
import HERO_COUNTER_IMAGE from '../../../../assets/images/hero_aurapuntos_counter_1798652013153.jpg';
import RUBRO_CAFE_IMAGE from '../../../../assets/images/rubro_cafeteria_bar_1798652012082.jpg';
import RUBRO_BARBER_IMAGE from '../../../../assets/images/rubro_barberia_salon_1798652012680.jpg';
import RUBRO_BAKERY_IMAGE from '../../../../assets/images/rubro_panaderia_boutique_1798652013274.jpg';
import REWARD_CAPPUCCINO_IMAGE from '../../../../assets/images/reward_cappuccino_1798573003601.jpg';
import REWARD_COLD_BREW_IMAGE from '../../../../assets/images/reward_cold_brew_1798573005061.jpg';
import REWARD_CAKE_IMAGE from '../../../../assets/images/reward_coffee_cake_1798573005216.jpg';
import REWARD_BRUNCH_IMAGE from '../../../../assets/images/reward_brunch_two_1798573005274.jpg';

export const REWARD_EXAMPLES = [
  {
    name: 'Un café de la casa',
    detail: 'Ideal para celebrar una visita frecuente.',
    image: REWARD_CAPPUCCINO_IMAGE,
    alt: 'Capuchino con arte latte servido en una taza blanca',
  },
  {
    name: 'Cold brew de temporada',
    detail: 'Un premio fresco para los días de calor.',
    image: REWARD_COLD_BREW_IMAGE,
    alt: 'Cold brew con leche en vaso de vidrio',
  },
  {
    name: 'Porción de torta',
    detail: 'Convierte un antojo en la próxima visita.',
    image: REWARD_CAKE_IMAGE,
    alt: 'Porción de torta artesanal acompañada de café',
  },
  {
    name: 'Brunch para compartir',
    detail: 'Un premio especial para tus mejores clientes.',
    image: REWARD_BRUNCH_IMAGE,
    alt: 'Brunch con croissants y bebidas en una mesa de cafetería',
  },
];

interface PreviewIndustryPreset {
  id: string;
  label: string;
  businessName: string;
  businessType: BusinessType;
  accentHex: string;
  aspectMode: AppAspectMode;
  memberName: string;
  points: number;
  imageUrl: string;
  imageAlt: string;
}

export const PREVIEW_INDUSTRIES: PreviewIndustryPreset[] = [
  {
    id: 'cafe',
    label: 'Café y Espresso',
    businessName: 'Café Origen',
    businessType: 'Café',
    accentHex: '#059669',
    aspectMode: 'color',
    memberName: 'Camila Torres',
    points: 27,
    imageUrl: RUBRO_CAFE_IMAGE,
    imageAlt: 'Barra de café de especialidad preparando espresso y arte latte',
  },
  {
    id: 'barberia',
    label: 'Barbería y Estudio',
    businessName: 'Navaja & Co.',
    businessType: 'Barbería',
    accentHex: '#e6192e',
    aspectMode: 'dark',
    memberName: 'Mateo Salcedo',
    points: 42,
    imageUrl: RUBRO_BARBER_IMAGE,
    imageAlt: 'Estudio moderno de barbería con sillón minimalista e iluminación natural',
  },
  {
    id: 'panaderia',
    label: 'Panadería y Boutique',
    businessName: 'Panadería Aurora',
    businessType: 'Panadería',
    accentHex: '#7c3aed',
    aspectMode: 'dark',
    memberName: 'Valeria Paredes',
    points: 18,
    imageUrl: RUBRO_BAKERY_IMAGE,
    imageAlt: 'Mostrador artesanal con croissants dorados y pan de masa madre',
  },
];
export { HERO_COUNTER_IMAGE };
