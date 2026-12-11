export type Lang = 'en' | 'ar';
export type ThemeMode = 'light' | 'dark';

export type ProductCategory =
  | 'all'
  | 'gift_sets'
  | 'tech'
  | 'drinkware'
  | 'office'
  | 'apparel'
  | 'accessories';

export type FinishMode =
  | 'auto'
  | 'original'
  | 'white'
  | 'silver'
  | 'gold'
  | 'embroidery'
  | 'deboss'
  | 'dark';

export type ConcreteFinish = Exclude<FinishMode, 'auto'>;

export type SurfaceType =
  | 'dark_matte'
  | 'light_matte'
  | 'metallic'
  | 'fabric_dark'
  | 'fabric_light'
  | 'clear_pvc';

export type FitPreset = 'compact' | 'balanced' | 'bold';
export type BadgeBacking = 'none' | 'white_pill' | 'white_circle' | 'frosted_pill';
export type LogoMaskShape = 'none' | 'circle' | 'rounded';

export interface RgbColor {
  r: number;
  g: number;
  b: number;
}

export interface CropRect {
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0.1..1
  h: number; // 0.1..1
}

export interface LogoPrepSettings {
  removeBackground: boolean;
  removeEnclosedHoles: boolean;
  tolerance: number; // 10..90
  eyedropperColors: RgbColor[];
  crop: CropRect;
  maskShape: LogoMaskShape;
  badgeBacking: BadgeBacking;
  colorSwaps: Record<string, string>; // source hex -> target hex
  sloganText: string;
}

export const DEFAULT_LOGO_PREP: LogoPrepSettings = {
  removeBackground: true,
  // Off by default: global hole removal erases white text/details inside colored badges
  removeEnclosedHoles: false,
  tolerance: 34,
  eyedropperColors: [],
  crop: { x: 0, y: 0, w: 1, h: 1 },
  maskShape: 'none',
  badgeBacking: 'none',
  colorSwaps: {},
  sloganText: '',
};

export interface Point2D {
  x: number; // 0..1 normalized
  y: number; // 0..1 normalized
}

export interface PrintZone {
  id: string;
  label: string;
  corners: [Point2D, Point2D, Point2D, Point2D];
  surface: SurfaceType;
  defaultFinish: ConcreteFinish;
  opacity: number;
  clipShape?: 'rect' | 'ellipse';
  shadingStrength?: number;
}

export interface Product {
  id: string;
  nameEn: string;
  nameAr: string;
  subtitleEn: string;
  subtitleAr: string;
  category: Exclude<ProductCategory, 'all'>;
  imageUrl: string;
  featured?: boolean;
  active: boolean;
  sortOrder: number;
  zones: PrintZone[];
}

export interface BrandConfig {
  name: string;
  headlineEn: string;
  headlineAr: string;
  mottoEn: string;
  mottoAr: string;
  bioEn: string;
  bioAr: string;
  instagramHandle: string;
  instagramUrl: string;
  whatsappNumber: string;
  whatsappDisplay: string;
  logoUrl: string;
  primaryColor: string;
  accentColor: string;
}

export interface ItemAdjustment {
  offsetX: number; // -0.45..0.45
  offsetY: number; // -0.45..0.45
  scale: number; // 0.35..1.65
  rotation: number; // -180..180 degrees
  opacity: number; // 0.25..1.0
  finish: FinishMode;
  logoChoice?: 'auto' | 'primary' | 'icon';
}

export const DEFAULT_ADJUSTMENT: ItemAdjustment = {
  offsetX: 0,
  offsetY: 0,
  scale: 1,
  rotation: 0,
  opacity: 1,
  finish: 'auto',
  logoChoice: 'auto',
};

export interface ShortlistItem {
  productId: string;
  quantity: number;
}

export interface QuoteRecord {
  id: string;
  clientName: string;
  companyName: string;
  phone: string;
  channel: 'whatsapp' | 'instagram';
  lang: Lang;
  notes: string;
  items: Array<{
    productId: string;
    nameEn: string;
    nameAr: string;
    quantity: number;
    finish: string;
  }>;
  status: 'new' | 'contacted' | 'quoted' | 'closed';
  adminNote?: string;
  createdAt: string;
}

export interface DominantColor {
  hex: string;
  r: number;
  g: number;
  b: number;
  ratio: number;
}

export interface ProcessedLogo {
  fileName: string;
  width: number;
  height: number;
  avgLuminance: number;
  hasChromaticColors: boolean;
  dominantColors: DominantColor[];
  /** Variant canvases ready for instant 60fps rendering */
  variants: Record<ConcreteFinish, HTMLCanvasElement> & {
    smartOnDark: HTMLCanvasElement;
    smartOnLight: HTMLCanvasElement;
    embroideryOnLight: HTMLCanvasElement;
  };
}
