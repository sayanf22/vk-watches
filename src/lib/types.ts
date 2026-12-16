/** Customer types. Each has its own access code and its own price view. */
export type CustomerType = "wholesale" | "reseller" | "regular";

export type AccessRequestStatus = "pending" | "approved" | "rejected" | "expired" | "cancelled";

export interface AccessRequest {
  id: string;
  name: string;
  mobile: string;
  createdAt: number;
  status: AccessRequestStatus;
}

/** What the browser keeps after approval. The real backend uses an httpOnly cookie instead. */
export interface CustomerSession {
  name: string;
  approvedAt: number;
  expiresAt: number;
}

/** Contact details the Super Admin can edit. */
export interface SiteSettings {
  businessName: string;
  phone: string;
  /** Link used by the general WhatsApp buttons (the client's QR link). */
  whatsappUrl: string;
  /** Number used for product enquiries with a prefilled message. */
  whatsappNumber: string;
  email: string;
}

export interface ProductPhoto {
  src: string;
  alt: string;
}

export interface ProductSpec {
  label: string;
  value: string;
}

/**
 * A product as one customer sees it: one price (for their type only) and a
 * sold-out flag. Stock counts and the other price tiers never reach the browser.
 */
export interface CatalogueProduct {
  id: string;
  code: string;
  name: string;
  brand: string;
  category: string;
  price: number;
  soldOut: boolean;
  isNew: boolean;
  photos: ProductPhoto[];
  specs: ProductSpec[];
  addedAt: number;
  /** Only in the admin preview: all three prices. Never sent to customers. */
  allPrices?: Record<CustomerType, number>;
}

export interface Catalogue {
  categories: string[];
  brands: string[];
  products: CatalogueProduct[];
}
