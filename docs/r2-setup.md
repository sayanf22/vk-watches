# Photo storage in R2

The site runs on the client's Cloudflare account (`vkwatches8@gmail.com`). Product photos can live
in an R2 bucket in **any** Cloudflare account, because the Worker reaches it with an access key
over R2's S3 API. Without the four secrets below, photos stay in the `vk-watches-media` D1
database. Photos saved there before you switch keep working.

## In the account that will hold the photos

1. Sign in at dash.cloudflare.com and open **Storage & databases > R2 > Overview**. The first time,
   add the R2 subscription. It asks for a payment method; the free allowance is 10 GB of storage,
   1 million writes and 10 million reads a month.
2. **Create bucket**: name `vk-watches-photos`, location hint **Asia-Pacific**, storage class
   **Standard**. Leave public access off (no `r2.dev` URL, no custom domain). The site serves the
   photos itself.
3. On the R2 Overview page, copy the **Account ID** (under Account Details).
4. Next to **API Tokens**, select **Manage > Create Account API token**:
   - Name `vk-watches-photos`
   - Permissions **Object Read & Write**
   - **Apply to specific buckets only** > `vk-watches-photos`
   - TTL **Forever**
   Copy the **Access Key ID** and **Secret Access Key**. The secret is shown only once.

## In the client's account (where the Worker runs)

**Workers & Pages > vk-watches > Settings > Variables and Secrets > Add.** Add all four, each with
type **Secret** (plain-text variables are overwritten by the next deploy), then **Deploy**.

| Name | Value |
| --- | --- |
| `R2_ACCOUNT_ID` | Account ID from step 3 (the account that holds the bucket) |
| `R2_ACCESS_KEY_ID` | from step 4 |
| `R2_SECRET_ACCESS_KEY` | from step 4 |
| `R2_BUCKET` | `vk-watches-photos` |

For a bucket created in the EU jurisdiction, also set `R2_ENDPOINT` to
`https://<account id>.eu.r2.cloudflarestorage.com`.

## Check the keys before going live

Put the four values in `web/.env.r2` (ignored by git), then run `node scripts/r2-check.mjs` from
`web/`. It uploads a test file, reads it back, deletes it and checks the key is limited to the
bucket. It never prints the keys. Don't point local development at the live bucket: the local
clean-up job deletes photos the local database doesn't use.

## Check

Sign in at `/vk-admin`, add a product with a new photo, then open the bucket. There is a new object
under `photos/`. The photo also shows in the catalogue.

| Message on upload | Meaning |
| --- | --- |
| `Photo storage is not set up completely. Missing: ...` | Add the named secrets |
| `Photo storage refused the access key` | Wrong key or secret, or the token has no access to this bucket |
| `Photo storage bucket not found` | Wrong `R2_BUCKET` or `R2_ACCOUNT_ID` |

## Moving or handing over

The bucket owner pays for usage above the free allowance. To move the photos to another account,
create a bucket and token there, copy the `photos/` folder across (for example with `rclone`), then
change the four secrets. Nothing in the database changes.
