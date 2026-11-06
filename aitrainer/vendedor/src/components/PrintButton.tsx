"use client";

export default function PrintButton() {
  return (
    <button
      onClick={() => window.print()}
      style={{
        background: "#0a0a0a",
        color: "#fff",
        border: "none",
        borderRadius: "6px",
        padding: "10px 28px",
        fontSize: "13px",
        fontWeight: 700,
        cursor: "pointer",
        letterSpacing: ".04em",
        fontFamily: "Helvetica Neue, Arial, sans-serif",
      }}
    >
      🖨 Imprimir / Guardar PDF
    </button>
  );
}
