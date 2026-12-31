"use client";

/**
 * Escena Three.js procedural y pastel del laboratorio. Solo capa visual.
 * Se carga con next/dynamic({ ssr: false }) desde el Paso 1, nunca en el Hero.
 * Cada paso del portal tiene su escena: chip, términos, mapa y medidor;
 * el resto del flujo usa el avatar evolutivo. Geometría procedural, sin GLB.
 */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { RobotSceneModel } from "@/lib/robot-appearance";
import { CHIP_MARCAS } from "@/lib/lab-scene";
import {
  coordenadasCiudad3D,
  ESEQUIBO_3D_ANILLO,
  ESEQUIBO_3D_HATCH,
  FRONTERA_RECLAMACION_3D,
  VENEZUELA_3D_ANILLOS,
} from "@/lib/venezuela-map";

const PIXEL_RATIO_MAX = 1.5;

type Props = {
  model: RobotSceneModel;
  onError?: () => void;
};

type SceneApi = { update: (model: RobotSceneModel) => void };

export default function RobotScene({ model, onError }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<SceneApi | null>(null);
  const modelRef = useRef(model);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: "low-power" });
    } catch {
      onErrorRef.current?.();
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, PIXEL_RATIO_MAX));
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.setAttribute("aria-hidden", "true");
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    camera.position.set(0, 0.18, 6.1);
    camera.lookAt(0, 0.05, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(2.4, 4.2, 4.2);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xdceaf7, 0.7);
    fill.position.set(-3, 1.4, 2.6);
    scene.add(fill);
    const rim = new THREE.PointLight(0x7fb0dc, 0.7, 9);
    rim.position.set(-2.6, 1.6, 2.4);
    scene.add(rim);

    const materials = new Set<THREE.Material>();
    const mat = <T extends THREE.Material>(value: T): T => {
      materials.add(value);
      return value;
    };

    const matBody = mat(new THREE.MeshStandardMaterial({ color: "#f4f9fd", metalness: 0.16, roughness: 0.62 }));
    const matDark = mat(new THREE.MeshStandardMaterial({ color: "#dce8f4", metalness: 0.2, roughness: 0.66 }));
    const matTrim = mat(new THREE.MeshStandardMaterial({ color: "#c2d4e6", metalness: 0.3, roughness: 0.5 }));
    const matVisor = mat(new THREE.MeshStandardMaterial({ color: "#e8f2fb", emissive: "#7fb0dc", emissiveIntensity: 0.18, metalness: 0.25, roughness: 0.32 }));
    const matCore = mat(new THREE.MeshStandardMaterial({ color: "#eaf4fb", emissive: "#7fb0dc", emissiveIntensity: 0.22, metalness: 0.15, roughness: 0.35 }));
    const matAccent = mat(new THREE.MeshStandardMaterial({ color: "#7fb0dc", emissive: "#7fb0dc", emissiveIntensity: 0.3, metalness: 0.2, roughness: 0.4 }));
    const matGold = mat(new THREE.MeshStandardMaterial({ color: "#f3d08a", emissive: "#e8b25f", emissiveIntensity: 0.22, metalness: 0.4, roughness: 0.4 }));
    const matBlade = mat(new THREE.MeshStandardMaterial({ color: "#dff2ea", emissive: "#63c2a1", emissiveIntensity: 0.2, metalness: 0.35, roughness: 0.35 }));
    const matHeat = mat(new THREE.MeshStandardMaterial({ color: "#f6d7bd", emissive: "#e8a05f", emissiveIntensity: 0.25, metalness: 0.2, roughness: 0.45 }));
    const matChip = mat(new THREE.MeshStandardMaterial({ color: "#7fb0dc", metalness: 0.35, roughness: 0.4 }));
    const matPaper = mat(new THREE.MeshStandardMaterial({ color: "#ffffff", metalness: 0.05, roughness: 0.85 }));
    const matInk = mat(new THREE.MeshStandardMaterial({ color: "#c9dae9", metalness: 0.05, roughness: 0.9 }));
    const matMap = mat(new THREE.MeshStandardMaterial({ color: "#edf4fc", metalness: 0.08, roughness: 0.78 }));
    const matMapEsq = mat(new THREE.MeshStandardMaterial({ color: "#f6faff", metalness: 0.06, roughness: 0.82 }));
    const matMapEdge = mat(new THREE.LineBasicMaterial({ color: "#6fa3d6" }));
    const matMapHatch = mat(new THREE.LineBasicMaterial({ color: "#6fa3d6", transparent: true, opacity: 0.55 }));
    const matMapDashed = mat(new THREE.LineDashedMaterial({ color: "#6fa3d6", dashSize: 0.045, gapSize: 0.03, transparent: true, opacity: 0.85 }));
    const matMapGrid = mat(new THREE.LineBasicMaterial({ color: "#dce8f4", transparent: true, opacity: 0.65 }));
    const matMapShadow = mat(new THREE.MeshBasicMaterial({ color: "#d7e5f3", transparent: true, opacity: 0.55 }));
    const matPin = mat(new THREE.MeshStandardMaterial({ color: "#3f74a8", emissive: "#7fb0dc", emissiveIntensity: 0.25, metalness: 0.2, roughness: 0.4 }));
    const matGlass = mat(new THREE.MeshStandardMaterial({ color: "#ffffff", transparent: true, opacity: 0.28, metalness: 0.1, roughness: 0.35 }));
    const matLiquid = mat(new THREE.MeshStandardMaterial({ color: "#8fcfb6", emissive: "#63c2a1", emissiveIntensity: 0.2, metalness: 0.1, roughness: 0.5 }));
    const matDial = mat(new THREE.MeshStandardMaterial({ color: "#ffffff", metalness: 0.05, roughness: 0.8 }));
    const matNeedle = mat(new THREE.MeshStandardMaterial({ color: "#3f74a8", metalness: 0.3, roughness: 0.4 }));
    const gateMats = Array.from({ length: 4 }, () =>
      mat(new THREE.MeshBasicMaterial({ color: "#b7d0e8", transparent: true, opacity: 0.35 })),
    );
    const batteryMats = Array.from({ length: 6 }, () =>
      mat(new THREE.MeshStandardMaterial({ color: "#dde8f3", emissive: "#a8d9c6", emissiveIntensity: 0.05 })),
    );
    const ringMats = Array.from({ length: 4 }, () =>
      mat(new THREE.MeshBasicMaterial({ color: "#c7d9ea", transparent: true, opacity: 0.3 })),
    );

    const add = (
      parent: THREE.Object3D,
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      position: [number, number, number],
      rotation?: [number, number, number],
    ) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(position[0], position[1], position[2]);
      if (rotation) mesh.rotation.set(rotation[0], rotation[1], rotation[2]);
      parent.add(mesh);
      return mesh;
    };

    // Puntos ambientales
    const starsGeo = new THREE.BufferGeometry();
    const stars = new Float32Array(80 * 3);
    for (let i = 0; i < 80; i++) {
      stars[i * 3] = Math.sin(i * 17.7) * 4.2;
      stars[i * 3 + 1] = Math.cos(i * 7.9) * 2.6;
      stars[i * 3 + 2] = -1.2 - (i % 7) * 0.35;
    }
    starsGeo.setAttribute("position", new THREE.BufferAttribute(stars, 3));
    scene.add(
      new THREE.Points(
        starsGeo,
        mat(new THREE.PointsMaterial({ color: "#b7d0e8", size: 0.03, transparent: true, opacity: 0.55 })),
      ),
    );

    const robot = new THREE.Group();
    robot.position.y = -0.14;
    scene.add(robot);

    /* ------------------------------- Avatar ------------------------------- */
    add(robot, new THREE.CylinderGeometry(1.22, 1.32, 0.09, 36), matDark, [0, -1.23, 0]);
    const baseRing = add(robot, new THREE.TorusGeometry(1.18, 0.024, 8, 48), matAccent, [0, -1.17, 0], [Math.PI / 2, 0, 0]);
    const sealGroup = new THREE.Group();
    robot.add(sealGroup);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      add(sealGroup, new THREE.OctahedronGeometry(0.055), matBlade, [Math.cos(a) * 1.15, -1.12, Math.sin(a) * 1.15]);
    }

    for (const side of [-1, 1]) {
      const x = side * 0.24;
      add(robot, new THREE.CapsuleGeometry(0.1, 0.36, 5, 10), matDark, [x, -0.64, 0]);
      add(robot, new THREE.SphereGeometry(0.095, 12, 8), matBody, [x, -0.42, 0.05]);
      add(robot, new THREE.BoxGeometry(0.26, 0.1, 0.39), matDark, [x, -1.04, 0.06]);
    }

    add(robot, new THREE.CapsuleGeometry(0.4, 0.42, 8, 16), matBody, [0, 0.18, 0]);
    add(robot, new THREE.BoxGeometry(0.64, 0.48, 0.17), matDark, [0, 0.22, 0.33]);
    add(robot, new THREE.TorusGeometry(0.23, 0.02, 8, 6), matAccent, [0, 0.31, 0.43]);
    const reactor = add(robot, new THREE.CircleGeometry(0.2, 6), matCore, [0, 0.31, 0.44]);

    const gatePips: THREE.Mesh[] = [];
    for (let i = 0; i < 4; i++) {
      gatePips.push(add(robot, new THREE.SphereGeometry(0.028, 10, 8), gateMats[i], [(i - 1.5) * 0.14, 0.54, 0.42]));
    }

    const batteryCells: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      batteryCells.push(add(robot, new THREE.BoxGeometry(0.068, 0.1, 0.05), batteryMats[i], [(i - 2.5) * 0.095, 0.02, 0.42]));
    }

    add(robot, new THREE.CylinderGeometry(0.08, 0.1, 0.12, 12), matTrim, [0, 0.72, 0]);
    add(robot, new THREE.SphereGeometry(0.34, 20, 14), matBody, [0, 1.07, 0]);
    add(robot, new THREE.BoxGeometry(0.52, 0.17, 0.13), matVisor, [0, 1.09, 0.27]);
    add(robot, new THREE.SphereGeometry(0.035, 10, 8), matAccent, [-0.12, 1.09, 0.35]);
    const opticR = add(robot, new THREE.SphereGeometry(0.035, 10, 8), matAccent, [0.12, 1.09, 0.35]);

    const crownIphone = new THREE.Group();
    const crownSamsung = new THREE.Group();
    const crownPixel = new THREE.Group();
    robot.add(crownIphone, crownSamsung, crownPixel);
    add(crownIphone, new THREE.TorusGeometry(0.25, 0.018, 8, 22, Math.PI), matAccent, [0, 1.22, 0.08]);
    // Samsung: lente liso en la frente (sin cuernos).
    add(crownSamsung, new THREE.TorusGeometry(0.07, 0.018, 8, 18), matAccent, [0, 1.22, 0.31]);
    add(crownPixel, new THREE.BoxGeometry(0.45, 0.1, 0.18), matDark, [0, 1.38, 0.12]);
    for (const side of [-1, 0, 1]) {
      add(crownPixel, new THREE.SphereGeometry(0.028, 8, 8), matAccent, [side * 0.13, 1.38, 0.22]);
    }

    const headmountGear = new THREE.Group();
    robot.add(headmountGear);
    add(headmountGear, new THREE.TorusGeometry(0.41, 0.032, 10, 28, Math.PI), matGold, [0, 1.09, 0.03]);
    for (const side of [-1, 1]) {
      add(headmountGear, new THREE.BoxGeometry(0.11, 0.24, 0.24), matDark, [side * 0.39, 1.1, 0.08]);
      add(headmountGear, new THREE.BoxGeometry(0.03, 0.14, 0.14), matAccent, [side * 0.45, 1.1, 0.14]);
    }
    const legendaryCrest = add(headmountGear, new THREE.OctahedronGeometry(0.085), matGold, [0, 1.55, 0.06]);

    for (const side of [-1, 1]) {
      add(robot, new THREE.SphereGeometry(0.14, 12, 10), matBody, [side * 0.52, 0.52, 0]);
      add(robot, new THREE.CapsuleGeometry(0.09, 0.4, 6, 10), matDark, [side * 0.64, 0.14, 0], [0, 0, side * -0.14]);
      add(robot, new THREE.SphereGeometry(0.1, 10, 8), matTrim, [side * 0.7, -0.19, 0]);
    }

    const cookingTool = new THREE.Group();
    robot.add(cookingTool);
    add(cookingTool, new THREE.TorusGeometry(0.11, 0.02, 8, 18), matHeat, [0.7, -0.22, 0.15], [Math.PI / 2, 0, 0]);

    const teamPods = new THREE.Group();
    robot.add(teamPods);
    for (const side of [-1, 1]) {
      add(teamPods, new THREE.OctahedronGeometry(0.12), matGold, [side * 0.82, 0.74, -0.1]);
      add(teamPods, new THREE.TorusGeometry(0.16, 0.015, 8, 20), matAccent, [side * 0.82, 0.74, -0.1]);
    }

    /* ---------- Accesorios por actividad, Bóveda y sello de experiencia ---------- */
    const actStriker = new THREE.Group();
    robot.add(actStriker);
    add(actStriker, new THREE.BoxGeometry(0.22, 0.18, 0.16), matBlade, [0.8, -0.24, 0.2]);
    add(actStriker, new THREE.BoxGeometry(0.03, 0.18, 0.165), matAccent, [0.8, -0.24, 0.2]);

    const actVanguardia = new THREE.Group();
    robot.add(actVanguardia);
    add(actVanguardia, new THREE.CylinderGeometry(0.075, 0.068, 0.14, 16), matHeat, [-0.8, -0.22, 0.2]);
    add(actVanguardia, new THREE.TorusGeometry(0.04, 0.012, 8, 14), matHeat, [-0.72, -0.22, 0.2]);

    const actOverclock = new THREE.Group();
    robot.add(actOverclock);
    add(actOverclock, new THREE.TorusGeometry(0.1, 0.03, 8, 6), matGold, [-0.8, -0.22, 0.2]);
    add(actOverclock, new THREE.SphereGeometry(0.03, 8, 6), matGold, [-0.8, -0.22, 0.24]);

    // Flujo comercial (oficios): casco de obra liso.
    const actPremium = new THREE.Group();
    robot.add(actPremium);
    add(actPremium, new THREE.SphereGeometry(0.37, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), matGold, [0, 1.1, 0]);
    add(actPremium, new THREE.TorusGeometry(0.4, 0.03, 8, 28), matGold, [0, 1.1, 0], [Math.PI / 2, 0, 0]);

    // Sello de experiencia validada (hombro derecho).
    const experienciaSello = new THREE.Group();
    robot.add(experienciaSello);
    add(experienciaSello, new THREE.SphereGeometry(0.075, 12, 10), matBlade, [0.84, 0.82, 0.12]);
    add(experienciaSello, new THREE.TorusGeometry(0.075, 0.012, 8, 20), matAccent, [0.84, 0.82, 0.12]);

    // Bóveda activa: aro dorado alrededor del robot.
    const bovedaRing = new THREE.Group();
    scene.add(bovedaRing);
    bovedaRing.position.y = -0.14;
    add(bovedaRing, new THREE.TorusGeometry(1.95, 0.025, 8, 80), matGold, [0, 0, 0]);

    const halo = new THREE.Group();
    robot.add(halo);
    add(halo, new THREE.TorusGeometry(0.56, 0.025, 10, 48), matAccent, [0, 1.62, 0], [Math.PI / 2, 0, 0]);

    const drones = new THREE.Group();
    robot.add(drones);
    for (let i = 0; i < 2; i++) {
      const d = new THREE.Group();
      add(d, new THREE.OctahedronGeometry(0.1), matGold, [0, 0, 0]);
      add(d, new THREE.TorusGeometry(0.15, 0.014, 8, 18), matAccent, [0, 0, 0], [Math.PI / 2, 0, 0]);
      drones.add(d);
    }

    const blades = new THREE.Group();
    robot.add(blades);
    for (const side of [-1, 1]) {
      add(blades, new THREE.BoxGeometry(0.48, 0.025, 0.075), matBlade, [side * 0.92, -0.28, 0.16]);
      add(blades, new THREE.BoxGeometry(0.34, 0.02, 0.06), matBlade, [side * 0.86, -0.44, 0.12], [0, 0, 0.22]);
    }

    const portal = new THREE.Group();
    portal.position.set(0, 0.15, -1.45);
    scene.add(portal);
    const portalRings: THREE.Mesh[] = [];
    [1.42, 1.68, 1.94, 2.2].forEach((radius, i) => {
      portalRings.push(add(portal, new THREE.TorusGeometry(radius, 0.018, 8, 64), ringMats[i], [0, 0, -i * 0.06]));
    });

    /* --------------------------- Escena 1 · chip --------------------------- */
    const chipGroup = new THREE.Group();
    robot.add(chipGroup);
    const chipBody = add(chipGroup, new THREE.BoxGeometry(0.36, 0.17, 0.1), matChip, [0, 0, 0]);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const pin = add(chipGroup, new THREE.BoxGeometry(0.05, 0.022, 0.05), matTrim, [side * 0.2, -0.05 + i * 0.05, 0]);
        pin.visible = true;
      }
    }
    const chipPort = new THREE.Group();
    robot.add(chipPort);
    add(chipPort, new THREE.BoxGeometry(0.46, 0.12, 0.08), matTrim, [0, 0.31, 0.49]);
    add(chipPort, new THREE.BoxGeometry(0.36, 0.06, 0.04), matDark, [0, 0.31, 0.53]);
    const chipHover = new THREE.Vector3(-1.15, 0.62, 0.95);
    const chipInserted = new THREE.Vector3(0, 0.31, 0.58);

    /* ------------------------- Escena 2 · términos ------------------------- */
    const docGroup = new THREE.Group();
    robot.add(docGroup);
    docGroup.position.set(0, 0.52, 0.95);
    docGroup.rotation.set(-0.22, 0.1, 0);
    add(docGroup, new THREE.PlaneGeometry(1.5, 1.9), matPaper, [0, 0, 0]);
    const docLines: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      docLines.push(add(docGroup, new THREE.BoxGeometry(1.14 - (i % 3) * 0.22, 0.05, 0.012), matInk, [-0.14 + ((i % 3) * 0.22) / 2, 0.66 - i * 0.19, 0.02]));
    }
    const docSeal = add(docGroup, new THREE.TorusGeometry(0.15, 0.028, 10, 26), matAccent, [0.44, -0.72, 0.03]);

    /* --------------------------- Escena 3 · mapa --------------------------- */
    const mapGroup = new THREE.Group();
    scene.add(mapGroup);
    mapGroup.position.set(0, 0.02, 0.65);

    // Cuadrícula sutil en el plano trasero del mapa
    const gridPts: THREE.Vector3[] = [];
    for (let x = -1.6; x <= 1.61; x += 0.4) {
      gridPts.push(new THREE.Vector3(x, -1.05, -0.06), new THREE.Vector3(x, 1.15, -0.06));
    }
    for (let y = -1.0; y <= 1.1; y += 0.35) {
      gridPts.push(new THREE.Vector3(-1.65, y, -0.06), new THREE.Vector3(1.65, y, -0.06));
    }
    const gridGeo = new THREE.BufferGeometry().setFromPoints(gridPts);
    mapGroup.add(new THREE.LineSegments(gridGeo, matMapGrid));

    // Sombra inferior sutil
    const mapShadow = add(mapGroup, new THREE.CircleGeometry(1.25, 36), matMapShadow, [0, -1.08, -0.08], [-Math.PI / 2, 0, 0]);
    mapShadow.scale.set(1.18, 0.28, 1);

    // Geometría real de Guayana Esequiba (Zona en Reclamación) con rayado oblicuo 45°
    const esqShape = new THREE.Shape();
    ESEQUIBO_3D_ANILLO.forEach(([px, py], i) => {
      if (i === 0) esqShape.moveTo(px, py);
      else esqShape.lineTo(px, py);
    });
    esqShape.closePath();
    const esqGeo = new THREE.ExtrudeGeometry(esqShape, {
      depth: 0.068,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    const esqMesh = add(mapGroup, esqGeo, matMapEsq, [0, 0, 0]);
    const esqPts = ESEQUIBO_3D_ANILLO.map(([px, py]) => new THREE.Vector3(px, py, 0.084));
    esqPts.push(new THREE.Vector3(ESEQUIBO_3D_ANILLO[0][0], ESEQUIBO_3D_ANILLO[0][1], 0.084));
    mapGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(esqPts), matMapEdge));

    const hatchVerts: THREE.Vector3[] = [];
    for (const [a, b] of ESEQUIBO_3D_HATCH) {
      hatchVerts.push(new THREE.Vector3(a[0], a[1], 0.086), new THREE.Vector3(b[0], b[1], 0.086));
    }
    mapGroup.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(hatchVerts), matMapHatch));

    // Geometría real de Venezuela (continente + Margarita) proyectada en un solo FeatureCollection
    const mapMeshes: THREE.Mesh[] = [esqMesh];
    for (const anillo of VENEZUELA_3D_ANILLOS) {
      const shape = new THREE.Shape();
      anillo.forEach(([px, py], i) => {
        if (i === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      });
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.075,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 2,
      });
      mapMeshes.push(add(mapGroup, geo, matMap, [0, 0, 0]));
      const linePts = anillo.map(([px, py]) => new THREE.Vector3(px, py, 0.092));
      linePts.push(new THREE.Vector3(anillo[0][0], anillo[0][1], 0.092));
      mapGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(linePts), matMapEdge));
    }

    // Frontera interna de reclamación ligeramente punteada en 3D
    const fronteraPts = FRONTERA_RECLAMACION_3D.map(([px, py]) => new THREE.Vector3(px, py, 0.096));
    const fronteraLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(fronteraPts), matMapDashed);
    fronteraLine.computeLineDistances();
    mapGroup.add(fronteraLine);

    const pinGroup = new THREE.Group();
    mapGroup.add(pinGroup);
    add(pinGroup, new THREE.CircleGeometry(0.036, 16), matPin, [0, 0, 0.01]);
    add(pinGroup, new THREE.ConeGeometry(0.055, 0.15, 14), matPin, [0, 0.08, 0.07], [Math.PI, 0, 0]);
    add(pinGroup, new THREE.SphereGeometry(0.068, 16, 12), matPin, [0, 0.18, 0.07]);
    const pinRing = add(pinGroup, new THREE.TorusGeometry(0.125, 0.013, 8, 28), matAccent, [0, 0, 0.01]);
    const pinTarget = new THREE.Vector3(0, 0.1, 0.11);
    const mapRing = add(mapGroup, new THREE.TorusGeometry(1.52, 0.01, 8, 64), matAccent, [0, 0.05, -0.04]);

    /* ------------------------- Escena 4 · medidor -------------------------- */
    const gaugeGroup = new THREE.Group();
    scene.add(gaugeGroup);
    gaugeGroup.position.set(0, -0.1, 0.7);
    const tankH = 1.9;
    add(gaugeGroup, new THREE.CylinderGeometry(0.44, 0.44, tankH, 30, 1, true), matGlass, [0, -0.35, 0]);
    add(gaugeGroup, new THREE.CylinderGeometry(0.45, 0.45, 0.06, 30), matDark, [0, -1.32, 0]);
    add(gaugeGroup, new THREE.CylinderGeometry(0.45, 0.45, 0.06, 30), matTrim, [0, 0.62, 0]);
    const liquidGeo = new THREE.CylinderGeometry(0.4, 0.4, 1, 24);
    liquidGeo.translate(0, 0.5, 0);
    const liquid = add(gaugeGroup, liquidGeo, matLiquid, [0, -1.3, 0]);
    // Dial superior
    add(gaugeGroup, new THREE.CircleGeometry(0.52, 32), matDial, [0, 1.28, 0]);
    const dialRing = add(gaugeGroup, new THREE.TorusGeometry(0.52, 0.02, 8, 40), matTrim, [0, 1.28, 0.01]);
    const needle = add(gaugeGroup, new THREE.BoxGeometry(0.035, 0.42, 0.02), matNeedle, [0, 1.28, 0.03]);
    needle.geometry.translate(0, 0.19, 0);
    for (let i = 0; i < 9; i++) {
      const ang = -Math.PI * 0.75 + (i * Math.PI * 1.5) / 8;
      add(gaugeGroup, new THREE.BoxGeometry(0.03, 0.09, 0.012), matTrim, [Math.sin(ang) * 0.42, 1.28 + Math.cos(ang) * 0.42, 0.025], [0, 0, -ang]);
    }
    add(gaugeGroup, new THREE.SphereGeometry(0.05, 12, 10), matNeedle, [0, 1.28, 0.06]);

    const ro = new ResizeObserver(resize);
    let raf = 0;
    let animando = modelRef.current.animar;
    let tipo: RobotSceneModel["escena"] = modelRef.current.escena;
    let chipDentro = false;
    let nivel = 1;

    function resize() {
      if (!host) return;
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderNow();
    }

    function renderNow() {
      renderer.render(scene, camera);
    }

    function tick(timeMs: number) {
      const t = timeMs / 1000;

      if (tipo === "robot" || tipo === "chip" || tipo === "terminos") {
        const amplitud = tipo === "robot" ? 0.24 : 0.06;
        robot.rotation.y = Math.sin(t * (tipo === "robot" ? 0.55 : 0.4)) * amplitud;
        robot.position.y = -0.14 + Math.sin(t * 1.25) * 0.04;
      }
      halo.rotation.z = Math.sin(t * 0.4) * 0.2;
      drones.children.forEach((d, i) => {
        const a = t * 0.95 + i * Math.PI;
        d.position.set(Math.cos(a) * 0.96, 1.28 + Math.sin(a * 2) * 0.1, Math.sin(a) * 0.72);
      });
      portalRings.forEach((ring, i) => {
        ring.rotation.x = Math.sin(t * 0.35 + i) * 0.18;
        ring.rotation.y = t * (i % 2 === 0 ? 0.22 : -0.2);
      });
      baseRing.rotation.z = t * 0.18;

      if (tipo === "chip") {
        if (chipDentro) {
          chipGroup.position.lerp(chipInserted, 0.1);
          chipGroup.rotation.z += (0 - chipGroup.rotation.z) * 0.12;
        } else {
          chipGroup.position.set(
            chipHover.x + Math.sin(t * 0.9) * 0.06,
            chipHover.y + Math.sin(t * 1.6) * 0.05,
            chipHover.z,
          );
          chipGroup.rotation.z = Math.sin(t * 0.8) * 0.25;
        }
      }

      if (tipo === "mapa") {
        mapGroup.rotation.y = Math.sin(t * 0.35) * 0.12;
        mapGroup.rotation.x = -0.22 + Math.sin(t * 0.4) * 0.02;
        mapRing.rotation.z = t * 0.2;
        pinGroup.position.x += (pinTarget.x - pinGroup.position.x) * 0.14;
        pinGroup.position.y += (pinTarget.y + Math.sin(t * 1.8) * 0.025 - pinGroup.position.y) * 0.14;
        pinGroup.position.z = pinTarget.z;
        pinRing.rotation.z = t * 0.6;
      }

      if (tipo === "medidor") {
        gaugeGroup.rotation.y = Math.sin(t * 0.3) * 0.14;
        gaugeGroup.position.y = -0.1 + Math.sin(t * 1.1) * 0.02;
        dialRing.rotation.z = t * 0.2;
      }

      if (tipo === "terminos") {
        docGroup.position.y = 0.52 + Math.sin(t * 1.1) * 0.03;
      }
    }

    function loop() {
      raf = 0;
      tick(performance.now());
      renderNow();
      if (animando) raf = requestAnimationFrame(loop);
    }

    function start() {
      if (!raf && animando) raf = requestAnimationFrame(loop);
    }

    function update(next: RobotSceneModel) {
      const a = next.avatar;
      tipo = next.escena;
      const hasCamino = a.camino !== null;
      const activeColor = a.gateFallido ? "#e9a6b6" : next.color;

      matAccent.color.set(activeColor);
      matAccent.emissive.set(activeColor);
      matCore.emissive.set(activeColor);
      matVisor.emissive.set(activeColor);
      rim.color.set(activeColor);
      matBody.color.set(hasCamino ? "#fbfdff" : "#f4f9fd");

      const esAvatar = tipo === "robot" || tipo === "chip" || tipo === "terminos";
      robot.visible = esAvatar;
      chipGroup.visible = tipo === "chip";
      chipPort.visible = tipo === "chip";
      docGroup.visible = tipo === "terminos";
      mapGroup.visible = tipo === "mapa";
      gaugeGroup.visible = tipo === "medidor";
      starFieldVisible(tipo);

      // Avatar
      const encendido = a.anillosGate > 0 || hasCamino || a.rangoHoras !== null;
      reactor.scale.setScalar(a.rangoHoras === "101mas" ? 1.25 : a.rangoHoras === "51a100" ? 1.12 : 1);
      matVisor.emissiveIntensity = hasCamino ? 0.5 : encendido ? 0.32 : 0.1;
      matCore.emissiveIntensity = hasCamino ? 0.6 : a.rangoHoras === "101mas" ? 0.5 : encendido ? 0.34 : 0.12;
      opticR.visible = a.experienciaPrevia === true || hasCamino;
      opticR.position.x = a.experienciaPrevia === true ? 0.12 : 0.08;

      gateMats.forEach((m, i) => {
        const on = a.anillosGate > i;
        m.color.set(a.gateFallido ? "#e9a6b6" : on ? activeColor : "#dce8f4");
        m.opacity = on ? 0.95 : 0.45;
      });
      gatePips.forEach((p) => (p.visible = tipo === "robot"));

      const celdasActivas = [
        a.rangoHoras !== null,
        a.cuentas !== null,
        a.headmount !== null,
        a.cocinar !== null,
        a.experienciaPrevia !== null,
        a.prioridad !== null || hasCamino,
      ].filter(Boolean).length;
      batteryMats.forEach((m, i) => {
        m.color.set(i < celdasActivas ? "#a8d9c6" : "#dde8f3");
        m.emissiveIntensity = i < celdasActivas ? 0.35 : 0.04;
      });
      batteryCells.forEach((c) => (c.visible = tipo === "robot"));

      crownIphone.visible = a.dispositivo === "iphone" && (tipo === "robot" || tipo === "chip" || tipo === "terminos");
      crownSamsung.visible = a.dispositivo === "samsung" && (tipo === "robot" || tipo === "chip" || tipo === "terminos");
      crownPixel.visible = a.dispositivo === "pixel" && (tipo === "robot" || tipo === "chip" || tipo === "terminos");

      const carry = a.headmount !== null || a.headmountValidado || a.contratoFirmado;
      headmountGear.visible = carry && tipo === "robot";
      const esLegendario = a.headmount === "compra" || a.headmountValidado;
      matGold.color.set(esLegendario ? "#f3d08a" : a.headmount === "comodato" ? "#e3c08a" : "#d7e5f2");
      matGold.emissive.set(esLegendario ? "#e8b25f" : "#dceaf7");
      legendaryCrest.visible = esLegendario && tipo === "robot";

      cookingTool.visible = a.cocinar === true && tipo === "robot";
      teamPods.visible = (a.cuentas === "2-3" || a.camino === "OVERCLOCK") && tipo === "robot";
      halo.visible = next.accesorio === "halo" && tipo === "robot";
      drones.visible = (next.accesorio === "drones" || a.cuentas === "2-3") && tipo === "robot";
      blades.visible = next.accesorio === "cuchillas" && tipo === "robot";
      sealGroup.visible = a.selloActivacion && tipo === "robot";
      matBlade.emissiveIntensity = a.selloActivacion || next.accesorio === "cuchillas" ? 0.3 : 0.08;

      portal.visible = tipo === "robot" && (a.anillosGate > 0 || a.portalActivo);
      portalRings.forEach((ring, i) => {
        ring.visible = a.anillosGate > i || hasCamino;
        ringMats[i].color.set(a.gateFallido ? "#e9a6b6" : hasCamino ? next.color : "#b7d0e8");
        ringMats[i].opacity = a.gateFallido ? 0.25 : a.anillosGate > i ? 0.4 + i * 0.08 : 0.12;
      });

      // Escena chip
      if (tipo === "chip") {
        chipDentro = a.chipValidado && a.dispositivo !== null;
        const colorChip = a.dispositivo ? CHIP_MARCAS[a.dispositivo].color : "#c7d9ea";
        matChip.color.set(colorChip);
        matChip.emissive = matAccent.emissive;
        matChip.emissiveIntensity = chipDentro ? 0.45 : 0.08;
        if (!chipDentro) chipGroup.position.copy(chipHover);
        chipGroup.scale.setScalar(a.dispositivo ? 1 : 0.82);
        matChip.opacity = 1;
      }

      // Escena términos
      if (tipo === "terminos") {
        const aceptado = a.terminosAceptados === true;
        const rechazado = a.terminosAceptados === false;
        matInk.color.set(aceptado ? "#a9c6e0" : rechazado ? "#e2b8c2" : "#c9dae9");
        matPaper.color.set(rechazado ? "#fdeef1" : "#ffffff");
        matAccent.emissiveIntensity = aceptado ? 0.55 : 0.2;
        docSeal.visible = true;
        docSeal.rotation.z = 0;
      }

      // Escena mapa
      if (tipo === "mapa") {
        mapMeshes.forEach((m) => (m.visible = true));
        pinGroup.visible = a.ciudadElegida;
        const coord = coordenadasCiudad3D(a.ciudadNombre);
        pinTarget.set(coord.x, coord.y, 0.11);
        if (!next.animar) {
          pinGroup.position.copy(pinTarget);
        }
        matPin.color.set(a.gateFallido ? "#c98d9e" : "#3f74a8");
        matMap.color.set(a.gateFallido ? "#f7e6ea" : "#edf4fc");
        matMapEsq.color.set(a.gateFallido ? "#fbf1f4" : "#f6faff");
        matMapEdge.color.set(a.gateFallido ? "#c98d9e" : "#6fa3d6");
        matMapHatch.color.set(a.gateFallido ? "#c98d9e" : "#6fa3d6");
        matMapDashed.color.set(a.gateFallido ? "#c98d9e" : "#6fa3d6");
      }

      // Escena medidor
      if (tipo === "medidor") {
        nivel = Math.max(0.02, Math.min(1, next.nivelConexion));
        liquid.scale.y = nivel * 1.9;
        liquid.visible = true;
        matLiquid.color.set(nivel >= 0.8 ? "#8fcfb6" : nivel >= 0.4 ? "#efce93" : "#e9a6b6");
        needle.rotation.z = -Math.PI * 0.75 + nivel * Math.PI * 1.5;
      }

      // Accesorios por actividad, Bóveda y sello de experiencia
      actStriker.visible = a.actividad === "diligencias" && tipo === "robot";
      actVanguardia.visible = a.actividad === "hogar" && tipo === "robot";
      actOverclock.visible = a.actividad === "mantenimiento" && tipo === "robot";
      actPremium.visible = a.comercial && tipo === "robot";
      experienciaSello.visible = a.experienciaValidada && tipo === "robot";
      bovedaRing.visible = a.bovedaActiva && tipo === "robot";
      if (a.comercial) ringMats.forEach((m) => m.color.set("#e8b25f"));

      animando = next.animar;
      if (animando) start();
      else {
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        tick(performance.now());
        renderNow();
      }
    }

    const starFieldObj = scene.children.find((c) => c instanceof THREE.Points) as THREE.Points | undefined;
    function starFieldVisible(kind: RobotSceneModel["escena"]) {
      if (starFieldObj) starFieldObj.visible = kind === "robot" || kind === "chip" || kind === "terminos";
    }

    apiRef.current = { update };
    update(modelRef.current);
    ro.observe(host);
    resize();
    if (animando) start();

    return () => {
      animando = false;
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line) {
          obj.geometry.dispose();
        }
      });
      materials.forEach((material) => material.dispose());
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      apiRef.current = null;
    };
  }, []);

  useEffect(() => {
    modelRef.current = model;
    apiRef.current?.update(model);
  }, [model]);

  return <div ref={hostRef} className="h-full w-full" aria-hidden="true" />;
}
