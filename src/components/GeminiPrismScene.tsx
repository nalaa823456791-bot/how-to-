import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { WorkspaceSection } from '../types/chat';

interface GeminiPrismSceneProps {
  section: WorkspaceSection;
  isStreaming: boolean;
  thinkingMode: boolean;
  darkMode: boolean;
  interactive?: boolean;
}

// Pre-allocated math helpers outside render loop (Zero GC)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();
const _targetScale = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createStarPrismGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const outer = 1.05;
  const inner = 0.34;
  const points = 8;

  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.08,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geo.center();
  return geo;
}

export const GeminiPrismScene: React.FC<GeminiPrismSceneProps> = ({
  section,
  isStreaming,
  thinkingMode,
  darkMode,
  interactive = true,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const stateRef = useRef({
    section,
    isStreaming,
    thinkingMode,
    darkMode,
    pointerX: 0,
    pointerY: 0,
    dragRotY: 0,
    dragRotX: 0,
    isDragging: false,
    lastPointerX: 0,
    lastPointerY: 0,
  });

  useEffect(() => {
    stateRef.current.section = section;
    stateRef.current.isStreaming = isStreaming;
    stateRef.current.thinkingMode = thinkingMode;
    stateRef.current.darkMode = darkMode;
  }, [section, isStreaming, thinkingMode, darkMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = false;

    const initialWidth = Math.max(container.clientWidth, 1);
    const initialHeight = Math.max(container.clientHeight, 1);
    renderer.setSize(initialWidth, initialHeight);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Mandatory Studio Environment Map for metallic & iridescent reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(42, initialWidth / initialHeight, 0.1, 100);
    camera.position.set(0, 0.2, 6.2);

    // Balanced 3-point + colorful accent lighting rig
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x312e81, 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.8);
    keyLight.position.set(4, 5, 5);
    scene.add(keyLight);

    const accentLightA = new THREE.PointLight(0x3b82f6, 6.5, 18, 1.8);
    accentLightA.position.set(-3.4, 2.2, 3.0);
    scene.add(accentLightA);

    const accentLightB = new THREE.PointLight(0xec4899, 6.0, 18, 1.8);
    accentLightB.position.set(3.4, -1.8, 2.8);
    scene.add(accentLightB);

    const accentLightC = new THREE.PointLight(0x10b981, 4.5, 18, 1.8);
    accentLightC.position.set(0, 3.5, -2.8);
    scene.add(accentLightC);

    // Composite Procedural 3D Gemini Hero Group (7+ distinct parts)
    const coreGroup = new THREE.Group();
    scene.add(coreGroup);

    // 1. Primary Silhouette: Beveled 4-point Gemini Star Prism
    const starGeo = createStarPrismGeometry();
    const starMat = new THREE.MeshPhysicalMaterial({
      color: 0x6366f1,
      metalness: 0.15,
      roughness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      iridescence: 1.0,
      iridescenceIOR: 1.45,
      iridescenceThicknessRange: [150, 620],
      transmission: isSoftwareGl ? 0 : 0.65,
      transparent: true,
      opacity: isSoftwareGl ? 0.88 : 1.0,
      ior: 1.65,
      thickness: 1.4,
      attenuationColor: new THREE.Color(0x38bdf8),
      attenuationDistance: 1.8,
    });
    const starMesh = new THREE.Mesh(starGeo, starMat);
    coreGroup.add(starMesh);

    // 2. Inner Glowing Faceted Nucleus
    const nucleusGeo = new THREE.OctahedronGeometry(0.42, 0);
    const nucleusMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xec4899,
      emissiveIntensity: 1.2,
      roughness: 0.2,
      metalness: 0.6,
    });
    const nucleusMesh = new THREE.Mesh(nucleusGeo, nucleusMat);
    nucleusMesh.position.z = 0.02;
    coreGroup.add(nucleusMesh);

    // 3. Outer Brushed Cobalt Gyroscopic Ring
    const ring1Geo = new THREE.TorusGeometry(1.52, 0.042, 20, 96);
    const ring1Mat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      metalness: 0.85,
      roughness: 0.18,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.25,
    });
    const ring1 = new THREE.Mesh(ring1Geo, ring1Mat);
    ring1.rotation.set(0.45, 0.3, 0);
    coreGroup.add(ring1);

    // 4. Mid Electric Violet / Coral Ring
    const ring2Geo = new THREE.TorusGeometry(1.86, 0.032, 20, 96);
    const ring2Mat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      metalness: 0.78,
      roughness: 0.24,
      emissive: 0x9333ea,
      emissiveIntensity: 0.25,
    });
    const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
    ring2.rotation.set(-0.65, 0.55, 0.3);
    coreGroup.add(ring2);

    // 5. Outer Emerald / Solar Amber Ring
    const ring3Geo = new THREE.TorusGeometry(2.18, 0.024, 16, 96);
    const ring3Mat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      metalness: 0.65,
      roughness: 0.35,
      emissive: 0x059669,
      emissiveIntensity: 0.2,
    });
    const ring3 = new THREE.Mesh(ring3Geo, ring3Mat);
    ring3.rotation.set(0.95, -0.4, 0.2);
    coreGroup.add(ring3);

    // 6. Orbital Accent Nodes on Ring 1 & Ring 2 (4 vivid metallic spheres)
    const nodeGeo = new THREE.SphereGeometry(0.09, 20, 20);
    const nodeColors = [0xf59e0b, 0x06b6d4, 0xf43f5e, 0x10b981];
    const nodeMats: THREE.MeshStandardMaterial[] = [];
    const nodeMeshes: THREE.Mesh[] = [];

    nodeColors.forEach((hex, idx) => {
      const mat = new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.7,
        metalness: 0.5,
        roughness: 0.15,
      });
      const mesh = new THREE.Mesh(nodeGeo, mat);
      const angle = (idx / nodeColors.length) * Math.PI * 2;
      const radius = idx % 2 === 0 ? 1.52 : 1.86;
      mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      if (idx % 2 === 0) ring1.add(mesh);
      else ring2.add(mesh);
      nodeMats.push(mat);
      nodeMeshes.push(mesh);
    });

    // 7. Instanced Colorful Floating Micro-Crystals (28 prismatic shards)
    const shardCount = 28;
    const shardGeo = new THREE.OctahedronGeometry(0.085, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      metalness: 0.45,
      roughness: 0.22,
      emissive: 0x1e293b,
      emissiveIntensity: 0.15,
    });
    const shardInstanced = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
    shardInstanced.frustumCulled = false;

    const shardOrbitData = Array.from({ length: shardCount }, (_, i) => {
      const hue = (i / shardCount) % 1;
      _color.setHSL(hue, 0.88, 0.58);
      shardInstanced.setColorAt(i, _color);
      return {
        radius: 2.4 + (i % 5) * 0.36,
        speed: 0.25 + (i % 7) * 0.08,
        phase: (i / shardCount) * Math.PI * 2,
        yOffset: ((i % 9) - 4) * 0.28,
        scale: 0.65 + (i % 4) * 0.24,
      };
    });
    if (shardInstanced.instanceColor) {
      shardInstanced.instanceColor.needsUpdate = true;
    }
    shardInstanced.computeBoundingSphere();
    scene.add(shardInstanced);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer interaction handlers
    const domEl = renderer.domElement;
    const onPointerMove = (e: PointerEvent) => {
      const rect = domEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
      stateRef.current.pointerX = THREE.MathUtils.clamp(nx, -1, 1);
      stateRef.current.pointerY = THREE.MathUtils.clamp(ny, -1, 1);

      if (stateRef.current.isDragging) {
        const dx = e.clientX - stateRef.current.lastPointerX;
        const dy = e.clientY - stateRef.current.lastPointerY;
        stateRef.current.dragRotY += dx * 0.01;
        stateRef.current.dragRotX += dy * 0.01;
        stateRef.current.lastPointerX = e.clientX;
        stateRef.current.lastPointerY = e.clientY;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      stateRef.current.isDragging = true;
      stateRef.current.lastPointerX = e.clientX;
      stateRef.current.lastPointerY = e.clientY;
    };

    const onPointerUp = () => {
      stateRef.current.isDragging = false;
    };

    domEl.addEventListener('pointermove', onPointerMove);
    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);

    // WebGL Context Loss Safety
    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    const onContextRestored = () => {
      renderer.setSize(
        Math.max(container.clientWidth, 1),
        Math.max(container.clientHeight, 1)
      );
    };
    domEl.addEventListener('webglcontextlost', onContextLost);
    domEl.addEventListener('webglcontextrestored', onContextRestored);

    // Resize Observer
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 1);
        const h = Math.max(entry.contentRect.height, 1);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    // Animation Loop with Software-WebGL Pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;

      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();
      const s = stateRef.current;

      const speedMult = prefersReducedMotion
        ? 0.05
        : s.isStreaming
        ? 2.2
        : s.thinkingMode
        ? 1.45
        : 1.0;

      // Color shift between Chat (Cobalt / Rose / Violet) and Coding (Emerald / Cyan / Indigo)
      const isCoding = s.section === 'coding';
      const targetStarHex = isCoding ? 0x06b6d4 : s.thinkingMode ? 0x8b5cf6 : 0x3b82f6;
      const targetRing1Hex = isCoding ? 0x10b981 : 0x3b82f6;
      const targetRing2Hex = isCoding ? 0x6366f1 : 0xec4899;
      const targetRing3Hex = isCoding ? 0xf59e0b : 0x06b6d4;

      _color.setHex(targetStarHex);
      starMat.color.lerp(_color, 1 - Math.exp(-3 * delta));

      _color.setHex(targetRing1Hex);
      ring1Mat.color.lerp(_color, 1 - Math.exp(-3 * delta));

      _color.setHex(targetRing2Hex);
      ring2Mat.color.lerp(_color, 1 - Math.exp(-3 * delta));

      _color.setHex(targetRing3Hex);
      ring3Mat.color.lerp(_color, 1 - Math.exp(-3 * delta));

      // Gentle damped pointer & drag orientation
      const targetY = s.dragRotY + s.pointerX * 0.35;
      const targetX = s.dragRotX - s.pointerY * 0.25;
      coreGroup.rotation.y = THREE.MathUtils.damp(coreGroup.rotation.y, targetY, 4.5, delta);
      coreGroup.rotation.x = THREE.MathUtils.damp(coreGroup.rotation.x, targetX, 4.5, delta);

      // Core star & rings rotation
      starMesh.rotation.y += delta * 0.42 * speedMult;
      starMesh.rotation.z = Math.sin(elapsed * 0.7) * 0.14;
      nucleusMesh.rotation.y -= delta * 0.9 * speedMult;
      nucleusMesh.rotation.x += delta * 0.6 * speedMult;

      const pulseScale = s.isStreaming
        ? 1 + Math.sin(elapsed * 5.0) * 0.08
        : 1 + Math.sin(elapsed * 1.8) * 0.03;
      _targetScale.set(pulseScale, pulseScale, pulseScale);
      starMesh.scale.lerp(_targetScale, 1 - Math.exp(-6 * delta));

      ring1.rotation.z += delta * 0.55 * speedMult;
      ring1.rotation.x = THREE.MathUtils.damp(
        ring1.rotation.x,
        s.thinkingMode ? 0.15 : 0.45,
        3.5,
        delta
      );

      ring2.rotation.z -= delta * 0.45 * speedMult;
      ring2.rotation.y += delta * 0.25 * speedMult;

      ring3.rotation.z += delta * 0.32 * speedMult;
      ring3.rotation.x -= delta * 0.18 * speedMult;

      // Animate instanced rainbow micro-crystals
      for (let i = 0; i < shardCount; i++) {
        const d = shardOrbitData[i];
        const a = d.phase + elapsed * d.speed * (s.isStreaming ? 1.8 : 1.0);
        _dummy.position.set(
          Math.cos(a) * d.radius,
          d.yOffset + Math.sin(elapsed * 1.3 + d.phase) * 0.22,
          Math.sin(a) * d.radius * 0.75
        );
        _dummy.rotation.set(a * 0.9, a * 1.2, d.phase);
        _dummy.scale.setScalar(d.scale);
        _dummy.updateMatrix();
        shardInstanced.setMatrixAt(i, _dummy.matrix);
      }
      shardInstanced.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      domEl.removeEventListener('pointermove', onPointerMove);
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('webglcontextlost', onContextLost);
      domEl.removeEventListener('webglcontextrestored', onContextRestored);

      starGeo.dispose();
      starMat.dispose();
      nucleusGeo.dispose();
      nucleusMat.dispose();
      ring1Geo.dispose();
      ring1Mat.dispose();
      ring2Geo.dispose();
      ring2Mat.dispose();
      ring3Geo.dispose();
      ring3Mat.dispose();
      nodeGeo.dispose();
      nodeMats.forEach((m) => m.dispose());
      shardGeo.dispose();
      shardMat.dispose();
      envTex.dispose();
      renderer.dispose();

      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        className="w-full h-full flex items-center justify-center bg-gradient-to-br from-blue-500/20 via-purple-500/20 to-emerald-500/20"
        aria-hidden="true"
      >
        <div className="w-28 h-28 rounded-3xl rotate-45 bg-gradient-to-tr from-blue-600 via-violet-500 to-rose-500 opacity-80 shadow-xl" />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`w-full h-full ${interactive ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'}`}
      aria-label="Interactive 3D Gemini prism"
    />
  );
};
