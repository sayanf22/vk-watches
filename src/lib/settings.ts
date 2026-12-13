import type { SiteSettings } from "./types";

/**
 * Contact details shown on the site. Frontend phase: fixed values.
 * Backend phase: read from D1, edited by the Super Admin in Settings.
 */
export const defaultSettings: SiteSettings = {
  businessName: "VK Watches",
  phone: "8169506665",
  whatsappUrl: "https://wa.me/qr/TPQF6CLLGKROD1?s=p",
  email: "vkwatches8@gmail.com",
};

export function getSettings(): SiteSettings {
  return defaultSettings;
}

/** 8169506665 -> "+91 81695 06665" */
export function formatPhone(phone: string): string {
  const d = phone.replace(/\D/g, "").slice(-10);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : phone;
}

export function telHref(phone: string): string {
  const d = phone.replace(/\D/g, "").slice(-10);
  return `tel:+91${d}`;
}
