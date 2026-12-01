# Profile photos

Clients and experts can choose, preview, save, replace, or remove a photo from **My profile**. Administrators have no photo controls and the API rejects their photo requests. Promoting an account to administrator removes its existing photo.

Saved photos appear in the account menu, expert directory, review participants and feedback, consultation messages, expert connections, and administrator user lists. Initials remain the fallback when no photo exists or an image cannot load.

## Connect Cloudinary

Put these values in the ignored `server/.env` file, then restart the API:

```dotenv
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

Keep all three values on the server. Do not put the secret in chat, source control, or a `VITE_` variable. No unsigned upload preset is required: the server signs uploads and deletions. Without credentials the profile page allows a local preview and explains that saving is unavailable.

The upload accepts JPEG, PNG, or WebP files up to 5 MB. The server checks the input and Cloudinary decodes and crops it to a 512 × 512 WebP image. Photos use public Cloudinary delivery URLs: they are profile images shared with other people in the app, so avoid sensitive images. The browser never uploads document contents to Cloudinary.

## Storage and cleanup

The additive Prisma migration `202612010020_profile_photos` adds photo metadata and a persistent deletion queue. Apply it using the existing `npm --prefix server run db:migrate:deploy` release step. It has been applied locally; hosted changes still require a later release.

Only the authenticated account can change its photo. The API rechecks its role before saving, rejects stale concurrent changes, and keeps the existing photo if an upload or database transaction fails. The database stores the delivery URL and provider identifiers; image bytes stay in Cloudinary.

Replacement, removal, account deletion, and promotion to admin queue the former Cloudinary asset for deletion. The API retries cleanup every minute while running, including after restarts. Cleanup protects assets still in use and only touches the configured cloud and the app's profile-photo namespace. Cloudinary CDN invalidation may take time.

## Verification

Backend tests cover provider signatures, file validation, ownership and role checks, cookie CSRF protection, rollback, concurrent saves, and cleanup retries. Browser tests use an isolated database and a synthetic Cloudinary transport to check client/expert upload, persistence, shared views, replacement, removal, admin exclusion, and error states. The fixture is imported only by the E2E launcher and cannot activate in the normal application process.

A live check on 1 December 2026 successfully uploaded a synthetic image, verified its signed response and 512 × 512 WebP delivery, and deleted the test asset. Repeat this check when changing Cloudinary credentials or configuring a hosted environment.
