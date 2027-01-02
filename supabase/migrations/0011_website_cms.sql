-- 0011_website_cms.sql
-- Editable Corporate Website CMS stored in Supabase and managed via TK ERP Admin.

CREATE TABLE IF NOT EXISTS public.website_content (
  section_key text PRIMARY KEY,
  content jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.website_content ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "website_content_read_all" ON public.website_content;
CREATE POLICY "website_content_read_all"
  ON public.website_content FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "website_content_admin_write" ON public.website_content;
CREATE POLICY "website_content_admin_write"
  ON public.website_content FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = (select auth.uid())
        AND r.slug IN ('super_admin', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_roles ur
      JOIN public.roles r ON r.id = ur.role_id
      WHERE ur.user_id = (select auth.uid())
        AND r.slug IN ('super_admin', 'admin')
    )
  );

GRANT SELECT ON public.website_content TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.website_content TO authenticated;
GRANT ALL ON public.website_content TO service_role;

-- Seed default sections matching the existing corporate website
INSERT INTO public.website_content (section_key, content) VALUES
  ('announcement', '{"enabled": false, "text": "", "link": "/services"}'::jsonb),
  ('hero', '{"eyebrow": "Training partner of MC-TECH Industrial School", "title": "Career-Focused IT Training & Software Solutions", "subtitle": "Build real-world web, mobile, and ERP skills or partner with us to launch your business website.", "cta_primary": "Explore Services", "cta_secondary": "Contact Us"}'::jsonb),
  ('contact', '{"phone1": "+91 95971 51915", "phone2": "+91 88707 84318", "email1": "tkinfotechsoft@gmail.com", "email2": "dtharunkrishna65@gmail.com", "address": "MKP Nagar, MC-TECH Campus, Kottur, Malayandi Pattinam, Anaimalai Tk, Coimbatore District - 642007"}'::jsonb),
  ('about', '{"heading": "About TK-INFOTECHSOFT", "description": "TK Infotechsoft, an initiative of MC Tech Industrial School, delivers career-based course training, internships, and custom web/ERP software solutions."}'::jsonb)
ON CONFLICT (section_key) DO NOTHING;
