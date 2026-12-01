# Render and Neon hosting

The hosted application uses one Render Docker web service for both the React
frontend and Express API. Keeping them on the same HTTPS origin preserves secure
cookie authentication and origin checks. Neon provides PostgreSQL; Groq provides
AI inference. Vercel is not required for this architecture.

Profile photos use Cloudinary. When enabling that feature, add the server-only
`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` values to
Render and apply the photo migration as part of the release. See
[profile photo setup](profile-photos.md) for local configuration and verification.

Create the Render service from this repository's `main` branch, with Dockerfile
`./Dockerfile`, context `.`, region Singapore, and the Free compute plan. No custom
build or start command is needed. Render's Environment settings are the source of
truth for secrets and feature flags. Configure the HTTP health check as `/ready`
when using the Dashboard; the application also exposes `/health` for liveness.

Required environment variables:

| Variable | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon pooled connection string with TLS |
| `JWT_SECRET` | Unique random secret, at least 32 characters |
| `TRUST_PROXY_HOPS` | `1` for Render's reverse proxy |
| `API_BEARER_AUTH_ENABLED` | `false` |
| `AI_PROVIDER` | `groq` |
| `GROQ_API_KEY` | Server-side Groq key |
| `GROQ_MODEL` | `openai/gpt-oss-20b` |

On Render, an unset `CLIENT_URL` uses the platform's `RENDER_EXTERNAL_URL`, and an
unset `RELEASE_COMMIT` uses `RENDER_GIT_COMMIT`. An explicit `CLIENT_URL` takes
precedence; set it to the exact HTTPS origin when connecting a custom domain.
The application does not derive trusted origins from incoming request headers.

AI features require `AI_ENABLED=true` and the corresponding production feature
flags: `AI_INTAKE_ENABLED`, `AI_CLAUSE_EXPLANATION_ENABLED`,
`AI_CLAUSE_RECOMMENDATION_ENABLED`, and `AI_PRE_REVIEW_ENABLED`. Human-review
workflows require `HUMAN_REVIEW_ENABLED=true`. These flags control availability;
they do not certify legal quality or satisfy the production release approvals in
[the production runbook](production-runbook.md). Keep password recovery disabled
unless a supported mail delivery service has been configured and tested.

For releases that change the database, back it up first and run
`npm run db:migrate:deploy` from `server` with `DATABASE_URL_UNPOOLED` set to Neon's
direct TLS connection string. Prisma uses this URL for administrative commands;
the application uses the pooled `DATABASE_URL`. Free Render services do not
support pre-deploy commands, so migrations remain an explicit release step.
Never run `db:setup` or the development seed against the hosted database: it
creates demonstration accounts with a known password.

For an initial migration, use a private custom-format `pg_dump` backup and restore
into an empty Neon database with the required extensions, no ownership/ACL changes,
and a single transaction. Verify table counts, row digests with both sessions in
UTC, and saved document hashes before making the service public. Do not commit
database archives, credentials, or environment files. Local hosting credentials
can be kept in the ignored `.env.hosting` file with owner-only permissions.

Render Free services sleep after inactivity and share the workspace's monthly
free-hour allowance. Data lives in Neon and survives Render restarts. See the
[current Render Free limits](https://render.com/docs/free) and
[Neon plan limits](https://neon.com/docs/introduction/plans) before increasing usage.

