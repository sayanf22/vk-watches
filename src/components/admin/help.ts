/**
 * Plain-language help for every admin page. Shown under each page title
 * ("How this page works") and all together on the Help page.
 */
import type { Role } from "@/lib/admin/db";
import { ADMIN_BASE } from "./nav";

export interface PageHelpContent {
  title: string;
  summary: string;
  steps: string[];
  tips?: string[];
  /** Different wording per role, where the page differs. */
  roles?: Role[];
}

export const HELP: Record<string, PageHelpContent> = {
  home: {
    title: "Home",
    summary: "A quick look at what needs your attention today. Tap any box or list to go to that page.",
    steps: [
      "Super Admin: the blue bar at the top appears when someone is waiting for approval. Tap it to approve them.",
      "The four boxes show waiting approvals, customers online, today's sales and sold-out watches.",
      "Latest sales lists the 5 newest sales. Running out lists watches with 2 or fewer left in all warehouses.",
      "Staff and Accounts see big buttons for their most common job (add product, add stock, record sale, record return).",
    ],
    tips: ["Numbers update by themselves. You never need to refresh the page."],
  },
  approvals: {
    title: "Approvals",
    summary: "Every customer and every staff or accounts sign-in waits here until you approve it. Nobody gets in without you.",
    steps: [
      "A new card appears by itself when someone asks to come in. It shows their name, mobile number and type (Wholesaler, Reseller, Normal user, Staff or Accounts).",
      "Check the name and number. If you don't know them, tap Reject.",
      "For customers, pick how long they can browse: 2 h (normal), 4 h, 8 h or 1 day.",
      "Tap Approve. Their screen opens the catalogue (or their panel) within a second or two.",
      "The blue bar on each card counts down 2 minutes. If you don't decide in time, the request cancels and they can ask again.",
    ],
    tips: [
      "The customer type comes from the code they typed, so a reseller code always shows reseller prices.",
      "Approved by mistake? Go to Who's online and log them out.",
      "Recently decided shows your last 12 decisions.",
    ],
  },
  online: {
    title: "Who's online",
    summary: "Everyone signed in right now, with the time each customer has left.",
    steps: [
      "Customers tab: each row shows name, mobile, type, how long ago they came in, time left and the clock time their session ends.",
      "Need to give someone more time? Tap +30 min, +1 h or +2 h.",
      "A box asks you to confirm and shows the old and the new end time. Tap Yes, add to save it, or Cancel. Their timer updates straight away.",
      "Tap Log out to end someone's session. Confirm, and they see a message saying VK Watches ended the session.",
      "Log out all customers ends every customer session in one go, after you confirm.",
      "Team tab: staff and accounts sign-ins. They have no time limit, but you can log them out here.",
    ],
    tips: ["Time shown in red means less than 10 minutes left."],
  },
  codes: {
    title: "Access codes",
    summary: "Three codes, one per customer type. The code a customer types decides which prices they see.",
    steps: [
      "Tap the eye to show a code, or the copy button to copy it for WhatsApp.",
      "Share the Wholesaler code only with wholesalers, the Reseller code only with resellers, and the Normal user code with everyone else.",
      "Tap Change code if a code was shared with the wrong person. We suggest a new code, or you can type your own.",
      "The old code stops working at once. Turn on the switch to also log out people of that type who are inside now.",
    ],
    tips: ["Example lines show what one watch costs for each type, so you can check prices are right."],
  },
  team: {
    title: "Team logins",
    summary: "Logins for your staff (products and stock) and accounts people (sales and returns).",
    steps: [
      "Tap Add login. Pick Staff or Accounts, type their name and a login ID (small letters, no spaces).",
      "We make a password for you. Share the login ID and password with them in person or on WhatsApp.",
      "Every time they sign in, you approve them in Approvals. After that their sign-in doesn't expire.",
      "Forgot password? Tap New password, then share the new one. Switch on Log them out now to sign them out of old devices.",
      "Tap Edit to rename, change role, turn a login off (blocks them without deleting) or delete it.",
    ],
    tips: ["Turned off and deleted logins can't sign in. Turning a login off also logs them out."],
  },
  history: {
    title: "Login history",
    summary: "A record of every sign-in: who, when they came in, when they left and how it ended.",
    steps: [
      "Search by name or mobile, or use the Customers / Team buttons to narrow it down.",
      "How it ended shows Online now, Logged out (they left), Logged out by admin, or Time ended.",
    ],
    tips: ["The newest 200 sign-ins are shown."],
  },
  settings: {
    title: "Settings",
    summary: "Contact details on the website and your own password.",
    steps: [
      "Phone number: shown in the website footer. Customers tap it to call.",
      "WhatsApp link: used by the WhatsApp button in the footer (your wa.me QR link works).",
      "WhatsApp number for product enquiries: when a customer taps WhatsApp on a watch or sends their list, the chat opens with this number and the message already typed.",
      "Tap Save contact details. The website shows the new details straight away.",
      "Your login: type your current password, then the new one twice, and tap Change password.",
    ],
    tips: ["Demo only: the dashed box lets you auto-approve everyone or reset the sample data. It is removed before launch."],
  },
  products: {
    title: "Products",
    summary: "Every watch in the catalogue. Customers see the photos, name, code, details and only their own price.",
    steps: [
      "Tap Add product. Add up to 8 photos. The first photo is the cover on the catalogue; use the arrows to change the order.",
      "Photos fill a square frame on the website, so square photos with the watch in the middle look best.",
      "Type the watch name and a product code. Customers quote the code on WhatsApp, so keep codes unique.",
      "Pick a brand and a category. Missing one? Add it in Categories & brands first.",
      "Enter all 3 prices: Wholesale, Reseller and Normal. We warn you if wholesale is higher than normal.",
      "Details (dial size, strap, movement, water resistance) are optional but help customers decide.",
      "Opening stock: type how many you have in each warehouse. You can change stock later in Stock.",
      "Hide from customers keeps the watch saved but takes it off the catalogue.",
    ],
    tips: ["New products show a NEW badge for 7 days.", "Watches with 0 stock in every warehouse show Sold out by themselves."],
  },
  stock: {
    title: "Stock",
    summary: "How many units of each watch are in each warehouse.",
    steps: [
      "Use the search box, or tap Low (2 or fewer) or Sold out to find watches quickly.",
      "Each row shows the units in every warehouse. Every row has four buttons: Add, Remove, Move and Set count.",
      "Add: new units arrived. Pick the warehouse and how many.",
      "Remove: lowers the count. Pick the warehouse, how many, and a reason (damaged, lost, repair, sample, counting mistake).",
      "Move: takes units out of one warehouse and puts them in another. The total stays the same.",
      "Set count: after counting the shelf, type the exact number for each warehouse. Use it to fix any wrong count, up or down.",
      "Tap Review. You see each warehouse's old and new count. Tap Yes to save, or Back to change it.",
      "Recent stock changes lists the last 12 changes with the reason and who made them.",
    ],
    tips: [
      "Sales recorded by Accounts lower stock by themselves, and returns add it back. Don't remove stock by hand for a sale.",
      "At 0 in all warehouses customers see Sold out. Add stock and the watch shows as available again.",
    ],
  },
  warehouses: {
    title: "Warehouses",
    summary: "Your stock locations. All staff and accounts can work on every warehouse.",
    steps: [
      "Each card shows total units and how many different watches are kept there.",
      "Tap Add warehouse to add a new location, or Edit to rename it or add an address.",
      "A warehouse can only be deleted when it has no stock. Move the stock out in Stock first.",
    ],
  },
  categories: {
    title: "Categories & brands",
    summary: "The tabs and brand filter customers use to find watches.",
    steps: [
      "Type a new category or brand and tap Add.",
      "Tap the pencil to rename one. The new name shows on every product at once.",
      "You can delete a category or brand only when no product uses it.",
    ],
    tips: ["Customers only see categories and brands that have at least one product."],
  },
  sales: {
    title: "Sales",
    summary: "Every sale, with the customer, watches, rate and how they paid.",
    steps: [
      "Tap Record sale. Type the customer name, and their mobile if you have it.",
      "Pick the customer type. It fills in the right rate for each watch; you can still change the rate.",
      "Type a watch name or code and tap it to add it. Pick the warehouse it came from and the quantity.",
      "We stop you if a warehouse doesn't have enough units.",
      "Choose Paid by (Cash, UPI and so on), add a note such as a bill number, then tap Save sale.",
      "Stock goes down by itself. Tap any sale in the list to see it in full or record a return.",
    ],
    tips: ["Use Today, 7 days, 30 days or All to change the period. The boxes show the total for that period."],
  },
  returns: {
    title: "Goods returns",
    summary: "Watches a customer brought back. Each return is linked to its sale.",
    steps: [
      "Tap Record return and find the sale by its number, customer name or mobile.",
      "For each watch that came back, set how many units and which warehouse it goes back into.",
      "You can't return more than was sold. Earlier returns for the same sale are taken into account.",
      "Choose how you refunded, add a reason, and tap Save return. Stock goes back up by itself.",
    ],
  },
  "payment-modes": {
    title: "Payment modes",
    summary: "The choices in Paid by when recording a sale or a refund.",
    steps: [
      "Type a new mode (for example Cheque) and tap Add.",
      "Switch a mode off to hide it from new sales. Old sales still show it.",
      "Tap the pencil to rename. A mode used in any sale can't be deleted, only switched off.",
    ],
  },
};

export function helpForPath(path: string): PageHelpContent | null {
  const slug = path.replace(`${ADMIN_BASE}/`, "").split("/")[0];
  return HELP[slug] ?? null;
}

/** Order of sections on the Help page, per role. */
export const HELP_ORDER: Record<Role, string[]> = {
  super: ["home", "approvals", "online", "codes", "team", "history", "settings", "products", "stock", "warehouses", "categories", "sales", "returns", "payment-modes"],
  staff: ["home", "products", "stock", "warehouses", "categories"],
  accounts: ["home", "sales", "returns", "payment-modes"],
};
