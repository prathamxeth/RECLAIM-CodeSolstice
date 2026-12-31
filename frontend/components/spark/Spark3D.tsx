"use client";

import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { gsap } from "gsap";
import { useReducedMotion } from "motion/react";

export type Spark3DState =
  | "welcome"
  | "intake"
  | "listening"
  | "understanding"
  | "retrieval"
  | "planning"
  | "completion"
  | "resolution";

export const SPARK_3D_STATES: Spark3DState[] = [
  "welcome",
  "intake",
  "listening",
  "understanding",
  "retrieval",
  "planning",
  "completion",
  "resolution",
];

export interface Spark3DProps {
  state?: Spark3DState;
  size?: number | string;
  className?: string;
  interactive?: boolean;
  initialRotationY?: number;
  paused?: boolean;
  ariaLabel?: string;
}

function createInflatedSparkGeometry(
  baseScale: number,
  lobeStrength: number,
  zFlatten: number,
  segments = 88
): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, segments, segments);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const rXY = Math.hypot(v.x, v.y);
    const theta = Math.atan2(v.y, v.x);
    const starFactor = Math.pow(Math.cos(2 * theta), 2);
    const radialScale = (0.76 + lobeStrength * starFactor) * baseScale;
    const tipTaper = 1.0 - 0.18 * starFactor * Math.min(1, rXY);
    pos.setXYZ(
      i,
      v.x * radialScale,
      v.y * radialScale,
      v.z * baseScale * zFlatten * tipTaper
    );
  }

  geo.computeVertexNormals();
  return geo;
}

const MILKY_GLASS_VERTEX = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPosition.xyz);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const MILKY_GLASS_FRAGMENT = /* glsl */ `
  uniform vec3 uCoreColor;
  uniform vec3 uMidColor;
  uniform vec3 uRimColor;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    float ndotv = clamp(dot(N, V), 0.0, 1.0);

    // Broad diffuse milky-white outer regions + pale periwinkle core
    float fresnel = pow(1.0 - ndotv, 1.75);
    float coreWeight = smoothstep(0.35, 0.98, ndotv);

    vec3 keyDir = normalize(vec3(-0.4, 0.75, 0.55));
    float keyLight = smoothstep(-0.15, 1.0, dot(N, keyDir));

    vec3 col = mix(uMidColor, uCoreColor, coreWeight * 0.72);
    col = mix(col, uRimColor, smoothstep(0.08, 0.72, fresnel));
    col += vec3(0.95, 0.97, 1.0) * (keyLight * 0.10 + pow(fresnel, 2.5) * 0.16);

    float alpha = mix(0.86, 0.96, clamp(coreWeight * 0.4 + fresnel * 0.65, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

const REFLECTION_FRAGMENT = /* glsl */ `
  uniform float uGoldMix;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float dist = length(vec2(p.x * 0.85, p.y * 1.15));
    float alpha = smoothstep(1.0, 0.0, dist);
    alpha = pow(alpha, 2.4) * 0.30;
    vec3 blueCol = vec3(0.62, 0.74, 0.98);
    vec3 goldCol = vec3(0.98, 0.84, 0.48);
    vec3 col = mix(blueCol, goldCol, uGoldMix * smoothstep(0.1, 0.9, p.x * 0.5 + 0.5));
    gl_FragColor = vec4(col, alpha);
  }
`;

function SparkScene({
  state,
  reducedMotion,
  interactive,
  initialRotationY,
  paused,
  pointerRef,
}: {
  state: Spark3DState;
  reducedMotion: boolean;
  interactive: boolean;
  initialRotationY: number;
  paused: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
}) {
  const rootRef = useRef<THREE.Group | null>(null);
  const bodyRef = useRef<THREE.Mesh | null>(null);
  const leftEyeRef = useRef<THREE.Mesh | null>(null);
  const rightEyeRef = useRef<THREE.Mesh | null>(null);
  const accessoryRef = useRef<THREE.Group | null>(null);
  const orbitRef = useRef<THREE.Group | null>(null);

  const bodyGeometry = useMemo(
    () => createInflatedSparkGeometry(1.12, 0.24, 0.64, 88),
    []
  );
  const miniStarGeo = useMemo(
    () => createInflatedSparkGeometry(0.19, 0.38, 0.5, 36),
    []
  );
  const bigStarGeo = useMemo(
    () => createInflatedSparkGeometry(0.42, 0.4, 0.45, 48),
    []
  );

  const smileGeo = useMemo(() => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.085, -0.04, 0.73),
      new THREE.Vector3(0, -0.105, 0.755),
      new THREE.Vector3(0.085, -0.04, 0.73)
    );
    return new THREE.TubeGeometry(curve, 20, 0.018, 12, false);
  }, []);

  const concernedMouthGeo = useMemo(() => {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.075, -0.09, 0.73),
      new THREE.Vector3(0, -0.04, 0.755),
      new THREE.Vector3(0.075, -0.09, 0.73)
    );
    return new THREE.TubeGeometry(curve, 20, 0.017, 12, false);
  }, []);

  const bodyMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: MILKY_GLASS_VERTEX,
        fragmentShader: MILKY_GLASS_FRAGMENT,
        transparent: true,
        uniforms: {
          uCoreColor: { value: new THREE.Color("#86A3FA") },
          uMidColor: { value: new THREE.Color("#CBD8FF") },
          uRimColor: { value: new THREE.Color("#FAFCFF") },
        },
      }),
    []
  );

  const frostedTileMat = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#F4F8FF",
        emissive: "#C7D7FE",
        emissiveIntensity: 0.22,
        roughness: 0.14,
        metalness: 0.04,
        transparent: true,
        opacity: 0.78,
        clearcoat: 0.85,
      }),
    []
  );

  const goldGlassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#FFD25A",
        emissive: "#FFC94A",
        emissiveIntensity: 0.45,
        roughness: 0.25,
        metalness: 0.2,
      }),
    []
  );

  const reflectionMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: REFLECTION_FRAGMENT,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uGoldMix: {
            value: state === "welcome" || state === "resolution" ? 0.65 : 0.15,
          },
        },
      }),
    [state]
  );

  useEffect(() => {
    return () => {
      bodyGeometry.dispose();
      miniStarGeo.dispose();
      bigStarGeo.dispose();
      smileGeo.dispose();
      concernedMouthGeo.dispose();
      bodyMaterial.dispose();
      frostedTileMat.dispose();
      goldGlassMat.dispose();
      reflectionMat.dispose();
    };
  }, [
    bodyGeometry,
    miniStarGeo,
    bigStarGeo,
    smileGeo,
    concernedMouthGeo,
    bodyMaterial,
    frostedTileMat,
    goldGlassMat,
    reflectionMat,
  ]);

  // Centralized GSAP state transitions + idle breathing + blinking
  useEffect(() => {
    if (reducedMotion || paused || !rootRef.current || !bodyRef.current) return;

    const ctx = gsap.context(() => {
      gsap.to(rootRef.current!.position, {
        y: 0.07,
        duration: 2.2,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      gsap.to(bodyRef.current!.scale, {
        x: 1.025,
        y: 1.025,
        z: 1.04,
        duration: 2.4,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });

      if (accessoryRef.current) {
        gsap.fromTo(
          accessoryRef.current.scale,
          { x: 0.82, y: 0.82, z: 0.82 },
          { x: 1, y: 1, z: 1, duration: 0.45, ease: "back.out(1.6)" }
        );
      }

      if (leftEyeRef.current && rightEyeRef.current) {
        const blinkTl = gsap.timeline({ repeat: -1, repeatDelay: 3.5 });
        blinkTl
          .to([leftEyeRef.current.scale, rightEyeRef.current.scale], {
            y: 0.12,
            duration: 0.08,
            ease: "power2.in",
          })
          .to([leftEyeRef.current.scale, rightEyeRef.current.scale], {
            y: 1,
            duration: 0.12,
            ease: "power2.out",
          });
      }
    });

    return () => ctx.revert();
  }, [state, reducedMotion, paused]);

  useFrame((_, delta) => {
    if (!reducedMotion && !paused && orbitRef.current) {
      orbitRef.current.rotation.y += delta * 0.6;
    }

    if (rootRef.current) {
      const targetRotY =
        initialRotationY +
        (interactive && !reducedMotion ? pointerRef.current.x * 0.3 : 0);
      const targetRotX =
        interactive && !reducedMotion ? -pointerRef.current.y * 0.2 : 0;
      rootRef.current.rotation.y = THREE.MathUtils.lerp(
        rootRef.current.rotation.y,
        targetRotY,
        0.08
      );
      rootRef.current.rotation.x = THREE.MathUtils.lerp(
        rootRef.current.rotation.x,
        targetRotX,
        0.08
      );
    }
  });

  const eyesClosed = state === "understanding";
  const concerned = false;

  return (
    <group>
      <group ref={rootRef} rotation={[0, initialRotationY, 0]}>
        <mesh
          ref={bodyRef}
          geometry={bodyGeometry}
          material={bodyMaterial}
          renderOrder={1}
        />

        {/* Crisp navy eyes & expressive mouth */}
        <mesh
          ref={leftEyeRef}
          position={[-0.14, 0.06, 0.72]}
          scale={eyesClosed ? [1.2, 0.22, 0.6] : [1, 1, 0.65]}
          renderOrder={10}
        >
          <sphereGeometry args={[0.044, 18, 18]} />
          <meshBasicMaterial color="#0F1E42" />
        </mesh>
        <mesh
          ref={rightEyeRef}
          position={[0.14, 0.06, 0.72]}
          scale={eyesClosed ? [1.2, 0.22, 0.6] : [1, 1, 0.65]}
          renderOrder={10}
        >
          <sphereGeometry args={[0.044, 18, 18]} />
          <meshBasicMaterial color="#0F1E42" />
        </mesh>
        <mesh
          geometry={concerned ? concernedMouthGeo : smileGeo}
          renderOrder={10}
        >
          <meshBasicMaterial color="#0F1E42" />
        </mesh>

        {/* State-specific 3D accessories */}
        <group ref={accessoryRef}>
          {state === "welcome" && (
            <group ref={orbitRef} rotation={[0.3, 0, -0.2]}>
              <mesh rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[1.34, 0.008, 10, 80]} />
                <meshBasicMaterial color="#FFE28A" transparent opacity={0.45} />
              </mesh>
              <mesh
                geometry={miniStarGeo}
                material={goldGlassMat}
                position={[1.34, 0.04, 0]}
              />
            </group>
          )}

          {state === "intake" && (
            <group>
              <group position={[-0.55, -0.32, 0.56]} rotation={[0.08, 0.24, -0.04]}>
                <mesh material={frostedTileMat}>
                  <boxGeometry args={[0.66, 0.44, 0.05]} />
                </mesh>
                <mesh position={[-0.08, 0.07, 0.032]}>
                  <boxGeometry args={[0.34, 0.045, 0.01]} />
                  <meshBasicMaterial color="#FFFFFF" transparent opacity={0.92} />
                </mesh>
                <mesh position={[-0.12, -0.05, 0.032]}>
                  <boxGeometry args={[0.26, 0.045, 0.01]} />
                  <meshBasicMaterial color="#FFFFFF" transparent opacity={0.85} />
                </mesh>
              </group>
              <group position={[0.64, -0.18, 0.56]} rotation={[0.2, 0, -0.58]}>
                <mesh material={goldGlassMat}>
                  <cylinderGeometry args={[0.028, 0.022, 0.46, 16]} />
                </mesh>
                <mesh position={[0, -0.27, 0]} rotation={[Math.PI, 0, 0]} material={goldGlassMat}>
                  <coneGeometry args={[0.022, 0.09, 16]} />
                </mesh>
              </group>
            </group>
          )}

          {state === "listening" && (
            <group>
              <mesh position={[0, 0.12, 0]} material={goldGlassMat}>
                <torusGeometry args={[0.92, 0.045, 16, 48, Math.PI]} />
              </mesh>
              <mesh position={[-0.92, 0.08, 0.1]} rotation={[0, Math.PI / 2, 0]}>
                <cylinderGeometry args={[0.22, 0.22, 0.14, 24]} />
                <meshStandardMaterial color="#2954D1" roughness={0.25} />
              </mesh>
              <mesh position={[0.92, 0.08, 0.1]} rotation={[0, Math.PI / 2, 0]}>
                <cylinderGeometry args={[0.22, 0.22, 0.14, 24]} />
                <meshStandardMaterial color="#2954D1" roughness={0.25} />
              </mesh>
              <mesh position={[-1.18, 0.08, 0.1]} rotation={[0, Math.PI / 2, 0]}>
                <torusGeometry args={[0.3, 0.015, 10, 32, Math.PI]} />
                <meshBasicMaterial color="#93C5FD" transparent opacity={0.55} />
              </mesh>
              <mesh position={[1.18, 0.08, 0.1]} rotation={[0, -Math.PI / 2, 0]}>
                <torusGeometry args={[0.3, 0.015, 10, 32, Math.PI]} />
                <meshBasicMaterial color="#93C5FD" transparent opacity={0.55} />
              </mesh>
            </group>
          )}

          {state === "understanding" && (
            <group ref={orbitRef}>
              <mesh rotation={[0.6, 0.3, 0.2]}>
                <torusGeometry args={[1.22, 0.018, 12, 72]} />
                <meshBasicMaterial color="#DCE8FF" transparent opacity={0.45} />
              </mesh>
              <mesh rotation={[-0.5, 0.4, -0.3]}>
                <torusGeometry args={[1.08, 0.014, 12, 72]} />
                <meshBasicMaterial color="#A5B4FC" transparent opacity={0.38} />
              </mesh>
            </group>
          )}

          {state === "retrieval" && (
            <group>
              <group position={[-0.42, -0.18, 0.72]} rotation={[0, 0, 0.35]}>
                <mesh material={goldGlassMat}>
                  <torusGeometry args={[0.21, 0.028, 16, 36]} />
                </mesh>
                <mesh position={[0, -0.32, 0]} material={goldGlassMat}>
                  <cylinderGeometry args={[0.024, 0.02, 0.26, 12]} />
                </mesh>
              </group>
              {[-0.9, 0, 0.9].map((x, idx) => (
                <group key={x} position={[x, idx === 1 ? 1.05 : 0.75, 0.1]}>
                  <mesh material={frostedTileMat}>
                    <boxGeometry args={[0.48, 0.34, 0.05]} />
                  </mesh>
                  <mesh position={[0, 0.04, 0.032]}>
                    <boxGeometry args={[0.26, 0.04, 0.01]} />
                    <meshBasicMaterial color="#2954D1" transparent opacity={0.65} />
                  </mesh>
                  <mesh position={[-0.04, -0.05, 0.032]}>
                    <boxGeometry args={[0.18, 0.04, 0.01]} />
                    <meshBasicMaterial color="#86A3FA" transparent opacity={0.65} />
                  </mesh>
                </group>
              ))}
            </group>
          )}

          {state === "planning" && (
            <group ref={orbitRef}>
              {[-0.85, 0, 0.85].map((x, idx) => (
                <group key={x} position={[x, idx === 1 ? 1.05 : 0.85, 0.2]}>
                  <mesh material={frostedTileMat}>
                    <boxGeometry args={[0.44, 0.36, 0.05]} />
                  </mesh>
                  <mesh position={[0, 0.08, 0.032]}>
                    <boxGeometry args={[0.28, 0.05, 0.01]} />
                    <meshBasicMaterial color={idx === 1 ? "#2954D1" : "#FFC94A"} />
                  </mesh>
                </group>
              ))}
            </group>
          )}

          {state === "completion" && (
            <group position={[0.72, -0.25, 0.55]}>
              <mesh material={frostedTileMat}>
                <boxGeometry args={[0.58, 0.58, 0.08]} />
              </mesh>
              <mesh position={[-0.06, -0.03, 0.05]} rotation={[0, 0, -0.75]}>
                <boxGeometry args={[0.14, 0.055, 0.03]} />
                <meshStandardMaterial color="#2954D1" />
              </mesh>
              <mesh position={[0.06, 0.01, 0.05]} rotation={[0, 0, 0.78]}>
                <boxGeometry args={[0.26, 0.055, 0.03]} />
                <meshStandardMaterial color="#2954D1" />
              </mesh>
            </group>
          )}

          {state === "resolution" && (
            <group>
              <mesh
                geometry={bigStarGeo}
                material={goldGlassMat}
                position={[0.92, 0.72, 0.2]}
              />
              <mesh
                geometry={miniStarGeo}
                material={goldGlassMat}
                position={[-0.85, 0.78, 0.2]}
              />
              <mesh position={[0.2, 1.15, 0.25]} material={goldGlassMat}>
                <sphereGeometry args={[0.04, 12, 12]} />
              </mesh>
              <mesh position={[-0.4, 1.05, 0.25]} material={goldGlassMat}>
                <sphereGeometry args={[0.03, 12, 12]} />
              </mesh>
            </group>
          )}
        </group>
      </group>

      {/* Vertically diffused soft reflection below Spark */}
      <mesh
        position={[0, -1.42, -0.05]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={reflectionMat}
      >
        <planeGeometry args={[2.5, 2.2]} />
      </mesh>
    </group>
  );
}

export function Spark3D({
  state = "welcome",
  size = "clamp(112px, 16vw, 160px)",
  className = "",
  interactive = true,
  initialRotationY = 0,
  paused = false,
  ariaLabel = "Spark 3D companion",
}: Spark3DProps) {
  const reducedMotion = Boolean(useReducedMotion());
  const pointerRef = useRef({ x: 0, y: 0 });
  const dragContainerRef = useRef<HTMLDivElement | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || reducedMotion) return;
    dragOriginRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || reducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    pointerRef.current = { x, y };

    if (dragOriginRef.current && dragContainerRef.current) {
      const dx = Math.max(-16, Math.min(16, (e.clientX - dragOriginRef.current.x) * 0.25));
      const dy = Math.max(-16, Math.min(16, (e.clientY - dragOriginRef.current.y) * 0.25));
      gsap.to(dragContainerRef.current, { x: dx, y: dy, duration: 0.12, overwrite: "auto" });
    }
  };

  const handlePointerRelease = () => {
    pointerRef.current = { x: 0, y: 0 };
    if (dragOriginRef.current && dragContainerRef.current) {
      dragOriginRef.current = null;
      gsap.to(dragContainerRef.current, {
        x: 0,
        y: 0,
        duration: 0.65,
        ease: "elastic.out(1, 0.45)",
        overwrite: "auto",
      });
    }
  };

  return (
    <div
      ref={dragContainerRef}
      role="img"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerRelease}
      onPointerLeave={handlePointerRelease}
      style={{ width: size, height: size }}
      className={`relative select-none touch-none ${className}`}
    >
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [0, 0, 4.4], fov: 36 }}
        gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      >
        <ambientLight intensity={0.95} />
        <directionalLight position={[-2, 3, 4]} intensity={1.1} color="#ffffff" />

        <SparkScene
          state={state}
          reducedMotion={reducedMotion}
          interactive={interactive}
          initialRotationY={initialRotationY}
          paused={paused}
          pointerRef={pointerRef}
        />
      </Canvas>
    </div>
  );
}
