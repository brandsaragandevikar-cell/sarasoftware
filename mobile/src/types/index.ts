export interface PriceBreakup {
  goldRatePerGram: number;
  netGoldWeight: number;
  goldValue: number;
  diamondValue: number;
  stoneValue: number;
  makingCharges: number;
  makingChargesPerGram?: number;
  grossTotal: number;
  gstRate: number; // e.g. 3%
  gstAmount: number;
  finalPrice: number;
}

export interface BranchAvailability {
  branchId: string;
  branchName: string;
  city: string;
  inStock: boolean;
  quantity: number;
  address?: string;
  contactNumber?: string;
}

export interface Product {
  id: string;
  sku: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  categorySlug?: string;
  categoryId?: string;
  collection?: string;
  material: 'GOLD' | 'SILVER' | 'PLATINUM' | 'DIAMOND';
  purity: '24K' | '22K' | '18K' | '14K' | '925 Silver' | '950 Platinum';
  grossWeight: number; // gross weight in grams
  netWeight: number;  // net weight in grams (without stones/diamonds)
  diamondWeightCarat?: number;
  diamondClarity?: string;
  diamondColor?: string;
  price: number;
  images: string[];
  inStock: boolean;
  isFeatured?: boolean;
  isNewArrival?: boolean;
  priceBreakup: PriceBreakup;
  branchAvailability: BranchAvailability[];
}

export interface LiveMetalRate {
  id: string;
  metal: string;
  purity: string;
  ratePerGram: number;
  change: number; // change from previous day
  updatedAt: string;
}
