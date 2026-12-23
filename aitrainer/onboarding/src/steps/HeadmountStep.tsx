import { BadgeCheck, PackagePlus, ShieldCheck } from "lucide-react";
import type { HeadmountChoice } from "../flow/types";

interface Props {
  onChoose: (choice: HeadmountChoice) => void;
}

export default function HeadmountStep({ onChoose }: Props) {
  return (
    <div className="ob-step">
      <div className="ob-step-head">
        <span className="ob-step-icon"><ShieldCheck size={20} aria-hidden /></span>
        <div>
          <h1>¿Ya tienes tu headmount?</h1>
          <p>Un soporte de cabeza (arnés) para tu teléfono. Elige una opción para continuar.</p>
        </div>
      </div>

      <div className="choice-list">
        <button type="button" className="choice-card choice-card--stack" onClick={() => onChoose("propio")}>
          <span className="choice-card-icon choice-card-icon--ok"><BadgeCheck size={22} aria-hidden /></span>
          <span className="choice-card-text">
            <strong>Sí, ya tengo uno propio</strong>
            <small>Te mostraremos tus accesos para ingresar a la app y terminar tu registro.</small>
          </span>
          <span className="choice-arrow" aria-hidden>→</span>
        </button>

        <button type="button" className="choice-card choice-card--stack" onClick={() => onChoose("comprar")}>
          <span className="choice-card-icon"><PackagePlus size={22} aria-hidden /></span>
          <span className="choice-card-text">
            <strong>No, adquirir uno en ByP</strong>
            <small>Compra en Mercado Libre, verifica tu orden y firma el contrato de comodato.</small>
          </span>
          <span className="choice-arrow" aria-hidden>→</span>
        </button>
      </div>

      <p className="ob-hint">
        El headmount es un préstamo de uso exclusivo para tus actividades. Al completar las horas requeridas pasa a ser tuyo.
      </p>
    </div>
  );
}
