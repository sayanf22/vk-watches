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
}

export const HELP: Record<string, PageHelpContent> = {
  home: {
    title: "Home",
    summary: "A quick look at what needs your attention today. Tap any box or list to go to that page.",
    steps: [
      "The buttons at the top start the jobs you do most: record a sale, record a return, add an expense (Staff: add a product, add stock).",
      "The boxes show today's sales, what is not paid yet, customers online and new customers this month.",
      "Money in all accounts opens Money Manager. It shows this month's income and expense.",
      "Latest sales, Not paid yet, Running out and Top customers list the most important rows. Tap See all to open the full page.",
    ],
    tips: ["Numbers update by themselves. You never need to refresh the page."],
  },
  customers: {
    title: "Customers",
    summary: "Everyone who entered an access code, plus customers you add yourself, including business (B2B) customers.",
    steps: [
      "A customer appears here the moment they enter a code with their name and mobile number. There is nothing to approve.",
      "One mobile number is one customer. If the same number comes back, or you add it again, the existing profile is reused. No duplicates.",
      "Tap Add customer to add someone yourself. Choose Business (B2B) to add the business name. Pick the customer type (Wholesaler, Reseller or Normal) so sales use the right prices.",
      "Tap a customer to see their full purchase history: total spent, number of orders, average order, how often they order, a chart of the last 12 months and the watches they buy again and again.",
      "Repeat order opens a new sale with the same watches already added. Watches that are sold out are left out and you are told.",
      "Not paid shows how much the customer still owes across their sales.",
      "Super Admin can edit a customer, and delete one who has no purchases. Customers with purchases are kept so the history stays complete.",
    ],
    tips: ["Search by name, business name or mobile number.", "A green dot means the customer is in the catalogue right now."],
  },
  online: {
    title: "Who's online",
    summary: "Everyone signed in right now, with the time each customer has left.",
    steps: [
      "Customers tab: each row shows name, mobile, type, how long ago they came in, time left and the clock time their session ends.",
      "Need to give someone more time? Tap +30 min, +1 h or +2 h.",
      "A box asks you to confirm and shows the old and the new end time. Tap Yes, add to save it, or Cancel. Their timer updates straight away.",
      "Tap Log out to end someone's session. Confirm, and they see a message saying VK Watches ended the session. They can come back by entering the code again.",
      "Log out all customers ends every customer session in one go, after you confirm.",
      "Team tab: staff and accounts sign-ins. They stay signed in until they log out, but you can log them out here.",
    ],
    tips: ["Time shown in red means less than 10 minutes left.", "A customer session lasts 2 hours."],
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
    summary: "Logins for your staff (products and stock) and accounts people (sales, returns and money).",
    steps: [
      "Tap Add login. Pick Staff or Accounts, type their name and a login ID (small letters, no spaces).",
      "We make a password for you. Share the login ID and password with them in person or on WhatsApp.",
      "They sign in with their login ID and password. There is no approval step.",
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
    tips: ["Demo only: the dashed box lets you reset the sample data. It is removed before launch."],
  },
  products: {
    title: "Products",
    summary: "Every watch in the catalogue. Customers see the photos, name, code, details and only their own price.",
    steps: [
      "Tap Add product. Add up to 8 photos. The first photo is the cover on the catalogue; use the arrows to change the order.",
      "Photos fill a square frame on the website, so square photos with the watch in the middle look best.",
      "Type the watch name and a product code. Customers quote the code on WhatsApp, so keep codes unique.",
      "Pick the brand. Customers browse by brand first, so every watch needs one.",
      "Pick every category that fits: Unisex, Men, Women or Premium Range. A premium men's watch can be in Men and Premium Range at once.",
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
    summary: "Customers shop by brand first, then by category.",
    steps: [
      "Brands become the brand tiles at the top of the catalogue. Each tile shows a watch photo and how many watches the brand has.",
      "Categories become the tabs under the brands. Unisex, Men, Women and Premium Range always show to customers. Any extra category you add (like Smart) shows once a watch uses it.",
      "Type a new category or brand and tap Add.",
      "Tap the pencil to rename one. The new name shows on every product at once.",
      "You can delete a category or brand only when no product uses it.",
    ],
    tips: ["A brand only shows to customers when it has at least one visible watch."],
  },
  sales: {
    title: "Sales",
    summary: "Every sale, with the customer, the watches, and whether it is Paid or Not paid.",
    steps: [
      "Tap Record sale. Step 1: pick the customer. Search by name or mobile, or tap New to add one on the spot. An existing mobile number reuses that customer.",
      "Step 2: browse the watches. Each shows its photo, name, brand, price and stock. Search by name, code or brand, or tap a brand. Tap a watch to add it, then use + and − to set the quantity. Add as many different watches as you like.",
      "The rate comes from the customer's type. You can change a rate on a line if you agreed a special price.",
      "Stock is taken from the warehouses automatically, the one with the most first. You see where each watch comes from.",
      "Step 3: choose Paid or Not paid. If Paid, pick how (Cash, UPI, bank...). The money goes into that mode's account in Money Manager. If Not paid, nothing is recorded in Money Manager yet.",
      "Tap Save sale. Stock goes down and the sale joins the customer's purchase history.",
      "Open a Not paid sale and tap Mark as paid when the money arrives. Pick how it was paid and confirm. It is added to Money Manager at that moment, once.",
    ],
    tips: [
      "Use Today, 7 days, 30 days or All, and the Paid / Not paid buttons, to filter. The boxes show the totals for what you see.",
      "Returns come off the amount: a returned watch lowers what the customer owes or is refunded.",
    ],
  },
  returns: {
    title: "Goods returns",
    summary: "Watches a customer brought back. Each return is linked to its sale.",
    steps: [
      "Tap Record return and find the sale by its number, customer name or mobile.",
      "For each watch that came back, set how many units and which warehouse it goes back into.",
      "You can't return more than was sold. Earlier returns for the same sale are taken into account.",
      "If the sale was Paid, choose how you refunded. The refund is recorded in Money Manager as an expense, in the account of that payment mode.",
      "If the sale was Not paid, no money moves. The returned amount just comes off what the customer owes.",
      "Tap Save return. Stock goes back up by itself.",
    ],
  },
  money: {
    title: "Money Manager",
    summary: "Your business money in one place: income, expenses, accounts, budgets and repeating payments.",
    steps: [
      "Records: this month's income, expense and net. Switch between List and Calendar. The calendar shows each day's income (green) and expense (red); tap a day to see it.",
      "Add entry: pick Expense, Income or Transfer, the amount, the date, the account and a category. Tap Save. Tap an entry later to change or delete it.",
      "Paid sales and refunds appear here by themselves, tagged Sale or Refund. They are locked: change them from Sales or Returns so the books always match.",
      "Stats: switch Weekly, Monthly or Yearly. See income against expense in a bar chart and where the money went in a chart by category.",
      "Accounts: every account and its balance (Cash, Bank, UPI). Tap Transfer to move money between accounts. A balance is worked out from the opening balance and all entries, so it stays correct.",
      "Budget: set a monthly budget for all spending and for each category. The bars show how much is used. It applies every month.",
      "Repeat: rent, salary and other regular payments. Switch on Repeat when adding an entry and it is posted on every due date, once.",
    ],
    tips: [
      "Add every account where you keep money, with its opening balance, so balances match reality.",
      "Transfers aren't income or expense. They only move money between your accounts.",
      "Choose which account each payment mode pays into in Payment modes.",
    ],
  },
  "payment-modes": {
    title: "Payment modes",
    summary: "The choices in Paid by when recording a sale or a refund, and the account each one pays into.",
    steps: [
      "Type a new mode (for example Cheque), pick the account it pays into, and tap Add.",
      "Each mode must have an account. A paid sale goes into that account in Money Manager.",
      "Switch a mode off to hide it from new sales. Old sales still show it.",
      "Tap the pencil to rename. A mode used in any sale can't be deleted, only switched off.",
    ],
    tips: ["Not paid is not a payment mode. It is chosen on the sale itself."],
  },
};

export function helpForPath(path: string): PageHelpContent | null {
  const slug = path.replace(`${ADMIN_BASE}/`, "").split("/")[0];
  return HELP[slug] ?? null;
}

/** Order of sections on the Help page, per role. */
export const HELP_ORDER: Record<Role, string[]> = {
  super: ["home", "customers", "sales", "returns", "money", "payment-modes", "online", "codes", "team", "history", "settings", "products", "stock", "warehouses", "categories"],
  staff: ["home", "products", "stock", "warehouses", "categories"],
  accounts: ["home", "sales", "customers", "returns", "money", "payment-modes"],
};
