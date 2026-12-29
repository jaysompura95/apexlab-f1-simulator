import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RotateCw, Wind } from 'lucide-react';
import { COMPOUND_META, type TireCompound } from '../engine/f1Simulation';

interface F1Aero3DProps {
  frontWing: number;
  rearWing: number;
  rideHeight: number;
  topSpeedKmh: number;
  downforceIndex: number;
  dragIndex: number;
  windSpeed: number;
  compound: TireCompound;
}

export const F1Aero3D: React.FC<F1Aero3DProps> = ({
  frontWing,
  rearWing,
  rideHeight,
  topSpeedKmh,
  downforceIndex,
  dragIndex,
  windSpeed,
  compound,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);

  // Store latest props in a ref so the animation loop reads them without recreating the scene
  const stateRef = useRef({
    frontWing,
    rearWing,
    rideHeight,
    topSpeedKmh,
    downforceIndex,
    dragIndex,
    windSpeed,
    compound,
    autoRotate,
  });

  useEffect(() => {
    stateRef.current = {
      frontWing,
      rearWing,
      rideHeight,
      topSpeedKmh,
      downforceIndex,
      dragIndex,
      windSpeed,
      compound,
      autoRotate,
    };
  }, [
    frontWing,
    rearWing,
    rideHeight,
    topSpeedKmh,
    downforceIndex,
    dragIndex,
    windSpeed,
    compound,
    autoRotate,
  ]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 320;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#070a12');
    scene.fog = new THREE.FogExp2('#070a12', 0.045);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    let camTheta = 0.65;
    let camPhi = 0.32;
    const camRadius = 7.4;

    const updateCamera = () => {
      camera.position.x = camRadius * Math.sin(camTheta) * Math.cos(camPhi);
      camera.position.y = Math.max(0.7, camRadius * Math.sin(camPhi) + 0.6);
      camera.position.z = camRadius * Math.cos(camTheta) * Math.cos(camPhi);
      camera.lookAt(0, 0.45, 0);
    };
    updateCamera();

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Lighting
    const ambient = new THREE.AmbientLight('#94a3b8', 0.9);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight('#ffffff', 2.2);
    keyLight.position.set(5, 8, 5);
    keyLight.castShadow = true;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 1.4);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);

    const underGlow = new THREE.PointLight('#e10600', 1.2, 8);
    underGlow.position.set(0, 0.2, 0);
    scene.add(underGlow);

    // Wind tunnel floor grid
    const grid = new THREE.GridHelper(24, 36, '#1e293b', '#0f172a');
    grid.position.y = 0;
    scene.add(grid);

    // F1 Car Group
    const carGroup = new THREE.Group();
    scene.add(carGroup);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#e10600',
      metalness: 0.55,
      roughness: 0.25,
    });
    const carbonMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      metalness: 0.35,
      roughness: 0.6,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      metalness: 0.4,
      roughness: 0.3,
    });
    const tireMat = new THREE.MeshStandardMaterial({
      color: '#0f172a',
      metalness: 0.1,
      roughness: 0.85,
    });

    // Floor & Diffuser
    const floor = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.06, 4.3), carbonMat);
    floor.position.set(0, 0.12, 0);
    carGroup.add(floor);

    // Monocoque Chassis
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 2.7), bodyMat);
    chassis.position.set(0, 0.36, -0.15);
    carGroup.add(chassis);

    // Nose Cone (tapered)
    const nose = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 1.35), bodyMat);
    nose.position.set(0, 0.28, 1.75);
    nose.rotation.x = 0.08;
    carGroup.add(nose);

    // Sidepods
    const sidepodGeo = new THREE.BoxGeometry(0.42, 0.34, 1.65);
    const leftPod = new THREE.Mesh(sidepodGeo, bodyMat);
    leftPod.position.set(-0.5, 0.32, -0.25);
    carGroup.add(leftPod);

    const rightPod = new THREE.Mesh(sidepodGeo, bodyMat);
    rightPod.position.set(0.5, 0.32, -0.25);
    carGroup.add(rightPod);

    // Engine Cover & Shark Fin
    const engineCover = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 1.45), bodyMat);
    engineCover.position.set(0, 0.56, -0.85);
    carGroup.add(engineCover);

    const sharkFin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.38, 1.1), accentMat);
    sharkFin.position.set(0, 0.82, -1.05);
    carGroup.add(sharkFin);

    // Halo
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 8, 20, Math.PI), carbonMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.62, 0.35);
    carGroup.add(halo);

    // Dynamic Front Wing Group
    const frontWingGroup = new THREE.Group();
    frontWingGroup.position.set(0, 0.16, 2.35);
    const fwMain = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.04, 0.42), carbonMat);
    const fwFlap = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.035, 0.22), bodyMat);
    fwFlap.position.set(0, 0.04, -0.1);
    const fwEndL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.46), bodyMat);
    fwEndL.position.set(-0.97, 0.08, 0);
    const fwEndR = fwEndL.clone();
    fwEndR.position.set(0.97, 0.08, 0);
    frontWingGroup.add(fwMain, fwFlap, fwEndL, fwEndR);
    carGroup.add(frontWingGroup);

    // Dynamic Rear Wing Group
    const rearWingGroup = new THREE.Group();
    rearWingGroup.position.set(0, 0.92, -2.05);
    const rwMain = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.36), carbonMat);
    const rwDrs = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.035, 0.22), bodyMat);
    rwDrs.position.set(0, 0.07, -0.06);
    const rwEndL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.48, 0.44), carbonMat);
    rwEndL.position.set(-0.58, -0.15, 0);
    const rwEndR = rwEndL.clone();
    rwEndR.position.set(0.58, -0.15, 0);
    rearWingGroup.add(rwMain, rwDrs, rwEndL, rwEndR);
    carGroup.add(rearWingGroup);

    // 4 Wheels + Compound Sidewall Rings
    const wheels: THREE.Group[] = [];
    const sidewallMats: THREE.MeshBasicMaterial[] = [];
    const wheelPositions: [number, number, number, number][] = [
      [-0.86, 0.34, 1.55, 0.34],
      [0.86, 0.34, 1.55, 0.34],
      [-0.9, 0.36, -1.45, 0.36],
      [0.9, 0.36, -1.45, 0.36],
    ];

    wheelPositions.forEach(([wx, wy, wz, radius]) => {
      const wg = new THREE.Group();
      wg.position.set(wx, wy, wz);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.36, 24), tireMat);
      tire.rotation.z = Math.PI / 2;
      wg.add(tire);

      const ringMat = new THREE.MeshBasicMaterial({ color: COMPOUND_META[compound].color });
      sidewallMats.push(ringMat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.68, 0.022, 8, 24), ringMat);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = wx < 0 ? -0.185 : 0.185;
      wg.add(ring);

      carGroup.add(wg);
      wheels.push(wg);
    });

    // Aerodynamic Streamlines (glowing flow ribbons over car)
    const streamlineGroup = new THREE.Group();
    scene.add(streamlineGroup);
    const streamXOffsets = [-0.75, -0.4, 0, 0.4, 0.75];
    const streamLines: THREE.Line[] = [];

    streamXOffsets.forEach((xOff, idx) => {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(xOff, 0.25, 3.8),
        new THREE.Vector3(xOff, 0.22, 2.3),
        new THREE.Vector3(xOff * 0.85, idx === 2 ? 0.92 : 0.62, 0.2),
        new THREE.Vector3(xOff * 0.9, 0.98, -1.8),
        new THREE.Vector3(xOff * 1.05, 1.35, -3.8),
      ]);
      const pts = curve.getPoints(48);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({
        color: idx === 2 ? '#38bdf8' : '#00d2be',
        transparent: true,
        opacity: 0.55,
      });
      const line = new THREE.Line(geo, mat);
      streamlineGroup.add(line);
      streamLines.push(line);
    });

    // High-speed Wind Tunnel Particles
    const particleCount = 260;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 3.2;
      pPositions[i * 3 + 1] = 0.12 + Math.random() * 1.35;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 9.0;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const pMat = new THREE.PointsMaterial({
      color: '#38bdf8',
      size: 0.055,
      transparent: true,
      opacity: 0.8,
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);

    // Mouse drag orbit controls
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - prevX;
      const dy = e.clientY - prevY;
      prevX = e.clientX;
      prevY = e.clientY;
      camTheta -= dx * 0.008;
      camPhi = Math.max(0.08, Math.min(1.1, camPhi + dy * 0.006));
      updateCamera();
    };
    const onPointerUp = () => {
      isDragging = false;
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 320;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Animation loop
    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const s = stateRef.current;

      // Update dynamic car setup in 3D
      frontWingGroup.rotation.x = -(s.frontWing / 45) * 0.35;
      rearWingGroup.rotation.x = -(s.rearWing / 45) * 0.42;
      carGroup.position.y = (s.rideHeight - 20) * 0.004;

      // Update compound ring color
      const compColor = COMPOUND_META[s.compound].color;
      sidewallMats.forEach((m) => m.color.set(compColor));

      // Spin wheels proportional to speed
      const wheelSpin = (s.topSpeedKmh / 300) * 0.22;
      wheels.forEach((w) => {
        w.rotation.x += wheelSpin;
      });

      // Streamline wake upwash scales with rear wing angle
      const upwash = 1.05 + (s.rearWing / 45) * 0.85;
      streamLines.forEach((line, idx) => {
        const posAttr = line.geometry.getAttribute('position') as THREE.BufferAttribute;
        const lastIdx = posAttr.count - 1;
        posAttr.setY(lastIdx, upwash + (idx === 2 ? 0.15 : 0));
        posAttr.needsUpdate = true;
      });

      // Stream wind particles from front (+Z) to rear (-Z)
      const flowSpeed = 0.08 + (s.topSpeedKmh / 340) * 0.12 + (s.windSpeed / 60) * 0.04;
      const posArr = pGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < particleCount; i++) {
        posArr[i * 3 + 2] -= flowSpeed;
        // Slight aerodynamic lift over the car body
        const z = posArr[i * 3 + 2];
        if (z < 2.2 && z > -1.8 && Math.abs(posArr[i * 3]) < 1.1) {
          posArr[i * 3 + 1] += 0.004;
        } else if (z <= -1.8 && Math.abs(posArr[i * 3]) < 1.1) {
          posArr[i * 3 + 1] += (s.rearWing / 45) * 0.012;
        }
        if (posArr[i * 3 + 2] < -4.5) {
          posArr[i * 3 + 2] = 4.5;
          posArr[i * 3] = (Math.random() - 0.5) * 3.2;
          posArr[i * 3 + 1] = 0.12 + Math.random() * 1.3;
        }
      }
      pGeo.attributes.position.needsUpdate = true;

      if (s.autoRotate && !isDragging) {
        camTheta += 0.0035;
        updateCamera();
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
    };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-sm border border-[#1f2633] bg-[#06080c]">
      {/* Top CFD HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between border-b border-[#1f2633]/80 bg-[#090c12]/90 px-3 py-2">
        <div className="flex items-center gap-2 font-mono-tech text-[11px] font-bold tracking-wider text-slate-200">
          <Wind className="h-3.5 w-3.5 text-[#00d2be]" />
          <span>CFD_TUNNEL // AERO_FLOW</span>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <span className="hidden font-mono-tech text-[10px] text-slate-500 sm:inline">
            DRAG TO ORBIT
          </span>
          <button
            onClick={() => setAutoRotate((v) => !v)}
            className={`flex items-center gap-1 rounded-sm border px-2 py-0.5 font-mono-tech text-[10px] font-bold uppercase transition ${
              autoRotate
                ? 'border-[#00d2be]/60 bg-[#00d2be]/15 text-[#00d2be]'
                : 'border-[#273042] bg-[#0d1118] text-slate-400 hover:text-white'
            }`}
          >
            <RotateCw className="h-2.5 w-2.5" />
            {autoRotate ? 'ORBIT: ON' : 'ORBIT: OFF'}
          </button>
        </div>
      </div>

      {/* 3D Canvas */}
      <div ref={mountRef} className="h-[300px] w-full cursor-grab active:cursor-grabbing sm:h-[340px]" />

      {/* Bottom Live Aero Telemetry Bar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-[#1f2633] bg-[#090c12]/95 px-3 py-1.5 font-mono-tech text-[11px]">
        <div className="flex items-center gap-4">
          <span className="text-slate-400">
            FW <strong className="text-white">{frontWing}°</strong>
          </span>
          <span className="text-slate-400">
            RW <strong className="text-white">{rearWing}°</strong>
          </span>
          <span className="text-slate-400">
            RH <strong className="text-white">{rideHeight}mm</strong>
          </span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-[#00d2be]">
            DF <strong>{downforceIndex}%</strong>
          </span>
          <span className="text-amber-400">
            DRAG <strong>{dragIndex}%</strong>
          </span>
          <span className="text-emerald-400">
            V_MAX <strong>{topSpeedKmh} KM/H</strong>
          </span>
        </div>
      </div>
    </div>
  );
};
