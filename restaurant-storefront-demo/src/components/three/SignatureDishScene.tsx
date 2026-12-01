'use client';

import * as React from 'react';
import * as THREE from 'three';
import '@react-three/fiber';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Float } from '@react-three/drei';

interface PlatedDishProps {
  scrollProgress: number;
}

function PlatedDishAssembly({ scrollProgress }: PlatedDishProps) {
  const plateGroupRef = React.useRef<THREE.Group>(null);
  const ingredientsRef = React.useRef<THREE.Group>(null);
  const { camera } = useThree();

  React.useEffect(() => {
    const group = plateGroupRef.current;
    return () => {
      if (!group) return;
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    };
  }, []);

  useFrame((state, delta) => {
    const clamped = Math.min(1, Math.max(0, scrollProgress));

    if (plateGroupRef.current) {
      const targetRotY = clamped * Math.PI * 1.35 + state.pointer.x * 0.22;
      const targetRotX = 0.08 + clamped * 0.14 - state.pointer.y * 0.1;
      plateGroupRef.current.rotation.y = THREE.MathUtils.lerp(
        plateGroupRef.current.rotation.y,
        targetRotY,
        Math.min(1, delta * 5)
      );
      plateGroupRef.current.rotation.x = THREE.MathUtils.lerp(
        plateGroupRef.current.rotation.x,
        targetRotX,
        Math.min(1, delta * 5)
      );
    }

    if (ingredientsRef.current) {
      const lift = Math.sin(clamped * Math.PI) * 0.42;
      ingredientsRef.current.position.y = THREE.MathUtils.lerp(
        ingredientsRef.current.position.y,
        0.16 + lift,
        Math.min(1, delta * 5)
      );
      ingredientsRef.current.rotation.y = clamped * Math.PI * 0.85;
    }

    const targetCamZ = THREE.MathUtils.lerp(4.4, 3.25, clamped);
    const targetCamY = THREE.MathUtils.lerp(2.45, 1.85, clamped);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, Math.min(1, delta * 4));
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, Math.min(1, delta * 4));
    camera.lookAt(0, 0.1, 0);
  });

  return (
    <group ref={plateGroupRef} position={[0, -0.05, 0]}>
      {/* Warm Ivory Porcelain Dinner Plate */}
      <mesh receiveShadow castShadow position={[0, 0, 0]}>
        <cylinderGeometry args={[1.85, 1.48, 0.12, 64]} />
        <meshStandardMaterial color="#F8F5EF" roughness={0.22} metalness={0.04} />
      </mesh>

      {/* Inner Plate Well */}
      <mesh receiveShadow position={[0, 0.065, 0]}>
        <cylinderGeometry args={[1.36, 1.32, 0.02, 64]} />
        <meshStandardMaterial color="#EFE8DB" roughness={0.35} />
      </mesh>

      {/* Champagne Gold Rim Ring */}
      <mesh position={[0, 0.064, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.82, 0.022, 16, 80]} />
        <meshStandardMaterial color="#C6A15B" roughness={0.28} metalness={0.78} />
      </mesh>

      {/* Golden Sauce Reduction Swoosh */}
      <mesh position={[0.05, 0.082, 0.08]} rotation={[-Math.PI / 2, 0, 0.4]}>
        <ringGeometry args={[0.45, 0.92, 48, 1, 0, Math.PI * 1.35]} />
        <meshStandardMaterial color="#8A471C" roughness={0.18} metalness={0.08} />
      </mesh>

      {/* Seared Artisanal Centerpiece Fillet */}
      <mesh castShadow receiveShadow position={[0, 0.24, 0]} rotation={[0, 0.25, 0]}>
        <boxGeometry args={[1.15, 0.3, 0.78]} />
        <meshStandardMaterial color="#9E4B1E" roughness={0.34} metalness={0.05} />
      </mesh>

      {/* Charred Grill Glaze Strips */}
      {[-0.32, -0.1, 0.12, 0.34].map((xPos) => (
        <mesh key={xPos} position={[xPos, 0.395, 0]} rotation={[0, 0.25, 0]}>
          <boxGeometry args={[0.045, 0.015, 0.74]} />
          <meshStandardMaterial color="#33251E" roughness={0.5} />
        </mesh>
      ))}

      {/* Orbiting & Elevating Garnish Ingredients driven by Scroll */}
      <group ref={ingredientsRef} position={[0, 0.16, 0]}>
        <Float speed={1.8} rotationIntensity={0.2} floatIntensity={0.15}>
          {/* Roasted Heirloom Tomatoes */}
          <mesh castShadow position={[0.72, 0.05, 0.35]}>
            <sphereGeometry args={[0.14, 24, 24]} />
            <meshStandardMaterial color="#C43B2B" roughness={0.22} />
          </mesh>
          <mesh castShadow position={[0.88, 0.03, 0.14]}>
            <sphereGeometry args={[0.11, 24, 24]} />
            <meshStandardMaterial color="#D94E3B" roughness={0.25} />
          </mesh>

          {/* Charred Tender Greens */}
          <mesh castShadow position={[-0.65, 0.04, -0.22]} rotation={[0.15, 0.5, Math.PI / 2.2]}>
            <cylinderGeometry args={[0.042, 0.05, 1.15, 16]} />
            <meshStandardMaterial color="#3E7A3B" roughness={0.38} />
          </mesh>
          <mesh castShadow position={[-0.55, 0.08, -0.34]} rotation={[-0.1, 0.45, Math.PI / 2.1]}>
            <cylinderGeometry args={[0.038, 0.046, 1.05, 16]} />
            <meshStandardMaterial color="#4D8C49" roughness={0.38} />
          </mesh>

          {/* Herb Oil & Saffron Accents */}
          <mesh position={[-0.38, 0.02, 0.62]}>
            <sphereGeometry args={[0.065, 16, 16]} />
            <meshStandardMaterial color="#C6A15B" roughness={0.15} metalness={0.35} />
          </mesh>
          <mesh position={[0.45, 0.02, -0.58]}>
            <sphereGeometry args={[0.075, 16, 16]} />
            <meshStandardMaterial color="#C6A15B" roughness={0.15} metalness={0.35} />
          </mesh>
        </Float>
      </group>
    </group>
  );
}

export default function SignatureDishScene({ scrollProgress }: PlatedDishProps) {
  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      camera={{ position: [0, 2.45, 4.4], fov: 36 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      className="h-full w-full"
    >
      <ambientLight intensity={0.75} color="#FFF8EC" />
      <directionalLight
        position={[4, 6, 4]}
        intensity={1.65}
        color="#FFE9C7"
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <pointLight position={[-3.5, 2.5, -2.5]} intensity={0.7} color="#C6A15B" />
      <Environment preset="sunset" />
      <PlatedDishAssembly scrollProgress={scrollProgress} />
      <ContactShadows position={[0, -0.14, 0]} opacity={0.38} scale={6.5} blur={2.2} far={2.5} />
    </Canvas>
  );
}