"use client";

/**
 * Escena 3D del laboratorio /lab-3d. Solo capa visual: toda la interacción
 * vive en botones HTML (lab-flow.tsx). Geometría procedural, sin GLB, sin
 * post-procesado. Se carga con next/dynamic (ssr: false) desde el paso 1.
 */
import { useEffect, useRef } from "react";
import * as THREE from "three";

export type ScenePartes = {
  nucleo: boolean;
  bateria: boolean;
  visor: boolean;
  brazos: boolean;
  base: boolean;
};

export type SceneProps = {
  /** Color del camino (hex). */
  color: string;
  accesorio: "ninguno" | "halo" | "drones" | "cuchillas";
  partes: ScenePartes;
  /** Anillos del portal (paso 1). */
  portal: boolean;
  /** false → render estático (reduced motion / equipo de gama baja). */
  animar: boolean;
};

type Api = {
  update: (p: SceneProps) => void;
};

const PIXEL_RATIO_MAX = 1.5;

export default function RobotScene(props: SceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<Api | null>(null);
  const propsRef = useRef(props);

  // Montaje: crea renderer, escena y bucle; limpia todo al desmontar.
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "low-power" });
    } catch {
      return; // sin WebGL: el padre ya muestra el fallback estático
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIXEL_RATIO_MAX));
    renderer.domElement.setAttribute("aria-hidden", "true");
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
    camera.position.set(0, 0.25, 5.6);
    camera.lookAt(0, 0.05, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(2, 4, 3);
    scene.add(key);
    const rim = new THREE.PointLight(0x22d3ee, 2.2, 8);
    rim.position.set(-2.2, 1.2, 2.2);
    scene.add(rim);

    // Materiales (se actualizan en props, sin recrear geometría).
    const matBody = new THREE.MeshStandardMaterial({ color: "#00E5FF", metalness: 0.55, roughness: 0.35 });
    const matDark = new THREE.MeshStandardMaterial({ color: "#1E293B", metalness: 0.8, roughness: 0.4 });
    const matVisor = new THREE.MeshStandardMaterial({ color: "#0F172A", emissive: "#22D3EE", emissiveIntensity: 0.05 });
    const matCore = new THREE.MeshStandardMaterial({ color: "#0F172A", emissive: "#FFFFFF", emissiveIntensity: 0.05 });
    const matBat = new THREE.MeshStandardMaterial({ color: "#0F172A", emissive: "#34D399", emissiveIntensity: 0.05 });
    const matArm = new THREE.MeshStandardMaterial({ color: "#0F172A", emissive: "#FDE68A", emissiveIntensity: 0 });
    const matBase = new THREE.MeshStandardMaterial({ color: "#0F172A", emissive: "#22D3EE", emissiveIntensity: 0.05 });
    const matAccent = new THREE.MeshStandardMaterial({ color: "#00E5FF", emissive: "#00E5FF", emissiveIntensity: 0.6 });
    const matBlade = new THREE.MeshStandardMaterial({ color: "#CBD5E1", metalness: 1, roughness: 0.2 });
    const matPortal = new THREE.MeshBasicMaterial({ color: "#22D3EE", transparent: true, opacity: 0.0 });

    const robot = new THREE.Group();
    scene.add(robot);

    const add = (
      parent: THREE.Object3D,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos: [number, number, number],
      rot?: [number, number, number],
    ) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(pos[0], pos[1], pos[2]);
      if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
      parent.add(m);
      return m;
    };

    // Cuerpo
    add(robot, new THREE.CapsuleGeometry(0.36, 0.42, 8, 16), matBody, [0, 0.25, 0]);
    add(robot, new THREE.BoxGeometry(0.46, 0.3, 0.1), matDark, [0, 0.3, 0.3]);
    const core = add(robot, new THREE.SphereGeometry(0.1, 16, 12), matCore, [0, 0.3, 0.37]);
    add(robot, new THREE.BoxGeometry(0.5, 0.16, 0.3), matDark, [0, -0.12, 0]);
    add(robot, new THREE.CylinderGeometry(0.08, 0.1, 0.12, 12), matDark, [0, 0.7, 0]);
    const battery = add(robot, new THREE.BoxGeometry(0.34, 0.26, 0.12), matBat, [0, 0.25, -0.31]);

    // Cabeza y visor
    add(robot, new THREE.SphereGeometry(0.3, 24, 16), matBody, [0, 1.02, 0]);
    const visor = add(robot, new THREE.BoxGeometry(0.42, 0.13, 0.06), matVisor, [0, 1.04, 0.27]);

    // Brazos, hombros, manos y anillos de encaje
    const armRings: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      add(robot, new THREE.SphereGeometry(0.14, 16, 12), matBody, [side * 0.5, 0.6, 0]);
      add(robot, new THREE.CapsuleGeometry(0.09, 0.42, 6, 10), matBody, [side * 0.62, 0.2, 0], [0, 0, side * -0.15]);
      armRings.push(add(robot, new THREE.TorusGeometry(0.11, 0.02, 8, 24), matArm, [side * 0.66, -0.05, 0], [0, Math.PI / 2, 0]));
      add(robot, new THREE.SphereGeometry(0.1, 12, 10), matDark, [side * 0.68, -0.32, 0]);
      // Piernas y pies
      add(robot, new THREE.CapsuleGeometry(0.11, 0.5, 6, 10), matDark, [side * 0.2, -0.6, 0]);
      add(robot, new THREE.BoxGeometry(0.26, 0.1, 0.38), matDark, [side * 0.2, -1.0, 0.04]);
    }

    // Base y escenario
    const platform = add(robot, new THREE.CylinderGeometry(1.2, 1.3, 0.06, 48), matDark, [0, -1.1, 0]);
    const baseRing = add(robot, new THREE.TorusGeometry(1.2, 0.03, 8, 64), matBase, [0, -1.06, 0], [Math.PI / 2, 0, 0]);

    // Accesorios
    const halo = add(robot, new THREE.TorusGeometry(0.5, 0.025, 12, 64), matAccent, [0, 1.62, 0], [Math.PI / 2, 0, 0]);
    const drones = new THREE.Group();
    robot.add(drones);
    for (let i = 0; i < 2; i++) {
      add(drones, new THREE.OctahedronGeometry(0.09), matAccent, [0, 1.4, 0]);
    }
    const blades = new THREE.Group();
    robot.add(blades);
    for (const side of [-1, 1]) {
      add(blades, new THREE.BoxGeometry(0.55, 0.03, 0.08), matBlade, [side * 0.68, -0.32, 0.12]);
    }

    // Portal (paso 1): anillos que giran detrás del robot
    const portal = new THREE.Group();
    portal.position.set(0, 0.2, -1.4);
    scene.add(portal);
    const rings: THREE.Mesh[] = [];
    for (const r of [1.7, 2.0, 2.3]) {
      rings.push(add(portal, new THREE.TorusGeometry(r, 0.018, 8, 96), matPortal, [0, 0, 0]));
    }

    // Estado y render
    const ro = new ResizeObserver(() => resize());
    let raf = 0;
    let animando = propsRef.current.animar;

    function resize() {
      const w = host!.clientWidth || 1;
      const h = host!.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderNow();
    }

    function tick(t: number) {
      robot.rotation.y = Math.sin(t * 0.5) * 0.35;
      robot.position.y = Math.sin(t * 1.2) * 0.04;
      halo.rotation.z = t * 0.3;
      blades.children.forEach((b) => (b.rotation.z = t * 8));
      drones.children.forEach((d, i) => {
        const a = t * 0.9 + i * Math.PI;
        d.position.set(Math.cos(a) * 0.95, 1.35 + Math.sin(a * 2) * 0.08, Math.sin(a) * 0.95);
      });
      rings.forEach((r, i) => {
        r.rotation.x = t * (0.3 + i * 0.12);
        r.rotation.y = t * (0.2 - i * 0.07);
      });
    }

    function renderNow() {
      renderer.render(scene, camera);
    }

    function loop() {
      raf = 0;
      tick(performance.now() / 1000);
      renderNow();
      if (animando) raf = requestAnimationFrame(loop);
    }

    function start() {
      if (!raf) raf = requestAnimationFrame(loop);
    }

    function update(p: SceneProps) {
      matBody.color.set(p.color);
      matAccent.color.set(p.color);
      matAccent.emissive.set(p.color);
      rim.color.set(p.color);
      matVisor.emissiveIntensity = p.partes.visor ? 2.2 : 0.05;
      matCore.emissiveIntensity = p.partes.nucleo ? 3 : 0.05;
      matBat.emissiveIntensity = p.partes.bateria ? 2 : 0.05;
      matArm.emissiveIntensity = p.partes.brazos ? 2 : 0;
      matBase.emissiveIntensity = p.partes.base ? 1.6 : 0.05;
      platform.visible = true;
      baseRing.visible = true;
      battery.visible = true;
      visor.visible = true;
      core.visible = true;
      armRings.forEach((r) => (r.visible = true));
      halo.visible = p.accesorio === "halo";
      drones.visible = p.accesorio === "drones";
      blades.visible = p.accesorio === "cuchillas";
      portal.visible = p.portal;
      matPortal.opacity = p.portal ? 0.75 : 0;
      animando = p.animar;
      if (p.animar) start();
      else renderNow();
    }

    apiRef.current = { update };
    update(propsRef.current);
    ro.observe(host);
    resize();

    return () => {
      animando = false;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) obj.geometry.dispose();
      });
      [matBody, matDark, matVisor, matCore, matBat, matArm, matBase, matAccent, matBlade, matPortal].forEach((m) =>
        m.dispose(),
      );
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      apiRef.current = null;
    };
  }, []);

  // Cambios de props: sin recrear la escena.
  useEffect(() => {
    propsRef.current = props;
    apiRef.current?.update(props);
  }, [props]);

  return <div ref={hostRef} className="h-full w-full" aria-hidden="true" />;
}
