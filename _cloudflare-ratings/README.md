# Tool ratings

`velixohub.in/api/ratings/<tool>` stores star ratings and short reviews in a Cloudflare D1 database.
The page side is `/ratings.js`. If this worker is not running, that script shows nothing.

- Stars count at once. Written reviews wait as `pending` until someone approves them.
- Approve or refuse a review for spam, abuse or personal details only, never because it is negative.
  The page promises this.
- No names, emails or IP addresses are stored. A salted hash of the IP limits repeat votes and is deleted daily
  (Cloudflare's automatic database backups can keep it for about 7 more days).
- Never add ratings by hand. The owner, family, friends asked to help and anyone paid by the site must not
  rate the tools, and nobody may be offered a reward for a rating.
- Known limit: the daily caps slow a script down but do not stop a determined one. If fake votes appear,
  add Cloudflare Turnstile and mention it on the privacy page.

See what is waiting: `SELECT id, tool, stars, review, created_on FROM ratings WHERE review_status = 'pending';`
Approve: `UPDATE ratings SET review_status = 'approved' WHERE id = ?;`
Refuse the text, keep the stars: `UPDATE ratings SET review = NULL, review_status = 'none' WHERE id = ?;`
Spam (removes the stars too): `DELETE FROM ratings WHERE id = ?;`

To add ratings to a new tool page, put this line right after the tool box:
`<div id="ratings"></div><script src="/ratings.js?v=1" defer></script>`
