# Plan: Materiales mobile optimization + WhatsApp share buttons

## Context
- `portal-app/src/App.tsx` contains `MaterialsSection` (lines ~1367–1461).
- `portal-app/src/styles.css` defines `.main` bottom padding inside `@media (max-width: 1023px)`.
- Bottom nav is fixed and positioned with `env(safe-area-inset-bottom)`, but `.main` uses hardcoded `118px` padding — causing overlap on devices with larger safe-area insets.
- `copyAndShare` (App.tsx:1383) already opens `https://wa.me/?text=...` but only wired to `type === 'text'` items.
- `MessageCircle` from `lucide-react` is already imported and used for WhatsApp elsewhere in the app.

## Changes

### 1. Fix mobile bottom spacing (`src/styles.css`)
**File:** `src/styles.css`  
**Line:** 748  
**Change:**
```css
/* Before */
.main { padding: 20px 16px 118px; }

/* After */
.main { padding: 20px 16px calc(118px + env(safe-area-inset-bottom)); }
```
This keeps existing 118px clearance and adds the device safe-area inset, preventing the fixed bottom nav from overlapping materials content on phones with home indicators.

### 2. Add WhatsApp share buttons for link/file items (`src/App.tsx`)
**File:** `src/App.tsx`  
**Lines:** ~1394–1452  

Replace the single action button rendering inside `MaterialsSection` with conditional JSX:

- `type === 'text'`: keep existing single button (clipboard icon + "Copiar y compartir").
- `type === 'link'` or `type === 'file'`: render two buttons side-by-side:
  1. **Abrir** — calls existing `handleItemClick(item)`.
  2. **Copiar y compartir** — calls `copyAndShare(item)`, uses `<MessageCircle className="w-4 h-4" />` icon.

Example replacement for the current `<button>...</button>` block:
```tsx
{item.type === 'text' ? (
  <button
    onClick={() => copyAndShare(item)}
    className="btn-ghost shrink-0"
  >
    <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-4 h-4">
      <rect x="9" y="9" width="13" height="13" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
    Copiar y compartir
  </button>
) : (
  <div className="flex items-center gap-2 shrink-0">
    <button onClick={() => handleItemClick(item)} className="btn-ghost">
      Abrir
    </button>
    <button onClick={() => copyAndShare(item)} className="btn-ghost">
      <MessageCircle className="w-4 h-4" />
      Copiar y compartir
    </button>
  </div>
)}
```

**Note:** `getActionLabel` becomes unused after this change and can be removed.

### 3. Append URL to WhatsApp text for links (`src/App.tsx`)
**File:** `src/App.tsx`  
**Line:** ~1383  
**Change:** Update `copyAndShare` so link items share the URL alongside the title/description:

```tsx
const copyAndShare = async (item: MaterialItem) => {
  let text = item.shareText || item.description || item.title;
  if (item.type === 'link' && item.url) {
    text = `${text}\n${item.url}`;
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // ignore clipboard errors
  }
  const encoded = encodeURIComponent(text);
  window.open(`https://wa.me/?text=${encoded}`, '_blank', 'noopener,noreferrer');
};
```

File items already have `shareText` where needed (e.g., `afiche-hogar`), so no change required there.

## Validation
- Run `npm run build` or `npm run dev` and verify on mobile viewport (≤1023px):
  - Materials section no longer has bottom-nav overlap.
  - "Enlaces útiles" and "Flyers y material gráfico" items show both "Abrir" and "Copiar y compartir" buttons.
  - "Textos para copiar" still shows only the original clipboard button.
  - Tapping "Copiar y compartir" on a link item copies title + URL and opens WhatsApp share sheet.
