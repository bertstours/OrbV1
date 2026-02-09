import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface ElasticSpiralProps {
  tension: number;
  beta: number;
  hardeningStrength: number;
}

const PHI = (1 + Math.sqrt(5)) / 2;

export const ElasticSpiral = ({ tension, beta, hardeningStrength }: ElasticSpiralProps) => {
  const lineRef = useRef<THREE.Line>(null);
  const bloomRef = useRef<THREE.Mesh>(null);
  const pointsRef = useRef<THREE.Vector3[]>([]);

  const isGoldBloom = beta > 0.85;

  const { geometry, originalPositions } = useMemo(() => {
    const points: THREE.Vector3[] = [];
    const numPoints = 200;

    for (let i = 0; i < numPoints; i++) {
      const t = i / numPoints;
      const angle = t * Math.PI * 8;
      const radius = Math.pow(PHI, angle / (Math.PI * 2)) * 0.3;

      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius;
      const z = t * 2 - 1;

      points.push(new THREE.Vector3(x, y, z));
    }

    pointsRef.current = points;

    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const positions = (geometry.attributes.position as any).array;
    const originalPositions = new Float32Array(positions);

    return { geometry, originalPositions };
  }, []);

  useFrame((state) => {
    if (!lineRef.current) return;

    const time = state.clock.elapsedTime;
    const positions = (lineRef.current.geometry.attributes.position as any).array as Float32Array;

    const tighteningFactor = beta > 0.85 ? 0.7 + (beta - 0.85) * 2 : 1;

    for (let i = 0; i < positions.length; i += 3) {
      const idx = i / 3;
      const t = idx / (positions.length / 3);

      const vibrationFreq = 3 + tension * 10;
      const vibrationAmp = (0.02 + tension * 0.08) * (1 / tighteningFactor);

      const phaseShift = t * Math.PI * 2;
      const wave = Math.sin(time * vibrationFreq + phaseShift) * vibrationAmp;

      const hardeningFactor = 1 - (hardeningStrength * 0.5);
      const stretchFactor = (1 + ((1 - beta) * 0.3)) * tighteningFactor;

      positions[i] = originalPositions[i] * stretchFactor + wave;
      positions[i + 1] = originalPositions[i + 1] * stretchFactor + wave * 0.7;
      positions[i + 2] = originalPositions[i + 2] * hardeningFactor + wave * 0.5;
    }

    lineRef.current.geometry.attributes.position.needsUpdate = true;

    const rotationSpeed = 0.1 + tension * 0.2;
    lineRef.current.rotation.z = time * rotationSpeed;
    lineRef.current.rotation.y = Math.sin(time * 0.5) * 0.2;

    if (bloomRef.current) {
      const bloomScale = isGoldBloom
        ? 1.5 + Math.sin(time * 2) * 0.5
        : 0.1;
      bloomRef.current.scale.setScalar(bloomScale);

      const material = bloomRef.current.material as THREE.MeshBasicMaterial;
      material.opacity = isGoldBloom
        ? 0.15 + Math.sin(time * 2) * 0.1
        : 0;
    }
  });

  const color = useMemo(() => {
    if (isGoldBloom) {
      return new THREE.Color('#FFD700');
    }
    const hue = beta * 180;
    return new THREE.Color().setHSL(hue / 360 + 0.5, 0.8, 0.6);
  }, [beta, isGoldBloom]);

  return (
    <group>
      <mesh ref={bloomRef} position={[0, 0, 0]}>
        <sphereGeometry args={[1, 32, 32]} />
        <meshBasicMaterial
          color="#FFD700"
          transparent
          opacity={0}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      <line ref={lineRef as any}>
        <bufferGeometry attach="geometry" {...geometry} />
        <lineBasicMaterial
          attach="material"
          color={color}
          linewidth={isGoldBloom ? 3 : 2}
          transparent
          opacity={isGoldBloom ? 1 : 0.8}
        />
      </line>

      {isGoldBloom && (
        <pointLight
          position={[0, 0, 0]}
          intensity={2}
          color="#FFD700"
          distance={5}
        />
      )}
    </group>
  );
};
