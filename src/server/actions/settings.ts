/** Super Admin: contact details on the website, and the three access codes. */
import { digits10 } from "../../lib/settings";
import { ApiError } from "../http";
import { Tx, VER } from "../tx";
import { bool, oneOf, str } from "../validate";
import { actorOf, SUPER, type Action } from "./types";

const WA_LINK = /^https:\/\/(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com)\//;
const TYPES = ["wholesale", "reseller", "regular"] as const;

/** Same rule as normaliseCode() in src/lib/access.ts. */
const normaliseCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9-]/g, "").slice(0, 16);

const save: Action = {
  roles: SUPER,
  async run(c, input) {
    const phone = digits10(str(input.phone, "Phone number", 1, 20));
    const whatsappUrl = str(input.whatsappUrl, "WhatsApp link", 1, 200);
    const whatsappNumber = digits10(str(input.whatsappNumber, "WhatsApp number", 1, 20));
    if (phone.length !== 10) throw new ApiError(400, "Enter a 10-digit phone number.");
    if (!WA_LINK.test(whatsappUrl)) throw new ApiError(400, "Use a WhatsApp link starting with https://wa.me/");
    if (whatsappNumber.length !== 10) throw new ApiError(400, "Enter a 10-digit WhatsApp number.");

    const tx = new Tx(c.env.DB).bump({ catalogue: true });
    for (const [k, v] of [["phone", phone], ["whatsappUrl", whatsappUrl], ["whatsappNumber", whatsappNumber]]) {
      tx.add(
        `INSERT INTO settings (k, v, ver) VALUES (?1, ?2, ${VER}) ON CONFLICT(k) DO UPDATE SET v = excluded.v, ver = excluded.ver`,
        k, v,
      );
    }
    tx.audit(actorOf(c), "settings.save", null, { phone, whatsappUrl, whatsappNumber }, c.ip);
    await tx.run();
    return { ok: true };
  },
};

const saveCode: Action = {
  roles: SUPER,
  async run(c, input) {
    const type = oneOf(input.type, "Customer type", TYPES);
    const code = normaliseCode(str(input.code, "Code", 1, 40));
    if (!/^[A-Z0-9-]{4,16}$/.test(code)) throw new ApiError(400, "Use 4 to 16 letters, numbers or dashes.");
    const logoutType = input.logoutType === undefined ? false : bool(input.logoutType, "Log out");
    const taken = await c.env.DB.prepare("SELECT type FROM access_codes WHERE code = ?1").bind(code).first<{ type: string }>();
    if (taken) throw new ApiError(409, "This code is already in use.");

    const tx = new Tx(c.env.DB).bump();
    tx.add(`UPDATE access_codes SET code = ?1, ver = ${VER} WHERE type = ?2`, code, type);
    const ended = logoutType
      ? tx.add(
          `UPDATE sessions SET ended_at = ?1, end_reason = 'admin', ver = ${VER}
           WHERE kind = 'customer' AND customer_type = ?2 AND ended_at IS NULL AND (expires_at IS NULL OR expires_at > ?1)`,
          c.now, type,
        )
      : -1;
    tx.audit(actorOf(c), "codes.save", type, { logoutType }, c.ip);
    const res = await tx.run();
    return { ok: true, count: ended >= 0 ? (res[ended].meta.changes ?? 0) : 0 };
  },
};

export const settingsActions: Record<string, Action> = {
  "settings.save": save,
  "codes.save": saveCode,
};
