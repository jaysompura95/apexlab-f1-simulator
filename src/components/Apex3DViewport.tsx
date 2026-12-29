import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import {
  type CarPartId,
  type CarSetup,
  COMPOUND_META,
  type LapPrediction,
} from '../engine/f1Simulation';

export type ViewportMode = 'GARAGE' | 'CIRCUIT' | 'WIND_TUNNEL';

export interface LiveTelemetryFrame {
  speed: number;
  rpm: number;
  gear: number;
  throttle: number;
  brake: number;
  gForce: number;
  tireTemp: number;
  tireWear: number;
  fuelKg: number;
  lap: number;
  sector: number;
  lapTimeSec: number;
  lastLapSec: number | null;
}

interface Apex3DViewportProps {
  mode: ViewportMode;
  setup: CarSetup;
  prediction: LapPrediction;
  selectedPart: CarPartId;
  onSelectPart: (part: CarPartId) => void;
  windSpeed: number;
  onTelemetryTick: (frame: LiveTelemetryFrame) => void;
}

export const Apex3DViewport: React.FC<Apex3DViewportProps> = ({
  mode,
  setup,
  prediction,
  selectedPart,
  onSelectPart,
  windSpeed,
  onTelemetryTick,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [circuitPaused, setCircuitPaused] = useState(false);
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(1);
  const [circuitCam, setCircuitCam] = useState<'CHASE' | 'TV_POD' | 'HELI'>('CHASE');
  const [windView, setWindView] = useState<'STREAMLINES' | 'SMOKE'>('STREAMLINES');
  const [windCam, setWindCam] = useState<'3Q' | 'SIDE' | 'FRONT' | 'TOP'>('3Q');
  const restartFlagRef = useRef(false);

  const stateRef = useRef({
    mode,
    setup,
    prediction,
    selectedPart,
    windSpeed,
    circuitPaused,
    simSpeed,
    circuitCam,
    windView,
    windCam,
  });

  useEffect(() => {
    stateRef.current = {
      mode,
      setup,
      prediction,
      selectedPart,
      windSpeed,
      circuitPaused,
      simSpeed,
      circuitCam,
      windView,
      windCam,
    };
  }, [
    mode,
    setup,
    prediction,
    selectedPart,
    windSpeed,
    circuitPaused,
    simSpeed,
    circuitCam,
    windView,
    windCam,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 360;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#06080c');
    scene.fog = new THREE.FogExp2('#06080c', 0.025);

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 200);
    let camTheta = 0.7;
    let camPhi = 0.34;
    let camRadius = 7.2;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Lighting
    scene.add(new THREE.AmbientLight('#94a3b8', 0.95));
    const keyLight = new THREE.DirectionalLight('#ffffff', 2.2);
    keyLight.position.set(10, 16, 10);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight('#38bdf8', 1.2);
    rimLight.position.set(-10, 6, -10);
    scene.add(rimLight);

    // Garage / Wind Tunnel Grid
    const grid = new THREE.GridHelper(32, 48, '#1f2633', '#0d1118');
    scene.add(grid);

    // Fictional Closed-Loop Circuit Spline
    const trackPoints = [
      new THREE.Vector3(0, 0.02, 22),
      new THREE.Vector3(18, 0.02, 20),
      new THREE.Vector3(26, 0.02, 6),
      new THREE.Vector3(18, 0.02, -8),
      new THREE.Vector3(22, 0.02, -22),
      new THREE.Vector3(4, 0.02, -26),
      new THREE.Vector3(-16, 0.02, -18),
      new THREE.Vector3(-24, 0.02, 0),
      new THREE.Vector3(-14, 0.02, 16),
    ];
    const trackCurve = new THREE.CatmullRomCurve3(trackPoints, true);
    const trackGeo = new THREE.TubeGeometry(trackCurve, 140, 1.35, 4, true);
    trackGeo.scale(1, 0.04, 1);
    const trackMesh = new THREE.Mesh(
      trackGeo,
      new THREE.MeshStandardMaterial({ color: '#1a202c', roughness: 0.9 })
    );
    scene.add(trackMesh);

    const trackLineGeo = new THREE.BufferGeometry().setFromPoints(trackCurve.getPoints(160));
    const trackLine = new THREE.LineLoop(
      trackLineGeo,
      new THREE.LineBasicMaterial({ color: '#e10600', transparent: true, opacity: 0.7 })
    );
    trackLine.position.y = 0.08;
    scene.add(trackLine);

    // F1 Car Group
    const carGroup = new THREE.Group();
    scene.add(carGroup);

    const proceduralGroup = new THREE.Group();
    carGroup.add(proceduralGroup);

    // Load user-uploaded Formula_1_mesh.fbx (by Dil Afroze Ahmad)
    const fbxLoader = new FBXLoader();
    fbxLoader.load(
      `${import.meta.env.BASE_URL}models/Formula_1_mesh.fbx`,
      (fbx) => {
        const box = new THREE.Box3().setFromObject(fbx);
        const size = new THREE.Vector3();
        box.getSize(size);
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 4.6 / maxDim;
        fbx.scale.setScalar(scale);

        const scaledBox = new THREE.Box3().setFromObject(fbx);
        const center = new THREE.Vector3();
        scaledBox.getCenter(center);
        fbx.position.x -= center.x;
        fbx.position.z -= center.z;
        fbx.position.y -= scaledBox.min.y;

        fbx.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            const name = mesh.name.toLowerCase();
            if (name.includes('wing') && name.includes('front')) {
              mesh.material = carbonMat;
              tagPart(mesh, 'frontWing');
            } else if (name.includes('wing') && name.includes('rear')) {
              mesh.material = carbonMat;
              tagPart(mesh, 'rearWing');
            } else if (name.includes('tire') || name.includes('wheel')) {
              mesh.material = tireMat;
              tagPart(mesh, 'tires');
            } else if (name.includes('brake')) {
              mesh.material = rimMat;
              tagPart(mesh, 'brakes');
            } else if (name.includes('susp')) {
              mesh.material = carbonMat;
              tagPart(mesh, 'suspension');
            } else if (name.includes('floor')) {
              mesh.material = carbonMat;
              tagPart(mesh, 'floor');
            } else {
              mesh.material = bodyMat;
              tagPart(mesh, 'sidepods');
            }
          }
        });

        // Remove procedural fallback meshes so only the FBX car is visible
        carGroup.clear();
        carGroup.add(fbx);
      },
      undefined,
      () => {
        // Keep procedural car if FBX fails to load
        proceduralGroup.visible = true;
      }
    );

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: '#dc0000',
      metalness: 0.45,
      roughness: 0.2,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#111620',
      metalness: 0.35,
      roughness: 0.55,
    });
    const accentMat = new THREE.MeshPhysicalMaterial({
      color: '#f8fafc',
      metalness: 0.3,
      roughness: 0.2,
      clearcoat: 0.8,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: '#0b0f17',
      metalness: 0.08,
      roughness: 0.88,
    });
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      metalness: 0.85,
      roughness: 0.25,
    });

    const clickableMeshes: THREE.Object3D[] = [];
    const tagPart = (obj: THREE.Object3D, partId: CarPartId) => {
      obj.userData.partId = partId;
      clickableMeshes.push(obj);
    };

    // Sculpted Venturi Floor & Rear Diffuser
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.04, 4.35), carbonMat);
    floor.position.set(0, 0.11, -0.05);
    tagPart(floor, 'floor');
    carGroup.add(floor);

    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.55), carbonMat);
    diffuser.position.set(0, 0.16, -2.15);
    diffuser.rotation.x = -0.22;
    tagPart(diffuser, 'floor');
    carGroup.add(diffuser);

    // Sculpted Monocoque Tub (tapered cylinder)
    const tubGeo = new THREE.CylinderGeometry(0.28, 0.34, 2.2, 20);
    tubGeo.rotateX(Math.PI / 2);
    tubGeo.scale(1.05, 0.72, 1);
    const chassis = new THREE.Mesh(tubGeo, bodyMat);
    chassis.position.set(0, 0.34, 0.1);
    carGroup.add(chassis);

    // Tapered Nose Cone
    const noseGeo = new THREE.CylinderGeometry(0.08, 0.25, 1.55, 20);
    noseGeo.rotateX(Math.PI / 2);
    noseGeo.scale(1.15, 0.55, 1);
    const nose = new THREE.Mesh(noseGeo, bodyMat);
    nose.position.set(0, 0.24, 1.85);
    nose.rotation.x = 0.07;
    carGroup.add(nose);

    // Sculpted Sidepods with Undercut
    const sidepodGeo = new THREE.CylinderGeometry(0.16, 0.26, 1.75, 18);
    sidepodGeo.rotateX(Math.PI / 2);
    sidepodGeo.scale(1.2, 0.78, 1);
    const leftPod = new THREE.Mesh(sidepodGeo, bodyMat);
    leftPod.position.set(-0.46, 0.31, -0.25);
    leftPod.rotation.y = 0.06;
    tagPart(leftPod, 'sidepods');
    carGroup.add(leftPod);

    const rightPod = new THREE.Mesh(sidepodGeo, bodyMat);
    rightPod.position.set(0.46, 0.31, -0.25);
    rightPod.rotation.y = -0.06;
    tagPart(rightPod, 'sidepods');
    carGroup.add(rightPod);

    // Airbox, Engine Cover & Shark Fin
    const engineGeo = new THREE.CylinderGeometry(0.12, 0.28, 1.6, 18);
    engineGeo.rotateX(Math.PI / 2);
    engineGeo.scale(0.8, 1.05, 1);
    const engineCover = new THREE.Mesh(engineGeo, bodyMat);
    engineCover.position.set(0, 0.52, -0.95);
    carGroup.add(engineCover);

    const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 1.15), accentMat);
    sharkFin.position.set(0, 0.78, -1.1);
    carGroup.add(sharkFin);

    // Cockpit Halo & Driver Helmet
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.032, 10, 24, Math.PI), carbonMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.58, 0.32);
    carGroup.add(halo);

    const haloPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.24, 10), carbonMat);
    haloPillar.position.set(0, 0.5, 0.6);
    haloPillar.rotation.x = 0.45;
    carGroup.add(haloPillar);

    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 18), accentMat);
    helmet.position.set(0, 0.54, 0.12);
    carGroup.add(helmet);

    // Multi-Element Front Wing + Endplates
    const frontWingGroup = new THREE.Group();
    frontWingGroup.position.set(0, 0.15, 2.42);
    const fwMain = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.03, 0.34), carbonMat);
    const fwFlap1 = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.028, 0.16), bodyMat);
    fwFlap1.position.set(0, 0.035, -0.1);
    fwFlap1.rotation.x = -0.15;
    const fwFlap2 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.025, 0.12), accentMat);
    fwFlap2.position.set(0, 0.065, -0.18);
    fwFlap2.rotation.x = -0.25;
    const fwEndL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.24, 0.48), bodyMat);
    fwEndL.position.set(-0.99, 0.08, -0.04);
    const fwEndR = fwEndL.clone();
    fwEndR.position.set(0.99, 0.08, -0.04);
    [fwMain, fwFlap1, fwFlap2, fwEndL, fwEndR].forEach((m) => tagPart(m, 'frontWing'));
    frontWingGroup.add(fwMain, fwFlap1, fwFlap2, fwEndL, fwEndR);
    carGroup.add(frontWingGroup);

    // Multi-Element Rear Wing + Endplates + Beam Wing
    const rearWingGroup = new THREE.Group();
    rearWingGroup.position.set(0, 0.92, -2.08);
    const rwMain = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.035, 0.32), carbonMat);
    const rwDrs = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.03, 0.2), bodyMat);
    rwDrs.position.set(0, 0.08, -0.06);
    rwDrs.rotation.x = -0.22;
    const rwEndL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.52, 0.46), carbonMat);
    rwEndL.position.set(-0.58, -0.16, 0);
    const rwEndR = rwEndL.clone();
    rwEndR.position.set(0.58, -0.16, 0);
    [rwMain, rwDrs, rwEndL, rwEndR].forEach((m) => tagPart(m, 'rearWing'));
    rearWingGroup.add(rwMain, rwDrs, rwEndL, rwEndR);
    carGroup.add(rearWingGroup);

    // Double-Wishbone Suspension, Brake Discs & Realistic Wheels
    const wheels: THREE.Group[] = [];
    const sidewallMats: THREE.MeshBasicMaterial[] = [];
    const wheelPositions: [number, number, number, number][] = [
      [-0.86, 0.34, 1.55, 0.34],
      [0.86, 0.34, 1.55, 0.34],
      [-0.9, 0.36, -1.45, 0.36],
      [0.9, 0.36, -1.45, 0.36],
    ];

    wheelPositions.forEach(([wx, wy, wz, radius]) => {
      // Upper & Lower Wishbones
      const armTop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.025, 0.06), carbonMat);
      armTop.position.set(wx * 0.58, wy + 0.08, wz);
      const armBot = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.025, 0.06), carbonMat);
      armBot.position.set(wx * 0.58, wy - 0.07, wz);
      tagPart(armTop, 'suspension');
      tagPart(armBot, 'suspension');
      carGroup.add(armTop, armBot);

      // Glowing Carbon Brake Disc
      const brake = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.08, 20),
        new THREE.MeshStandardMaterial({ color: '#ea580c', emissive: '#9a3412', metalness: 0.7, roughness: 0.3 })
      );
      brake.rotation.z = Math.PI / 2;
      brake.position.set(wx * 0.85, wy, wz);
      tagPart(brake, 'brakes');
      carGroup.add(brake);

      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.36, 28), tireMat);
      tire.rotation.z = Math.PI / 2;
      tagPart(tire, 'tires');
      wg.add(tire);

      // Metallic Wheel Rim
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, 0.37, 20), rimMat);
      rim.rotation.z = Math.PI / 2;
      wg.add(rim);

      const ringMat = new THREE.MeshBasicMaterial({ color: COMPOUND_META[setup.startingCompound].color });
      sidewallMats.push(ringMat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.68, 0.022, 8, 28), ringMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = wx < 0 ? -0.185 : 0.185;
      wg.add(ring);

      carGroup.add(wg);
      wheels.push(wg);
    });

    // Wind Tunnel Streamlines & Particles
    const windGroup = new THREE.Group();
    scene.add(windGroup);

    const streamLines: THREE.Line[] = [];
    [-0.75, -0.4, 0, 0.4, 0.75].forEach((xOff, idx) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xOff, 0.25, 3.8),
        new THREE.Vector3(xOff, 0.22, 2.3),
        new THREE.Vector3(xOff * 0.85, idx === 2 ? 0.92 : 0.62, 0.2),
        new THREE.Vector3(xOff * 0.9, 0.98, -1.8),
        new THREE.Vector3(xOff * 1.05, 1.35, -3.8),
      ]);
      const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(48));
      const mat = new THREE.LineBasicMaterial({
        color: idx === 2 ? '#38bdf8' : '#00d2be',
        transparent: true,
        opacity: 0.6,
      });
      const line = new THREE.Line(geo, mat);
      windGroup.add(line);
      streamLines.push(line);
    });

    const particleCount = 280;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 3.2;
      pPositions[i * 3 + 1] = 0.12 + Math.random() * 1.35;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 9.0;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({ color: '#38bdf8', size: 0.06, transparent: true, opacity: 0.85 });
    const particles = new THREE.Points(pGeo, pMat);
    windGroup.add(particles);

    // Force Arrows (Downforce & Drag)
    const downforceArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(0, 2.1, 0),
      1.0,
      0x10b981,
      0.25,
      0.16
    );
    const dragArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, -1),
      new THREE.Vector3(0, 0.9, -2.3),
      1.0,
      0xef4444,
      0.25,
      0.16
    );
    windGroup.add(downforceArrow, dragArrow);

    // Raycaster for Garage part clicking
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDragging = false;
    let dragDist = 0;
    let prevX = 0;
    let prevY = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragDist = 0;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      dragDist += Math.abs(dx) + Math.abs(dy);
      prevX = e.clientX;
      prevY = e.clientY;
      camTheta -= dx * 0.008;
      camPhi = Math.max(0.08, Math.min(1.2, camPhi + dy * 0.006));
    };
    const onPointerUp = (e: PointerEvent) => {
      if (isDragging && dragDist < 6 && stateRef.current.mode === 'GARAGE') {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(clickableMeshes, false);
        if (hits.length > 0 && hits[0].object.userData.partId) {
          onSelectPart(hits[0].object.userData.partId as CarPartId);
        }
      }
      isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      if (stateRef.current.mode === 'CIRCUIT') return;
      e.preventDefault();
      camRadius = Math.max(4.0, Math.min(13.0, camRadius + e.deltaY * 0.005));
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Circuit simulation state (outside React state for 60fps)
    let circuitProgress = 0;
    let lap = 1;
    let lapTimeSec = 0;
    let lastLapSec: number | null = null;
    let fuelKg = 105;
    let tireWear = 100;
    let lastTelemetryEmit = 0;
    let prevTime = performance.now();
    let animId = 0;

    const animate = (now: number) => {
      animId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      const s = stateRef.current;

      // Update car wing angles & compound ring
      frontWingGroup.rotation.x = -(s.setup.frontWing / 45) * 0.35;
      rearWingGroup.rotation.x = -(s.setup.rearWing / 45) * 0.42;
      const compColor = COMPOUND_META[s.setup.startingCompound].color;
      sidewallMats.forEach((m) => m.color.set(compColor));

      trackMesh.visible = s.mode === 'CIRCUIT';
      trackLine.visible = s.mode === 'CIRCUIT';
      grid.visible = s.mode !== 'CIRCUIT';
      windGroup.visible = s.mode === 'WIND_TUNNEL';

      if (s.mode === 'GARAGE') {
        carGroup.position.set(0, 0, 0);
        carGroup.rotation.set(0, 0, 0);
        camera.position.x = camRadius * Math.sin(camTheta) * Math.cos(camPhi);
        camera.position.y = Math.max(0.7, camRadius * Math.sin(camPhi) + 0.5);
        camera.position.z = camRadius * Math.cos(camTheta) * Math.cos(camPhi);
        camera.lookAt(0, 0.45, 0);
      } else if (s.mode === 'WIND_TUNNEL') {
        carGroup.position.set(0, 0, 0);
        carGroup.rotation.set(0, 0, 0);

        if (s.windCam === 'SIDE') {
          camera.position.set(7.5, 1.3, 0);
        } else if (s.windCam === 'FRONT') {
          camera.position.set(0, 1.4, 7.2);
        } else if (s.windCam === 'TOP') {
          camera.position.set(0, 8.5, 0.1);
        } else {
          camera.position.x = camRadius * Math.sin(camTheta) * Math.cos(camPhi);
          camera.position.y = Math.max(0.7, camRadius * Math.sin(camPhi) + 0.5);
          camera.position.z = camRadius * Math.cos(camTheta) * Math.cos(camPhi);
        }
        camera.lookAt(0, 0.45, 0);

        // Force arrows scale with downforce & drag
        downforceArrow.setLength(0.6 + (s.prediction.downforceIndex / 100) * 1.1, 0.25, 0.15);
        dragArrow.setLength(0.6 + (s.prediction.dragIndex / 100) * 1.1, 0.25, 0.15);

        streamLines.forEach((line, idx) => {
          line.visible = s.windView === 'STREAMLINES';
          const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
          posAttr.setY(posAttr.count - 1, 1.05 + (s.setup.rearWing / 45) * 0.85 + (idx === 2 ? 0.15 : 0));
          posAttr.needsUpdate = true;
        });

        pMat.size = s.windView === 'SMOKE' ? 0.12 : 0.055;
        pMat.opacity = s.windView === 'SMOKE' ? 0.45 : 0.85;
        const flowSpeed = 0.07 + (s.windSpeed / 320) * 0.16;
        const posArr = pGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < particleCount; i++) {
          posArr[i * 3 + 2] -= flowSpeed;
          if (posArr[i * 3 + 2] < -4.5) {
            posArr[i * 3 + 2] = 4.5;
            posArr[i * 3] = (Math.random() - 0.5) * 3.2;
            posArr[i * 3 + 1] = 0.12 + Math.random() * 1.3;
          }
        }
        pGeo.attributes.position.needsUpdate = true;
      } else if (s.mode === 'CIRCUIT') {
        if (restartFlagRef.current) {
          circuitProgress = 0;
          lap = 1;
          lapTimeSec = 0;
          lastLapSec = null;
          fuelKg = 105;
          tireWear = 100;
          restartFlagRef.current = false;
        }

        const effectiveDt = s.circuitPaused ? 0 : dt * s.simSpeed;
        const pt = trackCurve.getPointAt(circuitProgress % 1);
        const tangent = trackCurve.getTangentAt(circuitProgress % 1).normalize();
        const nextTangent = trackCurve.getTangentAt((circuitProgress + 0.025) % 1).normalize();
        const curvature = tangent.angleTo(nextTangent); // higher = sharper corner

        const cornerFactor = Math.min(1, curvature * 6.5);
        const targetSpeed = s.prediction.topSpeedKmh * (1 - cornerFactor * 0.62);
        const throttle = cornerFactor > 0.35 ? 15 : 100;
        const brake = cornerFactor > 0.42 ? Math.min(100, Math.round(cornerFactor * 115)) : 0;
        const gear = Math.max(1, Math.min(8, Math.round((targetSpeed / 335) * 8)));
        const rpm = Math.round(6200 + ((targetSpeed % 42) / 42) * 5800);

        if (!s.circuitPaused) {
          const lapProgressPerSec = (targetSpeed / 300) * (1 / 18);
          circuitProgress += lapProgressPerSec * effectiveDt;
          lapTimeSec += effectiveDt;
          fuelKg = Math.max(2, fuelKg - 0.03 * effectiveDt);
          tireWear = Math.max(5, tireWear - COMPOUND_META[s.setup.startingCompound].degPerLap * 0.04 * effectiveDt);

          if (circuitProgress >= 1) {
            circuitProgress -= 1;
            lastLapSec = lapTimeSec;
            lapTimeSec = 0;
            lap += 1;
          }
        }

        carGroup.position.copy(pt);
        carGroup.lookAt(pt.clone().add(tangent));
        wheels.forEach((w) => {
          w.rotation.x += (targetSpeed / 300) * 0.25;
        });

        // Camera views
        if (s.circuitCam === 'HELI') {
          camera.position.set(0, 38, 24);
          camera.lookAt(0, 0, 0);
        } else if (s.circuitCam === 'TV_POD') {
          const camPos = pt.clone().add(new THREE.Vector3(0, 1.35, 0)).sub(tangent.clone().multiplyScalar(0.6));
          camera.position.copy(camPos);
          camera.lookAt(pt.clone().add(tangent.clone().multiplyScalar(8)));
        } else {
          const chasePos = pt.clone().add(new THREE.Vector3(0, 3.2, 0)).sub(tangent.clone().multiplyScalar(7.5));
          camera.position.lerp(chasePos, 0.15);
          camera.lookAt(pt.clone().add(tangent.clone().multiplyScalar(3)));
        }

        // Emit telemetry at ~10Hz
        if (now - lastTelemetryEmit > 100) {
          lastTelemetryEmit = now;
          onTelemetryTick({
            speed: targetSpeed,
            rpm,
            gear,
            throttle,
            brake,
            gForce: Number((s.prediction.corneringG * cornerFactor + 0.4).toFixed(2)),
            tireTemp: s.prediction.tireTempC,
            tireWear: Math.round(tireWear),
            fuelKg: Number(fuelKg.toFixed(1)),
            lap,
            sector: Math.min(3, Math.floor((circuitProgress % 1) * 3) + 1),
            lapTimeSec,
            lastLapSec,
          });
        }
      }

      renderer.render(scene, camera);
    };

    animId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animId);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, [onSelectPart, onTelemetryTick]);

  return (
    <div className="relative overflow-hidden border border-[#1f2633] bg-[#06080c]">
      {/* Top Viewport Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1f2633] bg-[#090c12] px-3 py-2 font-mono-tech text-[11px]">
        <span className="font-bold tracking-wider text-slate-200">
          {mode === 'GARAGE' && 'GARAGE // CLICK CAR PARTS TO INSPECT (3D MESH: DIL AFROZE AHMAD)'}
          {mode === 'CIRCUIT' && 'CIRCUIT // LIVE_LAP_SIMULATION'}
          {mode === 'WIND_TUNNEL' && 'WIND_TUNNEL // CFD_PARTICLES & FORCE_VECTORS'}
        </span>

        {mode === 'CIRCUIT' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(['CHASE', 'TV_POD', 'HELI'] as const).map((cam) => (
              <button
                key={cam}
                onClick={() => setCircuitCam(cam)}
                className={`border px-2 py-0.5 text-[10px] font-bold ${
                  circuitCam === cam
                    ? 'border-[#e10600] bg-[#e10600]/20 text-white'
                    : 'border-[#273042] bg-[#0d1118] text-slate-400'
                }`}
              >
                {cam}
              </button>
            ))}
            <button
              onClick={() => setCircuitPaused((p) => !p)}
              className="border border-[#273042] bg-[#0d1118] px-2 py-0.5 text-[10px] font-bold text-white"
            >
              {circuitPaused ? 'RESUME' : 'PAUSE'}
            </button>
            <button
              onClick={() => {
                restartFlagRef.current = true;
              }}
              className="border border-[#273042] bg-[#0d1118] px-2 py-0.5 text-[10px] font-bold text-slate-300"
            >
              RESTART
            </button>
            {([1, 2, 4] as const).map((spd) => (
              <button
                key={spd}
                onClick={() => setSimSpeed(spd)}
                className={`border px-1.5 py-0.5 text-[10px] font-bold ${
                  simSpeed === spd
                    ? 'border-[#00d2be] bg-[#00d2be]/20 text-[#00d2be]'
                    : 'border-[#273042] bg-[#0d1118] text-slate-400'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        )}

        {mode === 'WIND_TUNNEL' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {(['STREAMLINES', 'SMOKE'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setWindView(v)}
                className={`border px-2 py-0.5 text-[10px] font-bold ${
                  windView === v
                    ? 'border-[#00d2be] bg-[#00d2be]/20 text-[#00d2be]'
                    : 'border-[#273042] bg-[#0d1118] text-slate-400'
                }`}
              >
                {v}
              </button>
            ))}
            {(['3Q', 'SIDE', 'FRONT', 'TOP'] as const).map((cam) => (
              <button
                key={cam}
                onClick={() => setWindCam(cam)}
                className={`border px-2 py-0.5 text-[10px] font-bold ${
                  windCam === cam
                    ? 'border-[#e10600] bg-[#e10600]/20 text-white'
                    : 'border-[#273042] bg-[#0d1118] text-slate-400'
                }`}
              >
                {cam}
              </button>
            ))}
          </div>
        )}
      </div>

      <div ref={mountRef} className="h-[320px] w-full cursor-grab active:cursor-grabbing sm:h-[360px]" />
    </div>
  );
};
