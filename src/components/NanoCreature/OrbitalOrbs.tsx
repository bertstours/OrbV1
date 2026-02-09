import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { OrbitalPrediction } from '../../types/market';

interface OrbitalOrbsProps {
  prediction: OrbitalPrediction;
  isConverging: boolean;
  isFlashing: boolean;
}

const BARYCENTER = new THREE.Vector3(0, 1.6, 0.18);

export function OrbitalOrbs({ prediction, isConverging, isFlashing }: OrbitalOrbsProps) {
  const priceOrbRef = useRef<THREE.Mesh>(null);
  const meanOrbRef = useRef<THREE.Mesh>(null);
  const priceGlowRef = useRef<THREE.PointLight>(null);
  const meanGlowRef = useRef<THREE.PointLight>(null);
  const trailRef = useRef<THREE.Line>(null);

  const trailPositions = useRef(new Float32Array(60 * 3));
  const trailIndex = useRef(0);

  const smoothedRadius = useRef(prediction.orbitRadius);
  const smoothedSpeed = useRef(prediction.orbitSpeed);

  useFrame((state) => {
    const time = state.clock.elapsedTime;

    smoothedRadius.current += (prediction.orbitRadius - smoothedRadius.current) * 0.05;
    smoothedSpeed.current += (prediction.orbitSpeed - smoothedSpeed.current) * 0.05;

    const orbitRadius = smoothedRadius.current;
    const speed = smoothedSpeed.current;
    const angle = time * speed;

    const priceX = Math.cos(angle) * orbitRadius;
    const priceY = Math.sin(angle * 1.3) * orbitRadius * 0.3;
    const priceZ = Math.sin(angle) * orbitRadius * 0.8;

    if (priceOrbRef.current) {
      priceOrbRef.current.position.set(
        BARYCENTER.x + priceX,
        BARYCENTER.y + priceY,
        BARYCENTER.z + priceZ
      );

      const baseScale = 0.06;
      const pulse = Math.sin(time * 4) * 0.01;
      const flashScale = isFlashing ? 0.03 : 0;
      const convergenceScale = prediction.convergenceInSeconds < 60 ? 0.02 : 0;
      priceOrbRef.current.scale.setScalar(baseScale + pulse + flashScale + convergenceScale);
    }

    if (priceGlowRef.current) {
      priceGlowRef.current.position.copy(priceOrbRef.current!.position);
      const baseIntensity = 2;
      const flashIntensity = isFlashing ? 5 : 0;
      const urgencyIntensity = prediction.convergenceInSeconds < 60 ? 2 : 0;
      priceGlowRef.current.intensity = baseIntensity + flashIntensity + urgencyIntensity + Math.sin(time * 3) * 0.5;
    }

    const meanX = Math.cos(angle + Math.PI + 0.2) * orbitRadius * 0.9;
    const meanY = Math.sin(angle * 1.3 + 0.5) * orbitRadius * 0.25;
    const meanZ = Math.sin(angle + Math.PI + 0.2) * orbitRadius * 0.7;

    if (meanOrbRef.current) {
      meanOrbRef.current.position.set(
        BARYCENTER.x + meanX,
        BARYCENTER.y + meanY,
        BARYCENTER.z + meanZ
      );

      const baseScale = 0.05;
      const pulse = Math.sin(time * 3 + 1) * 0.008;
      const flashScale = isFlashing ? 0.025 : 0;
      meanOrbRef.current.scale.setScalar(baseScale + pulse + flashScale);
    }

    if (meanGlowRef.current) {
      meanGlowRef.current.position.copy(meanOrbRef.current!.position);
      const baseIntensity = 1.5;
      const flashIntensity = isFlashing ? 4 : 0;
      meanGlowRef.current.intensity = baseIntensity + flashIntensity + Math.sin(time * 2.5) * 0.3;
    }

    if (trailRef.current && priceOrbRef.current) {
      const positions = trailPositions.current;
      const idx = trailIndex.current % 60;

      positions[idx * 3] = priceOrbRef.current.position.x;
      positions[idx * 3 + 1] = priceOrbRef.current.position.y;
      positions[idx * 3 + 2] = priceOrbRef.current.position.z;

      trailIndex.current++;

      const geom = trailRef.current.geometry as THREE.BufferGeometry;
      geom.attributes.position.needsUpdate = true;
    }
  });

  const cyanColor = new THREE.Color(0.2, 0.9, 1.0);
  const goldColor = new THREE.Color(1.0, 0.85, 0.3);
  const urgentColor = new THREE.Color(0.4, 1.0, 0.6);

  const isUrgent = prediction.convergenceInSeconds < 60;
  const priceColor = isUrgent ? urgentColor : cyanColor;

  return (
    <>
      <mesh ref={priceOrbRef}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshStandardMaterial
          color={priceColor}
          emissive={priceColor}
          emissiveIntensity={isFlashing ? 3 : isUrgent ? 2 : 1.5}
          transparent
          opacity={0.95}
          metalness={0.3}
          roughness={0.2}
        />
      </mesh>

      <pointLight ref={priceGlowRef} color={priceColor} intensity={2} distance={3} decay={2} />

      <mesh ref={meanOrbRef}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshStandardMaterial
          color={goldColor}
          emissive={goldColor}
          emissiveIntensity={isFlashing ? 2.5 : 1.2}
          transparent
          opacity={0.95}
          metalness={0.4}
          roughness={0.25}
        />
      </mesh>

      <pointLight ref={meanGlowRef} color={goldColor} intensity={1.5} distance={2.5} decay={2} />

      <line ref={trailRef as any}>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={60}
            array={trailPositions.current}
            itemSize={3}
          />
        </bufferGeometry>
        <lineBasicMaterial
          color={priceColor}
          transparent
          opacity={0.3}
          blending={THREE.AdditiveBlending}
        />
      </line>

      {isConverging && (
        <mesh position={[BARYCENTER.x, BARYCENTER.y, BARYCENTER.z]}>
          <ringGeometry args={[0.08, 0.12, 32]} />
          <meshBasicMaterial
            color={new THREE.Color(1, 1, 1)}
            transparent
            opacity={isFlashing ? 0.8 : 0.3}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}
    </>
  );
}
