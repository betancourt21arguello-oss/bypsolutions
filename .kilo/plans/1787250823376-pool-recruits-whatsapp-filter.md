# Pool Filter: Exclude Candidates Present in `recruits`

## Goal

Hide any `formulario-aitrainer` lead from **all three** pool tabs (Available, Claimed, Disqualified) when its `whatsapp` value matches a `whatsapp` value in the `recruits` table.

## Context

- `PoolSection` in `src/App.tsx` (lines 1083–1565) renders the pool.
- Three sub-views, each with its own fetch function:
  - `fetchLeads` — unclaimed, undisqualified (lines 1100–1118)
  - `fetchClaimedLeads` — claimed by current user, undisqualified (lines 1120–1142)
  - `fetchDisqualifiedLeads` — disqualified (lines 1144–1161)
- `recruits` table has a `whatsapp` column.
- `formulario-aitrainer` table has a `whatsapp` column.
- An existing pattern in `useActiveLeads` (lines 130–139) already does client-side cross-table filtering between `aileads` and `recruits` via `cid`.

## Decision

Apply the filter **client-side** in `PoolSection`, following the existing `useActiveLeads` pattern:

1. Fetch all non-null `whatsapp` values from `recruits`.
2. Build a `Set<string>` of those values.
3. After each of the three `fetch*` functions resolves, filter out any lead whose `whatsapp` is present in the set.

## Implementation Steps

All changes are in `src/App.tsx`.

### 1. Add state for the recruits whatsapp set

Inside `PoolSection`, add:

```tsx
const [recruitsWhatsappSet, setRecruitsWhatsappSet] = useState<Set<string>>(new Set());
```

### 2. Add a helper to fetch recruits whatsapp values

```tsx
const fetchRecruitsWhatsapp = async () => {
  try {
    const { data, error } = await supabase
      .from('recruits')
      .select('whatsapp');

    if (error) {
      console.warn('Could not fetch recruits whatsapp for filtering:', error);
      return;
    }

    const whatsappValues = (data || [])
      .map((r: any) => r.whatsapp)
      .filter(Boolean) as string[];
    setRecruitsWhatsappSet(new Set(whatsappValues));
  } catch (err) {
    console.warn('Error fetching recruits whatsapp:', err);
  }
};
```

### 3. Call `fetchRecruitsWhatsapp` on mount

Add a `useEffect` alongside the existing ones (after line 1173):

```tsx
useEffect(() => {
  fetchRecruitsWhatsapp();
}, []);
```

### 4. Create a reusable filter function

```tsx
const filterOutRecruitedLeads = <T extends { whatsapp: string | null }>(
  leads: T[]
): T[] => {
  if (recruitsWhatsappSet.size === 0) return leads;
  return leads.filter((lead) => !lead.whatsapp || !recruitsWhatsappSet.has(lead.whatsapp));
};
```

### 5. Apply the filter in each fetch function

- In `fetchLeads` (line 1112): replace  
  `setLeads((leadsData || []) as FormularioAitrainerLead[]);`  
  with  
  `setLeads(filterOutRecruitedLeads(leadsData || []));`

- In `fetchClaimedLeads` (line 1136): replace  
  `setClaimedLeads((claimedData || []) as FormularioAitrainerLead[]);`  
  with  
  `setClaimedLeads(filterOutRecruitedLeads(claimedData || []));`

- In `fetchDisqualifiedLeads` (line 1155): replace  
  `setDisqualifiedLeads((disqualifiedData || []) as FormularioAitrainerLead[]);`  
  with  
  `setDisqualifiedLeads(filterOutRecruitedLeads(disqualifiedData || []));`

## Edge Cases

- **Null/empty `whatsapp`** in `formulario-aitrainer`: the filter keeps these leads (only matches when both sides have a truthy value).
- **Null/empty `whatsapp`** in `recruits`: these are ignored by `.filter(Boolean)` when building the set.
- **New recruits added while pool is open**: the `useEffect` only runs on mount. If real-time sync is required, add a Supabase real-time subscription on `recruits` — **out of scope** unless requested.
- **Query failure**: errors are logged to console; the pool still shows all leads rather than crashing.

## Validation

1. Run `npm run typecheck` — ensure no TypeScript errors.
2. Run `npm run build` — ensure the app compiles.
3. Manual test: insert a row in `recruits` with a `whatsapp` value that also exists in `formulario-aitrainer`, confirm it disappears from all three pool tabs.
4. Manual test: insert a row in `recruits` with a `whatsapp` that does NOT exist in `formulario-aitrainer`, confirm no leads are hidden.
