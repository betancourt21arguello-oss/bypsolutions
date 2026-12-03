import { MemberTier } from "../types";
import RobotAvatarTier1 from "./RobotAvatarTier1";
import RobotAvatarTier2 from "./RobotAvatarTier2";

interface RobotAvatarProps {
  horas: number;
  /** Racha semanal activa (25h+). Con racha el bot NUNCA se muestra en reposo. */
  enRacha?: boolean;
  size?: number;
  /** Semanas verdes consecutivas, para el badge motivador. */
  semanasEnRacha?: number;
  /** Tier del miembro: cambia el umbral de "meta" (100h T1 / 101h T2). */
  tier?: MemberTier;
  /** Baila feliz al ritmo de la música (solo Tier 2). */
  bailando?: boolean;
}

/**
 * Dispatcher del robot avatar.
 *   - Tier 1: el mismo robot de siempre (RobotAvatarTier1).
 *   - Tier 2: robot bailador NOVA v2 (RobotAvatarTier2).
 */
export default function RobotAvatar({
  horas,
  enRacha = false,
  size,
  semanasEnRacha = 0,
  tier = 1,
  bailando = true,
}: RobotAvatarProps) {
  if (tier === 2) {
    return (
      <RobotAvatarTier2
        horas={horas}
        enRacha={enRacha}
        size={size}
        semanasEnRacha={semanasEnRacha}
        tier={tier}
        bailando={bailando}
      />
    );
  }
  return (
    <RobotAvatarTier1
      horas={horas}
      enRacha={enRacha}
      size={size}
      semanasEnRacha={semanasEnRacha}
      tier={tier}
    />
  );
}
