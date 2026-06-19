# Supabase Setup for ByP Solutions CRM

**Project URL:** `https://pvnenwnfrjhvydnvdlaq.supabase.co`

Both files (`talent.html` and `form.html`) use the same Supabase project. Here's everything you need to set up.

---

## STEP 1 — Create the `candidates` table (used by `form.html`)

The application form inserts candidate submissions into this table. Run this in the **Supabase SQL Editor** (`https://supabase.com/dashboard/project/pvnenwnfrjhvydnvdlaq/sql/new`):

```sql
-- ============================================
-- TABLE: candidates (application form submissions)
-- ============================================
CREATE TABLE IF NOT EXISTS candidates (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  created_at      TIMESTAMPTZ DEFAULT now() NOT NULL,

  -- Profile
  full_name       TEXT NOT NULL,
  role_type       TEXT NOT NULL,
  category_id     INTEGER NOT NULL CHECK (category_id BETWEEN 1 AND 5),
  summary         TEXT NOT NULL DEFAULT '',

  -- Contact
  whatsapp        TEXT NOT NULL,
  email           TEXT NOT NULL,

  -- Commitment
  job_type        TEXT NOT NULL DEFAULT 'Full-Time' CHECK (job_type IN ('Full-Time', 'Part-Time')),

  -- Availability (JSON object, e.g. {"Mon":["09-12","12-15"], "Tue":[...]})
  availability    JSONB DEFAULT '{}'::jsonb NOT NULL,

  -- Languages (JSON array, e.g. [{language:"English", proficiency:"Fluent"}])
  languages       JSONB DEFAULT '[]'::jsonb NOT NULL,

  -- Compensation
  salary_expectation NUMERIC(4,2) NOT NULL DEFAULT 3.00,

  -- Experience (JSON array, e.g. [{company:"", role:"", duration:""}])
  experience      JSONB DEFAULT '[]'::jsonb NOT NULL,

  -- Education (JSON array, e.g. [{institution:"", degree:"", year:""}])
  education       JSONB DEFAULT '[]'::jsonb NOT NULL,

  -- Media
  photo_url       TEXT,
  media_intro_url TEXT,
  media_type      TEXT DEFAULT 'video' CHECK (media_type IN ('video', 'audio')),

  -- Status workflow
  status          TEXT NOT NULL DEFAULT 'pending_review'
                  CHECK (status IN (
                    'pending_review',
                    'approved',
                    'shortlisted',
                    'interview_requested',
                    'interviewed',
                    'hired',
                    'rejected'
                  ))
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_candidates_email ON candidates (email);
CREATE INDEX IF NOT EXISTS idx_candidates_status ON candidates (status);
CREATE INDEX IF NOT EXISTS idx_candidates_category ON candidates (category_id);
```

---

## STEP 2 — Create the `public_talent_bench` table (used by `talent.html`)

The talent bench page reads from this table to display the vetted talent pool. The page falls back to mock data if the table is empty.

```sql
-- ============================================
-- TABLE: public_talent_bench (displayed talent pool)
-- ============================================
CREATE TABLE IF NOT EXISTS public_talent_bench (
  id                  TEXT PRIMARY KEY,
  full_name           TEXT NOT NULL,
  role_type           TEXT NOT NULL,
  summary             TEXT NOT NULL DEFAULT '',
  photo_url           TEXT,
  category_id         INTEGER NOT NULL CHECK (category_id BETWEEN 1 AND 5),

  -- Skills & tags
  skills              JSONB DEFAULT '[]'::jsonb NOT NULL,
  tags                JSONB DEFAULT '[]'::jsonb NOT NULL,

  -- Availability
  availability_status  TEXT NOT NULL DEFAULT 'standby' CHECK (availability_status IN ('available', 'standby')),
  available_within_48h BOOLEAN DEFAULT false NOT NULL,

  -- Experience (JSON array)
  experience          JSONB DEFAULT '[]'::jsonb NOT NULL,

  -- Education (JSON array)
  education           JSONB DEFAULT '[]'::jsonb NOT NULL,

  -- Media
  media_intro_url     TEXT,
  media_type          TEXT CHECK (media_type IN ('video', 'audio', NULL))
);

-- Indexes for filtering
CREATE INDEX IF NOT EXISTS idx_talent_bench_category ON public_talent_bench (category_id);
CREATE INDEX IF NOT EXISTS idx_talent_bench_availability ON public_talent_bench (available_within_48h);
```

---

## STEP 3 — Enable Row-Level Security (RLS) policies

Both tables need permissive policies so your frontend (anon key) can read/write:

```sql
-- ============================================
-- RLS: candidates
-- ============================================
ALTER TABLE candidates ENABLE ROW LEVEL SECURITY;

-- Allow anonymous INSERT (form submissions)
CREATE POLICY "Allow anonymous insert on candidates"
  ON candidates
  FOR INSERT
  TO anon
  WITH CHECK (true);

-- Allow anonymous SELECT (for portal login / lookup)
CREATE POLICY "Allow anonymous select on candidates"
  ON candidates
  FOR SELECT
  TO anon
  USING (true);

-- Allow authenticated full access (admin panel)
CREATE POLICY "Authenticated full access on candidates"
  ON candidates
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- ============================================
-- RLS: public_talent_bench
-- ============================================
ALTER TABLE public_talent_bench ENABLE ROW LEVEL SECURITY;

-- Allow anonymous SELECT (talent bench browsing)
CREATE POLICY "Allow anonymous select on talent bench"
  ON public_talent_bench
  FOR SELECT
  TO anon
  USING (true);

-- Allow authenticated full access (admin management)
CREATE POLICY "Authenticated full access on talent bench"
  ON public_talent_bench
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
```

---

## STEP 4 — Enable Auth (used by `talent.html` registration modal)

The talent bench has a registration/login modal that calls `supabase.auth.signUp()` and `supabase.auth.signInWithOtp()`. No additional SQL needed, but ensure:

1. Go to **Supabase Dashboard → Authentication → Providers**
2. Ensure **Email** is enabled (it is by default)
3. Set **Site URL** to your deployed domain (e.g. `https://bypsolutions.netlify.app`)
4. Add your domain to **Redirect URLs** for email confirmations

---

## STEP 5 — (Optional) Seed sample talent data

If you want to populate the talent bench with data matching the mock data in `talent.html`, run this:

```sql
INSERT INTO public_talent_bench (id, full_name, role_type, summary, photo_url, category_id, skills, tags, availability_status, available_within_48h, experience, education, media_intro_url, media_type) VALUES

('mock-1', 'Valentina Cruz', 'AI-Augmented Marketing Specialist',
 'Expert in outbound automation, Clay workflows, and AI-driven lead generation. Managed $2M+ ad spend and built automated pipelines for SaaS companies using Make, Airtable, and ChatGPT.',
 '', 1,
 '["Clay","ChatGPT","GoHighLevel","Make.com","Airtable","Lead Gen"]'::jsonb,
 '["available_48h","bilingual"]'::jsonb,
 'available', true,
 '[{"role":"Growth Automation Manager","company":"SaaS Ventures LLC","duration":"2021–2024"},{"role":"Digital Marketing Lead","company":"AgencyScale","duration":"2019–2021"}]'::jsonb,
 '[{"degree":"BSc Marketing & Digital Media","institution":"UNAM","year":"2019"}]'::jsonb,
 NULL, NULL),

('mock-2', 'Andrés Morales', 'GoHighLevel Developer & CRM Architect',
 'Certified GHL expert with 4+ years building automated funnels, CRM migrations, and white-label SaaS setups. Has onboarded 80+ sub-accounts and built custom workflows for real estate, coaching, and e-commerce.',
 '', 5,
 '["GoHighLevel","CRM Architecture","Funnel Design","Zapier","Twilio","White-Label SaaS"]'::jsonb,
 '["available_48h","bilingual"]'::jsonb,
 'available', true,
 '[{"role":"GHL Platform Architect","company":"TechPivot Agency","duration":"2020–2024"},{"role":"CRM Consultant","company":"GrowthOS","duration":"2018–2020"}]'::jsonb,
 '[{"degree":"BEng Systems Engineering","institution":"TEC de Monterrey","year":"2018"}]'::jsonb,
 NULL, NULL),

('mock-3', 'Sofía Ramírez', 'Executive Virtual Assistant',
 'C-suite level EA with expertise in inbox zero methodology, calendar optimization, and executive operations. Managed 3 executives simultaneously while coordinating international travel and high-stakes meetings.',
 '', 3,
 '["Executive Support","Google Workspace","Notion","Travel Coordination","Project Management","Asana"]'::jsonb,
 '["bilingual"]'::jsonb,
 'standby', false,
 '[{"role":"Executive Assistant","company":"Global Consulting Partners","duration":"2020–2024"},{"role":"Office Manager","company":"Nexus Financial","duration":"2018–2020"}]'::jsonb,
 '[{"degree":"BA Business Administration","institution":"Universidad Iberoamericana","year":"2018"}]'::jsonb,
 NULL, NULL),

('mock-4', 'Diego Herrera', 'Video Editor & Content Strategist',
 'Full-stack video editor specializing in short-form viral content, brand storytelling, and multi-platform repurposing. Edited 500+ videos with an average of 2M+ views. Expert in CapCut, Premiere Pro, and After Effects.',
 '', 4,
 '["Premiere Pro","After Effects","CapCut","DaVinci Resolve","Content Strategy","TikTok/Reels"]'::jsonb,
 '["available_48h","bilingual"]'::jsonb,
 'available', true,
 '[{"role":"Senior Video Editor","company":"ViralLab Studios","duration":"2022–2024"},{"role":"Motion Designer","company":"BrandCraft Agency","duration":"2020–2022"}]'::jsonb,
 '[{"degree":"BA Digital Communication & Design","institution":"Universidad Anáhuac","year":"2020"}]'::jsonb,
 NULL, NULL),

('mock-5', 'Isabella Torres', 'Customer Success & Operations Manager',
 'Bilingual CS leader with expertise in SaaS onboarding, churn reduction, and support team management. Reduced churn by 35% and achieved 98% CSAT score across a portfolio of 200+ B2B clients.',
 '', 2,
 '["Intercom","Zendesk","Customer Success","SaaS Onboarding","HubSpot","Team Leadership"]'::jsonb,
 '["bilingual"]'::jsonb,
 'standby', false,
 '[{"role":"Head of Customer Success","company":"CloudOps SaaS","duration":"2021–2024"},{"role":"Customer Operations Lead","company":"ServicePro","duration":"2019–2021"}]'::jsonb,
 '[{"degree":"BA International Business","institution":"ITAM","year":"2019"}]'::jsonb,
 NULL, NULL),

('mock-6', 'Carlos Mendoza', 'Full-Stack Developer & Automation Architect',
 'Senior full-stack developer specializing in React, Node.js, and workflow automation. Built enterprise-grade integrations between Salesforce, HubSpot, and custom APIs. Expert in n8n, Zapier, and Make.com.',
 '', 5,
 '["React","Node.js","TypeScript","n8n","Zapier","Salesforce API","PostgreSQL"]'::jsonb,
 '["available_48h","bilingual"]'::jsonb,
 'available', true,
 '[{"role":"Lead Developer","company":"TechBridge Solutions","duration":"2019–2024"},{"role":"Backend Engineer","company":"DataFlow Inc.","duration":"2017–2019"}]'::jsonb,
 '[{"degree":"BSc Computer Science","institution":"IPN","year":"2017"}]'::jsonb,
 NULL, NULL)

ON CONFLICT (id) DO NOTHING;
```

---

## STEP 6 — (Optional) Promote approved candidates to talent bench

You can create a PostgreSQL function to move a candidate from `candidates` to `public_talent_bench` after approval:

```sql
-- Promote an approved candidate to the talent bench
CREATE OR REPLACE FUNCTION promote_candidate_to_talent(candidate_id UUID)
RETURNS void AS $$
DECLARE
  c RECORD;
BEGIN
  SELECT * INTO c FROM candidates WHERE id = candidate_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Candidate not found'; END IF;

  INSERT INTO public_talent_bench (
    id, full_name, role_type, summary, photo_url, category_id,
    skills, tags, availability_status, available_within_48h,
    experience, education, media_intro_url, media_type
  ) VALUES (
    c.id::text, c.full_name, c.role_type, c.summary, c.photo_url, c.category_id,
    '[]'::jsonb,
    CASE WHEN c.status = 'approved' THEN '["available_48h","bilingual"]'::jsonb ELSE '[]'::jsonb END,
    'available', true,
    c.experience, c.education, c.media_intro_url, c.media_type
  )
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    role_type = EXCLUDED.role_type,
    summary = EXCLUDED.summary,
    photo_url = EXCLUDED.photo_url,
    experience = EXCLUDED.experience,
    education = EXCLUDED.education;

  UPDATE candidates SET status = 'approved' WHERE id = candidate_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Usage:
-- SELECT promote_candidate_to_talent('some-uuid-here');
```

---

## Reference: Table Summary

| Table | Purpose | Used By |
|---|---|---|
| `candidates` | Stores application form submissions | `form.html` (INSERT) |
| `public_talent_bench` | Displays vetted talent pool | `talent.html` (SELECT) |

## Reference: Column Details

| Column | Table | Type | Notes |
|---|---|---|---|
| `category_id` | Both | INTEGER (1–5) | 1=Sales&Marketing, 2=CustomerService, 3=Administrative, 4=Creative&Design, 5=Technical&IT |
| `skills` | talent_bench | JSONB array | e.g. `["GoHighLevel","Clay"]` |
| `tags` | talent_bench | JSONB array | e.g. `["available_48h","bilingual"]` |
| `availability` | candidates | JSONB object | e.g. `{"Mon":["09-12","12-15"]}` |
| `languages` | candidates | JSONB array | e.g. `[{"language":"English","proficiency":"Fluent"}]` |
| `experience` | Both | JSONB array | e.g. `[{"role":"...","company":"...","duration":"..."}]` |
| `education` | Both | JSONB array | e.g. `[{"degree":"...","institution":"...","year":"..."}]` |
| `status` | candidates | TEXT enum | `pending_review`, `approved`, `shortlisted`, `interview_requested`, `interviewed`, `hired`, `rejected` |

## Reference: Supabase Client Configuration

```javascript
const SUPABASE_URL  = "https://pvnenwnfrjhvydnvdlaq.supabase.co";
const SUPABASE_ANON = "sb_publishable_a_g7LglaqhY2hb2K1zz8Ug_ahZ_Lx_c";