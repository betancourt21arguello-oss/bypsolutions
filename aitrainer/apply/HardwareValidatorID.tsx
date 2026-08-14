import { useState, useRef, useCallback } from "react";

export type HardwareStatus =
  | "VERIFIED_EXIF"
  | "VERIFIED_UA"
  | "NEEDS_MANUAL_REVIEW"
  | "REJECTED_HARDWARE"
  | "";

export interface HardwareValidatorResult {
  photoFile: File | null;
  hardware_status: HardwareStatus;
  detected_model: string | null;
}

const LOW_END_KEYWORDS = ["xiaomi", "moto", "sm-a", "redmi", "poco"];
const ALLOWED_MODELS = [
  "iPhone 12",
  "iPhone 13",
  "iPhone 14",
  "iPhone 15",
  "iPhone 15 Pro",
  "iPhone 15 Pro Max",
  "Samsung Galaxy S22",
  "Samsung Galaxy S23",
  "Samsung Galaxy S24",
  "Google Pixel 6",
  "Google Pixel 7",
  "Google Pixel 8",
];

function isAllowedModel(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  return ALLOWED_MODELS.some((m) => normalized.includes(m.toLowerCase()));
}

function isLowEndModel(model: string): boolean {
  const normalized = model.trim().toLowerCase();
  return LOW_END_KEYWORDS.some((kw) => normalized.includes(kw));
}

function validateExif(model: string | undefined): HardwareStatus {
  if (!model) return "";
  if (isAllowedModel(model)) return "VERIFIED_EXIF";
  if (isLowEndModel(model)) return "REJECTED_HARDWARE";
  // Unknown model (not in allowed list, not low-end) — could be a newer device.
  // Fall back to UA validation instead of hard-rejecting.
  return "NEEDS_MANUAL_REVIEW";
}

function validateUserAgent(ua: string): HardwareStatus {
  const normalized = ua.toLowerCase();
  // iPhone: check for iPhone model identifiers in UA (e.g., iPhone15,3 = iPhone 14 Pro)
  if (normalized.includes("iphone")) {
    // Extract iPhone model number from UA (e.g., "iPhone15,3", "iPhone16,1")
    const iphoneMatch = ua.match(/iPhone(\d+)[,]/i);
    if (iphoneMatch) {
      const gen = parseInt(iphoneMatch[1], 10);
      // iPhone 12+ = generation 13+ in UA (iPhone13 = iPhone 12, etc.)
      if (gen >= 13) return "VERIFIED_UA";
    }
    return "NEEDS_MANUAL_REVIEW";
  }
  // Samsung: S22/S23/S24 all have SM-S9xx model numbers
  const highEndPatterns = ["sm-s9", "pixel 6", "pixel 7", "pixel 8", "pixel 9"];
  if (highEndPatterns.some((p) => normalized.includes(p))) return "VERIFIED_UA";
  if (LOW_END_KEYWORDS.some((kw) => normalized.includes(kw))) return "REJECTED_HARDWARE";
  return "NEEDS_MANUAL_REVIEW";
}

export default function HardwareValidatorID({
  onChange,
}: {
  onChange: (result: HardwareValidatorResult) => void;
}) {
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [hardwareStatus, setHardwareStatus] = useState<HardwareStatus>("");
  const [detectedModel, setDetectedModel] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exifNotFound, setExifNotFound] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(
    async (file: File) => {
      setLoading(true);
      setError(null);
      setExifNotFound(false);
      setPhotoPreview(URL.createObjectURL(file));

      let exifModel: string | undefined;
      try {
        const EXIF = (await import("exif-js")).default;
        const exifData = EXIF.readFromBinaryFile?.(await file.arrayBuffer());
        exifModel = exifData?.Model;
      } catch {
        exifModel = undefined;
      }

      // If EXIF data is missing (common on mobile browsers which strip metadata),
      // let the user know so they understand validation fell back to UA.
      if (!exifModel) {
        setExifNotFound(true);
      }

      let status = validateExif(exifModel);
      let model = exifModel || null;

      if (status === "" || status === "NEEDS_MANUAL_REVIEW") {
        const ua = navigator.userAgent;
        status = validateUserAgent(ua);
        if (!model && status === "VERIFIED_UA") {
          const match = ua.match(/SM-S\d+|Pixel \d+/i);
          model = match ? match[0] : null;
        }
      }

      setHardwareStatus(status);
      setDetectedModel(model);
      onChange({ photoFile: file, hardware_status: status, detected_model: model });
      setLoading(false);
    },
    [onChange]
  );

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) processFile(file);
    },
    [processFile]
  );

  if (hardwareStatus === "REJECTED_HARDWARE") {
    return (
      <div className="text-center py-8">
        <div className="text-5xl mb-4">⚠️</div>
        <h3 className="text-lg font-bold mb-2">Formulario Cerrado</h3>
        <p className="text-sm" style={{ color: "var(--muted)" }}>
          Tu solicitud no cumple con los requisitos técnicos mínimos para este rol.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-5 space-y-4 fade-in">
      <div>
        <label className="label block mb-2">
          Foto de la Cédula de Identidad
        </label>
        <p className="text-xs mb-3" style={{ color: "var(--muted)" }}>
          Usa la cámara para capturar una imagen clara de tu Cédula de Identidad.
        </p>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={handleFileChange}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="btn btn-primary w-full justify-center"
        >
          📷 Tomar foto de mi Cédula
        </button>
        {photoPreview && (
          <div
            className="mt-3 rounded-xl overflow-hidden border"
            style={{ borderColor: "var(--line)" }}
          >
            <img
              src={photoPreview}
              alt="Preview"
              className="w-full h-48 object-cover"
            />
          </div>
        )}
        {loading && (
          <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>
            Validando dispositivo...
          </p>
        )}
        {hardwareStatus && (
          <p className="text-xs mt-2 font-medium" style={{ color: "var(--good)" }}>
            Estado: {hardwareStatus === "VERIFIED_EXIF" && "Verificado por cámara (EXIF)"}
            {hardwareStatus === "VERIFIED_UA" && "Verificado por dispositivo"}
            {hardwareStatus === "NEEDS_MANUAL_REVIEW" && "Pendiente de revisión manual"}
          </p>
        )}
        {exifNotFound && (
          <p className="text-xs mt-1" style={{ color: "var(--warn)" }}>
            No se encontraron metadatos EXIF en la foto. La validación se realizó con los datos del dispositivo.
          </p>
        )}
        {detectedModel && (
          <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
            Modelo detectado: {detectedModel}
          </p>
        )}
        {error && (
          <p className="text-xs mt-2" style={{ color: "var(--bad)" }}>
            {error}
          </p>
        )}
      </div>
    </div>
  );
}