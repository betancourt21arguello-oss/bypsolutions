# Apply Form - Step 1, Step 3 & HardwareValidatorID Component

## Objective
1. Restructure device selection in step 1 (dropdown only, no photo)
2. Create new `HardwareValidatorID.tsx` component for ID photo capture with hidden hardware validation
3. Integrate ID photo capture into step 3

## New Component: HardwareValidatorID

### Purpose
- Capture live photo of candidate's ID card (Cédula de Identidad)
- Hidden objective: validate device hardware via EXIF + User-Agent fallback

### Library
- `exif-js` for reading image metadata

### Validation Logic (Hybrid)
1. **Attempt 1: EXIF Data (Strong method)**
   - Extract `Make` and `Model` from EXIF
   - If model matches allowed list (iPhone 12+, Samsung S22+, Pixel 6+): STATUS = `VERIFIED_EXIF`
   - If model is low-end (Xiaomi, Moto, SM-A54): STATUS = `REJECTED_HARDWARE`

2. **Attempt 2: User-Agent Fallback (EXIF empty, typical iOS Safari)**
   - If EXIF empty, read `navigator.userAgent`
   - If UA says "iPhone": STATUS = `NEEDS_MANUAL_REVIEW`
   - If UA contains high-end Android codes (SM-S9, Pixel 6-9): STATUS = `VERIFIED_UA`
   - If UA explicitly shows low-end device: STATUS = `REJECTED_HARDWARE`

### Component Behavior
- Block user ONLY if status is `REJECTED_HARDWARE` (show friendly rejection message)
- For `VERIFIED` or `NEEDS_MANUAL_REVIEW`: continue flow
- Return to parent form: `{ photoFile, hardware_status, detected_model }`

### UI
- Mobile-first Tailwind CSS
- Large camera button with icon: "Tomar foto de mi Cédula"
- `<input type="file" accept="image/*" capture="environment" />`

## Updated Form Flow

### Step 1: Device Disclaimer
- Title: "Aviso de Dispositivo"
- Body: Combined text with question
- Yes/No radio options
- On selecting Yes: show device model dropdown
- Dropdown placeholder: "Selecciona tu modelo de dispositivo"
- On selecting valid model: proceed to step 2
- **Remove**: Device photo capture section

### Step 2: NDA (unchanged)

### Step 3: Personal Data + ID Photo
- Personal data fields (existing)
- New: HardwareValidatorID component
- ID photo capture with hardware validation
- If REJECTED_HARDWARE: show closed state

## Form State Changes

### New Fields (added to existing FormState in types.ts)
- `step2_id_photo_url`: string | null - uploaded ID photo URL
- `step2_hardware_status`: 'VERIFIED_EXIF' | 'VERIFIED_UA' | 'NEEDS_MANUAL_REVIEW' | 'REJECTED_HARDWARE' | ''
- `step2_detected_model`: string | null

### Modified/Removed Fields
- `step0_device_photo_url`: No longer used, can be removed or kept for backwards compatibility
- `step0_exif_verified`: No longer used, can be removed
- `step0_exif_model`: No longer used, can be removed
- `step0_exif_make`: No longer used, can be removed

### Field Naming Convention
- Step index 1 (device disclaimer): step0_* fields
- Step index 2 (NDA): step1_* fields
- Step index 3 (personal data + ID photo): step2_* fields (existing personal data + new ID photo fields)
- Step index 4 (integrity test): step3_* fields
- Step index 5 (signature): step4_* fields

## Supabase Payload Changes
### New columns in `applications` table
- `id_photo_url`: string | null
- `hardware_status`: string
- `detected_model`: string | null

### Modified columns
- `phone_model`: Still stored from dropdown selection (manual input)
- `exif_verified`: No longer relevant, can be deprecated

## Files to Create/Modify
- **CREATE**: `D:\crm byp solutions\aitrainer\apply\HardwareValidatorID.tsx`
- **MODIFY**: `D:\crm byp solutions\aitrainer\apply\App.tsx` - Integrate component, update step 1 and step 3
- **MODIFY**: `D:\crm byp solutions\aitrainer\apply\types.ts` - Add new form fields
- **Supabase**: May need new columns in applications table for ID photo URL and hardware status

## Dependencies
- `exif-js` is NOT currently installed in `D:\crm byp solutions\package.json` - needs to be added

## Validation Edge Cases
- EXIF returns model but it's not in allowed list → REJECTED_HARDWARE
- EXIF returns empty → fallback to User-Agent
- User-Agent shows iPhone → NEEDS_MANUAL_REVIEW (recruiter validates later)
- User takes photo but it's not an ID card → EXIF may still show device info, proceed
- User uploads from gallery instead of camera → EXIF may still work

## Open Question
1. **Conflict resolution**: User manually selects valid device in step 1 dropdown, but ID photo EXIF/UA validation in step 3 returns `REJECTED_HARDWARE`. Should the form:
   - Block and show rejection (photo validation wins)? OR
   - Allow proceeding (dropdown selection wins)?

## Risks
- `exif-js` library may not be installed; need to check package.json
- iOS Safari may strip EXIF even from camera capture
- Supabase schema changes required for new fields
- Form state key naming convention needs to stay consistent
