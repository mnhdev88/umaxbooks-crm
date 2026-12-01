-- 122_lead_scopes.sql
--
-- Scope of Work per lead (lead detail page → More → Scope of Work).
--
-- Built on the service agreement's layout, minus everything contractual: no
-- payment/card details, acknowledgments or signatures. It is a working document
-- the rep fills in and edits while scoping the job, then downloads as a PDF.
--
-- One row per lead, edited in place (unlike contracts, which are snapshots).
-- Read and written only through /api/leads/[id]/scope, which checks the
-- caller's role and that the lead is visible to them under leads RLS, then uses
-- the service client. RLS is on with an admin-only policy so the table is never
-- reachable directly from the browser by other roles.

CREATE TABLE IF NOT EXISTS lead_scopes (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id           uuid NOT NULL UNIQUE REFERENCES leads(id) ON DELETE CASCADE,

  -- Client information
  business_name     text,
  contact_person    text,
  address           text,
  city              text,
  state             text,
  zip_code          text,
  phone             text,
  client_email      text,

  -- Service details
  package           text,
  project_name      text,
  start_date        date,
  delivery_timeline text,

  -- ["Website Design & Development", ...]
  scope_items       jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- Free-text special requirements / notes shown under the scope list
  notes             text,

  updated_by        uuid REFERENCES profiles(id),
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE lead_scopes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins full access on lead_scopes" ON lead_scopes
  USING (get_my_role() = 'admin')
  WITH CHECK (get_my_role() = 'admin');
