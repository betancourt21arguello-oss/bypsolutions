"use client";

/**
 * Escenario único del laboratorio: integra la escena dentro de la tarjeta del paso.
 * Three.js se carga de forma diferida; si no hay WebGL, el equipo es de gama baja
 * o el usuario prefiere movimiento reducido, se usa el respaldo SVG.
 */
import dynamic from "next/dynamic";
import type { RobotSceneModel } from "@/lib/robot-appearance";
import SceneStatic from "./scene-static";

const RobotScene = dynamic(() => import("./robot-scene"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full w-full items-center justify-center text-[0.78rem] text-[var(--tinta-tenue)]">
      Preparando la escena...
    </div>
  ),
});

export default function SceneStage({
  model,
  usar3d,
  onError,
}: {
  model: RobotSceneModel;
  usar3d: boolean;
  onError?: () => void;
}) {
  return usar3d ? <RobotScene model={model} onError={onError} /> : <SceneStatic model={model} />;
}
