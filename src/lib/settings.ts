import type { SiteSettings } from "./types";

/**
 * Default contact details. The Super Admin edits them in Settings
 * (demo: stored in the demo database; backend: D1). Read them with useSettings().
 */
export const defaultSettings: SiteSettings = {
  businessName: "VK Watches",
  phone: "8169506665",
  whatsappUrl: "https://wa.me/qr/TPQF6CLLGKROD1?s=p",
  whatsappNumber: "8169506665",
  email: "vkwatches8@gmail.com",
};

export const digits10 = (phone: string) => phone.replace(/\D/g, "").slice(-10);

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
