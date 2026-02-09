import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface ParticleSystemProps {
  scatterIntensity: number;
  systemEnergy: number;
  isFlashing: boolean;
}

const NUM_PARTICLES = 3000;

function generateSpherePositions(count: number): Float32Array {
  const positions = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const phi = Math.acos(2 * Math.random() - 1);
    const theta = Math.random() * Math.PI * 2;

    const layerRandom = Math.random();
    let radius: number;
    if (layerRandom < 0.6) {
      radius = 0.3 + Math.random() * 0.15;
    } else if (layerRandom < 0.85) {
      radius = 0.5 + Math.random() * 0.2;
    } else {
      radius = 0.75 + Math.random() * 0.25;
    }

    positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta) + 1.6;
    positions[i * 3 + 2] = radius * Math.cos(phi);
  }

  return positions;
}

function generateBaseColors(count: number): Float32Array {
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    colors[i * 3] = 0.2 + Math.random() * 0.15;
    colors[i * 3 + 1] = 0.4 + Math.random() * 0.2;
    colors[i * 3 + 2] = 0.8 + Math.random() * 0.2;
  }

  return colors;
}

export function ParticleSystem({ scatterIntensity, systemEnergy, isFlashing }: ParticleSystemProps) {
  const pointsRef = useRef<THREE.Points>(null);
  const smoothedScatter = useRef(scatterIntensity);
  const smoothedEnergy = useRef(systemEnergy);

  const { basePositions, baseColors, currentPositions, currentColors } = useMemo(() => {
    const basePos = generateSpherePositions(NUM_PARTICLES);
    const baseCol = generateBaseColors(NUM_PARTICLES);
    return {
      basePositions: basePos,
      baseColors: baseCol,
      currentPositions: new Float32Array(basePos),
      currentColors: new Float32Array(baseCol),
    };
  }, []);

  useFrame((state) => {
    if (!pointsRef.current) return;

    const time = state.clock.elapsedTime;
    const geometry = pointsRef.current.geometry;
    const posAttr = geometry.attributes.position;
    const colAttr = geometry.attributes.color;
    const posArr = (posAttr as any).array as Float32Array;
    const colArr = (colAttr as any).array as Float32Array;

    smoothedScatter.current += (scatterIntensity - smoothedScatter.current) * 0.05;
    smoothedEnergy.current += (systemEnergy - smoothedEnergy.current) * 0.05;

    const scatter = smoothedScatter.current;
    const energy = smoothedEnergy.current;
    const flashBoost = isFlashing ? 0.5 : 0;

    const chaosMultiplier = scatter * 0.5;
    const rotationSpeed = 0.3 + energy * 0.5;

    for (let i = 0; i < NUM_PARTICLES; i++) {
      const i3 = i * 3;

      const breathe = Math.sin(time * 0.5 + i * 0.01) * 0.02;
      const expansion = 1 + scatter * 0.4;

      const particleAngle = time * rotationSpeed + (i / NUM_PARTICLES) * Math.PI * 2;
      const chaosX = Math.sin(time * 2 + i * 0.1) * chaosMultiplier * 0.05;
      const chaosY = Math.cos(time * 1.7 + i * 0.15) * chaosMultiplier * 0.03;
      const chaosZ = Math.sin(time * 2.3 + i * 0.08) * chaosMultiplier * 0.05;

      const baseX = basePositions[i3];
      const baseZ = basePositions[i3 + 2];
      const rotatedX = baseX * Math.cos(particleAngle * 0.1) - baseZ * Math.sin(particleAngle * 0.1);
      const rotatedZ = baseX * Math.sin(particleAngle * 0.1) + baseZ * Math.cos(particleAngle * 0.1);

      const targetX = rotatedX * expansion + chaosX;
      const targetY = basePositions[i3 + 1] * expansion + breathe + chaosY;
      const targetZ = rotatedZ * expansion + chaosZ;

      posArr[i3] += (targetX - posArr[i3]) * 0.08;
      posArr[i3 + 1] += (targetY - posArr[i3 + 1]) * 0.08;
      posArr[i3 + 2] += (targetZ - posArr[i3 + 2]) * 0.08;

      const stressR = scatter * 0.5;
      const calmG = energy * 0.3;

      const targetR = Math.min(1, baseColors[i3] + flashBoost * 0.4 + stressR);
      const targetG = Math.min(1, baseColors[i3 + 1] + flashBoost * 0.3 + calmG - scatter * 0.2);
      const targetB = Math.min(1, baseColors[i3 + 2] + flashBoost * 0.5 - stressR * 0.3 + energy * 0.2);

      colArr[i3] += (targetR - colArr[i3]) * 0.1;
      colArr[i3 + 1] += (targetG - colArr[i3 + 1]) * 0.1;
      colArr[i3 + 2] += (targetB - colArr[i3 + 2]) * 0.1;
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={NUM_PARTICLES}
          array={currentPositions}
          itemSize={3}
        />
        <bufferAttribute
          attach="attributes-color"
          count={NUM_PARTICLES}
          array={currentColors}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.015}
        vertexColors
        transparent
        opacity={0.9}
        sizeAttenuation
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </points>
  );
}
