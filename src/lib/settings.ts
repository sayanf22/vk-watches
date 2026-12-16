import type { SiteSettings } from "./types";

/**
 * Contact details shown on the site. Frontend phase: fixed values.
 * Backend phase: read from D1, edited by the Super Admin in Settings.
 */
export const defaultSettings: SiteSettings = {
  businessName: "VK Watches",
  phone: "8169506665",
  whatsappUrl: "https://wa.me/qr/TPQF6CLLGKROD1?s=p",
  whatsappNumber: "8169506665",
  email: "vkwatches8@gmail.com",
};

export function getSettings(): SiteSettings {
  return defaultSettings;
}

const digits10 = (phone: string) => phone.replace(/\D/g, "").slice(-10);

/** 8169506665 -> "+91 81695 06665" */
export function formatPhone(phone: string): string {
  const d = digits10(phone);
  return d.length === 10 ? `+91 ${d.slice(0, 5)} ${d.slice(5)}` : phone;
}

export function telHref(phone: string): string {
  return `tel:+91${digits10(phone)}`;
}

/**
 * WhatsApp chat with a prefilled message. The QR link (wa.me/qr/...) can't carry
 * text, so product enquiries use the WhatsApp number instead.
 */
export function whatsappMessageHref(number: string, text: string): string {
  return `https://wa.me/91${digits10(number)}?text=${encodeURIComponent(text)}`;
}
