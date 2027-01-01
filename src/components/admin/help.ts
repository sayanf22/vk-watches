/**
 * Plain-language help for every admin page, every Money Manager tab, the Help
 * page, changing your own password and Forgot password. Shown under each page title
 * ("How this page works"), on the Help page and in the first-run guide.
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
      "The big buttons at the top start the jobs you do most. Super Admin and Accounts: record a sale, record a return, add an expense. Staff: add a product, add stock.",
      "The boxes show today's sales and what is not paid yet. Super Admin also sees customers online and new customers this month. Accounts sees this month's income and expense. Staff sees products, units, low stock and sold out.",
      "Money in all accounts opens Money Manager. It also shows this month's money in and out.",
      "The lists below show the latest sales, sales not paid yet, watches running out and top customers. Tap See all to open the full page.",
    ],
    tips: ["The numbers refresh by themselves every few seconds. You never need to reload the page."],
  },
  customers: {
    title: "Customers",
    summary: "Everyone who entered an access code, plus customers you add yourself, including business (B2B) customers.",
    steps: [
      "A customer appears here the moment they enter a code with their name and mobile number. There is nothing to approve.",
      "One mobile number is one customer. If the same number comes back, or you add it again, the existing profile is used. No duplicates.",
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
      "A box asks you to confirm and shows the old and the new end time. Tap Yes to save it, or Cancel. Their timer updates straight away.",
      "Tap Log out to end someone's session. Confirm, and they see a message saying VK Watches ended the session. They can come back by entering the code again.",
      "Log out all customers ends every customer session in one go, after you confirm.",
      "Team tab: staff and accounts sign-ins. They stay signed in for up to 30 days, but you can log them out here.",
    ],
    tips: ["Time shown in red means less than 10 minutes left.", "A customer session lasts 2 hours."],
  },
  codes: {
    title: "Access codes",
    summary: "Three codes, one per customer type. The code a customer types decides which prices they see.",
    steps: [
      "Tap the eye to show a code, or the copy button to copy it for WhatsApp.",
      "Share the Wholesaler code only with wholesalers, the Reseller code only with resellers, and the Normal user code with everyone else.",
      "Tap Change code if a code was shared with the wrong person. We suggest a new code, or you can type your own (at least 8 letters or numbers).",
      "The old code stops working at once. People already inside stay until their 2 hours end, unless you turn on the switch to log them out now.",
    ],
    tips: ["The example line shows what one watch costs for each type, so you can check prices are right."],
  },
  team: {
    title: "Team logins",
    summary: "Logins for your staff (products and stock) and accounts people (sales, returns and money).",
    steps: [
      "Tap Add login. Pick Staff or Accounts and type their name.",
      "Type their email or a login ID. This is what they type to sign in. An email address works best, for example ravi@gmail.com.",
      "First sign-in, Type a password: we make a password for you. Share the login and password with them in person or on WhatsApp. They can sign in straight away.",
      "First sign-in, Send an invite email (email logins only): we email them a link to choose their own password. The link works once, for 3 days.",
      "Until they use the invite, their row shows Invite not used yet. No email arrived? Tap Resend invite, then tap again to confirm. Only the newest link works. Once they set a password, the row shows Invite used.",
      "Forgot password? For an email login, tap Send reset link (tap again to confirm): they get a link to choose a new password, and the old one works until they do. Or tap New password to type one and share it. Leave Log them out now on to sign them out of every device.",
      "Tap Edit to rename, change the role, turn a login off (blocks them without deleting) or delete it.",
    ],
    tips: [
      "Turning a login off, or changing its role, logs that person out at once.",
      "Turning a login off, changing its login ID or deleting it makes its email links stop working.",
      "Logins without an email (a plain login ID) can't get emails: use Type a password and New password for them.",
      "At most 80 emails go out a day, and 5 an hour to one login.",
    ],
  },
  history: {
    title: "Login history",
    summary: "A record of every sign-in: who, when they came in, when they left and how it ended.",
    steps: [
      "Search by name or mobile, or use the Customers and Team buttons to narrow it down.",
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
      "Tap Save contact details. The website shows the new details within a minute.",
      "Your login: type your current password, then the new one twice, and tap Change password. Leave Log out my other devices on to sign out everywhere else.",
    ],
  },
  products: {
    title: "Products",
    summary: "Every watch in the catalogue. Customers see the photos, name, code, details and only their own price.",
    steps: [
      "Tap Add product, then Add photos and pick up to 8 photos from your phone or computer. Each photo uploads straight away; wait until Adding… is gone.",
      "The first photo is the cover on the catalogue. Use the arrows on a photo to change the order.",
      "Photos fill a square frame on the website, so use square photos with the watch in the middle.",
      "Type the watch name and a product code. Customers quote the code on WhatsApp, so keep codes unique.",
      "Pick the brand. Customers browse by brand first, so every watch needs one.",
      "Pick every category that fits: Unisex, Men, Women or Premium Range. A premium men's watch can be in Men and Premium Range at once.",
      "Enter all 3 prices: Wholesale, Reseller and Normal. We warn you if wholesale is higher than normal.",
      "Details (dial size, strap, movement, water resistance) are optional but help customers decide.",
      "Opening stock: type how many you have in each warehouse. You can change stock later in Stock.",
      "Hide from customers keeps the watch saved but takes it off the catalogue.",
    ],
    tips: ["New products show a NEW badge for 7 days.", "Watches with 0 stock in every warehouse show Sold out by themselves.", "Customers see changes within a minute."],
  },
  stock: {
    title: "Stock",
    summary: "How many units of each watch are in each warehouse.",
    steps: [
      "Use the search box, or tap Low (2 or fewer) or Sold out to find watches quickly.",
      "Each row shows the units in every warehouse. Every row has four buttons: Add, Remove, Move and Set count.",
      "Add: new units arrived. Pick the warehouse and how many.",
      "Remove: lowers the count. Pick the warehouse, how many, and a reason (damaged, lost, repair, given as sample, counting mistake).",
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
      "If your internet drops while saving, tap Save again. The same sale is never saved twice.",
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
      "Records: every entry of the month, day by day, as a list or a calendar.",
      "Stats: income against expense by week, month or year, and where the money went.",
      "Accounts: what is in each account (Cash, Bank, UPI) and transfers between them.",
      "Budget: a monthly limit for all spending and for each category.",
      "Repeat: rent, salary and other regular payments, posted by themselves on their date.",
      "Paid sales and refunds appear here by themselves, tagged Sale or Refund. Change them from Sales or Returns so the books always match.",
    ],
    tips: [
      "Each tab has its own video: open a tab, then tap How this page works.",
      "Choose which account each payment mode pays into in Payment modes.",
    ],
  },
  "money-records": {
    title: "Money Manager: Records",
    summary: "Every income, expense and transfer of the month, with the month's totals at the top.",
    steps: [
      "The three boxes show this month's income, expense and net (what is left). Use the arrows to change the month.",
      "Tap All, Income, Expense or Transfer, or pick an account, to see only those entries.",
      "Tap Add entry. Pick Expense, Income or Transfer, type the amount and date, pick the account and a category, and tap Save.",
      "Tap an entry to change or delete it.",
      "Paid sales and refunds come in by themselves, marked Sale or Refund. They are locked: change them from Sales or Returns.",
      "Tap Calendar to see each day's income (green) and expense (red). Tap a day to see its entries, or Add to add one on that date.",
    ],
  },
  "money-stats": {
    title: "Money Manager: Stats",
    summary: "Charts of money in and money out, so you see how the business is doing.",
    steps: [
      "Tap Weekly, Monthly or Yearly. Use the arrows to go to the previous or next week, month or year.",
      "The boxes show income, expense and net for that period.",
      "The bar chart shows each day (or each month for Yearly). Green is income, red is expense.",
      "By category shows where the money went, biggest first. Tap Income to see where it came from.",
    ],
    tips: ["Transfers between your own accounts are not counted as income or expense."],
  },
  "money-accounts": {
    title: "Money Manager: Accounts",
    summary: "Every place you keep money and how much is in it today.",
    steps: [
      "The dark box shows the total in all accounts. Each account shows its balance and this month's money in and out.",
      "Tap Transfer to move money between your own accounts, for example cash into the bank. Pick the amount, the From account and the To account, and tap Save.",
      "Tap Account to add a new account. Give it a name, a type and the opening balance (what was in it when you started).",
      "Tap the pencil to rename an account or turn it off. An account with entries can't be deleted, only turned off.",
    ],
    tips: [
      "A balance is the opening balance plus money in, minus money out. It is worked out every time, so it can't drift.",
      "A transfer is not income or expense, so the total stays the same.",
    ],
  },
  "money-budget": {
    title: "Money Manager: Budget",
    summary: "How much you plan to spend each month, and how much is already used.",
    steps: [
      "Total monthly budget: tap Set budget (or Change) and type the amount for all spending in a month.",
      "By category: tap a category under Add a budget for, type the amount per month and tap Save.",
      "Each bar shows how much is used. Amber means you are close to the limit; red means you went over.",
      "Tap the pencil on a category to change its budget or remove it.",
      "Use the arrows to check an earlier month. Tap Categories to add or rename income and expense categories.",
    ],
    tips: ["A budget applies to every month. Spending is counted from the 1st to the last day of the month."],
  },
  "money-repeat": {
    title: "Money Manager: Repeat",
    summary: "Rent, salary and other regular payments that are recorded by themselves.",
    steps: [
      "Tap Add (or Add entry at the top). Fill in the entry as usual, then switch on Repeat this entry.",
      "Pick Every week, Every month or Every year. The first one is dated on the date you chose, then it repeats by itself.",
      "Tap Save. Each due date is posted once, by itself, even when nobody has the panel open.",
      "Tap Pause to stop one for a while, and Resume to start it again. Dates missed while paused are posted when you resume.",
      "Tap the bin to stop it for good. Entries it already posted stay in Records.",
    ],
    tips: [
      "Repeats are checked every 15 minutes and whenever someone opens Money Manager.",
      "A posted entry is a normal entry: if one month's amount was different, change it in Records. Deleting it does not post it again.",
    ],
  },
  "payment-modes": {
    title: "Payment modes",
    summary: "The choices in Paid by when recording a sale or a refund, and the account each one pays into.",
    steps: [
      "Type a new mode (for example Cheque), pick the account it pays into, and tap Add.",
      "Each mode must have an account. A paid sale goes into that account in Money Manager.",
      "To change where a mode pays into, pick another account on its row.",
      "Switch a mode off to hide it from new sales. Old sales still show it.",
      "Tap the pencil to rename. A mode used in any sale can't be deleted, only switched off.",
    ],
    tips: ["Not paid is not a payment mode. It is chosen on the sale itself."],
  },
  password: {
    title: "Change password",
    summary: "Change the password you sign in with. Every login can do this for itself.",
    steps: [
      "Open the menu and tap Change password. On a phone, tap the menu button at the top left or More at the bottom first.",
      "Type the password you use now.",
      "Type the new password twice. Use at least 12 characters that are hard to guess.",
      "Leave Log out my other devices on, so any other phone or computer must sign in again.",
      "Tap Change password. Use the new password next time you sign in.",
    ],
    tips: [
      "Forgot your password? Tap Forgot password? on the sign-in page to get an email link. If you sign in with a login ID (no @), ask the Super Admin to set a new one in Team logins.",
      "Super Admin can also change it in Settings, under Your login.",
    ],
  },
  forgot: {
    title: "Forgot password",
    summary: "Set a new password yourself with an email link, without signing in.",
    steps: [
      "On the sign-in page, tap Forgot password? under the Sign in button.",
      "Type the email you sign in with and tap Send link.",
      "If that email belongs to a VK Watches login, we email it a link. Check the spam folder too. The screen looks the same either way, so nobody can find out which emails have a login.",
      "Open the email \"VK Watches: set a new password\" and tap the link. It works once, for 60 minutes.",
      "Type a new password twice (at least 12 characters) and tap Save password.",
      "Every phone or computer still signed in with the old password is logged out. Sign in again with the new password.",
      "You also get an email saying your password was changed. If it wasn't you, do what that email says at once.",
    ],
    tips: [
      "You sign in with a login ID, not an email? We can't email you: ask the Super Admin to set a new password in Team logins.",
      "A link the Super Admin sends you (an invite or Send reset link) works the same way, for 3 days.",
      "Asked for a link twice? Only the newest link works.",
      "After 3 requests in an hour, wait an hour before asking again.",
      "One email gets at most 3 links a day. No email after that? Ask the Super Admin to send you a reset link.",
    ],
  },
  help: {
    title: "Help",
    summary: "Every page of your panel explained, each with a short video and the steps in words.",
    steps: [
      "Tap a page name under Jump to a page to go straight to its help.",
      "Tap a video to play or pause it. The arrows go one step back or forward, and the bars under the video jump to a step.",
      "Open <page> under each section takes you to that page.",
      "Play the short guide replays the tour you saw on your first sign-in, one chapter per page. You can skip it any time.",
      "Every page also has a How this page works button at the top with the same video and steps.",
    ],
    tips: ["What customers see shows the customer guide, so you can explain the catalogue to a customer."],
  },
};

/** Help for a page path, or for an explicit key such as "money-stats". */
export function helpForPath(path: string, key?: string): PageHelpContent | null {
  const slug = key ?? path.replace(`${ADMIN_BASE}/`, "").split("/")[0];
  return HELP[slug] ?? null;
}

/** Money Manager tab keys, in the order of the tabs on the page. */
export const MONEY_TAB_KEYS = ["money-records", "money-stats", "money-accounts", "money-budget", "money-repeat"] as const;

/** Order of sections on the Help page and chapters in the guide, per role. */
export const HELP_ORDER: Record<Role, string[]> = {
  super: ["home", "customers", "sales", "returns", "money", "payment-modes", "online", "codes", "team", "history", "settings", "products", "stock", "warehouses", "categories", "password", "forgot", "help"],
  staff: ["home", "products", "stock", "warehouses", "categories", "password", "forgot", "help"],
  accounts: ["home", "sales", "customers", "returns", "money", "payment-modes", "password", "forgot", "help"],
};
