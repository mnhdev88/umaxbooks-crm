-- Client Link: allow a "demo" tab alongside proposal / agreement / SEO audit.
-- The demo itself is read live from `demos` (newest approved temp_url), so only
-- the allowed section list changes here.

ALTER TABLE lead_share_links DROP CONSTRAINT IF EXISTS lead_share_links_sections_check;

ALTER TABLE lead_share_links
  ADD CONSTRAINT lead_share_links_sections_check
  CHECK (sections <@ ARRAY['proposal','contract','audit','demo']::text[]
         AND array_length(sections, 1) >= 1);

COMMENT ON COLUMN lead_share_links.sections IS 'Subset of proposal|contract|audit|demo the client may see on this link.';
