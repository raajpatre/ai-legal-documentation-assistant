CREATE TABLE "profile_photos" (
  "user_id" UUID PRIMARY KEY REFERENCES "users"("user_id") ON DELETE CASCADE,
  "url" TEXT NOT NULL,
  "public_id" TEXT NOT NULL,
  "cloud_name" TEXT NOT NULL,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "profile_photo_owner_namespace" CHECK (
    "public_id" ~ ('^saraldocs/profile-photos/' || "user_id"::text || '/[0-9a-f-]{36}$')
    AND "url" ~ '^https://res[.]cloudinary[.]com/'
  ),
  UNIQUE ("cloud_name", "public_id")
);
CREATE TABLE "profile_photo_deletions" (
  "cleanup_id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "public_id" TEXT NOT NULL,
  "cloud_name" TEXT NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "next_attempt_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("cloud_name", "public_id")
);
CREATE INDEX "profile_photo_deletions_cloud_name_next_attempt_at_idx"
  ON "profile_photo_deletions" ("cloud_name", "next_attempt_at");

-- Asset cleanup survives crashes, replacements, and account deletion cascades.
CREATE FUNCTION enqueue_profile_photo_cleanup() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' OR OLD.public_id IS DISTINCT FROM NEW.public_id OR OLD.cloud_name IS DISTINCT FROM NEW.cloud_name THEN
    EXECUTE format('INSERT INTO %I.profile_photo_deletions (public_id, cloud_name) VALUES ($1, $2) ON CONFLICT (cloud_name, public_id) DO NOTHING', TG_TABLE_SCHEMA)
      USING OLD.public_id, OLD.cloud_name;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER profile_photo_cleanup AFTER UPDATE OR DELETE ON "profile_photos"
  FOR EACH ROW EXECUTE FUNCTION enqueue_profile_photo_cleanup();
