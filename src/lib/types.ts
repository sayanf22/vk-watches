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
  whatsappUrl: string;
  email: string;
}
