import { Suspense, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import { EffectComposer, Bloom, ChromaticAberration, Vignette } from '@react-three/postprocessing';
import { BlendFunction } from 'postprocessing';
import * as THREE from 'three';
import { ParticleSystem } from './ParticleSystem';
import { OrbitalOrbs } from './OrbitalOrbs';
import type { MarketState } from '../../types/market';

interface NanoSceneProps {
  marketState: MarketState;
}

function CameraController({ isFlashing }: { isFlashing: boolean }) {
  const controlsRef = useRef<any>(null);

  useFrame((state) => {
    if (controlsRef.current) {
      const shake = isFlashing ? Math.sin(state.clock.elapsedTime * 30) * 0.01 : 0;
      state.camera.position.x += shake;
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enablePan={false}
      enableZoom={true}
      minDistance={2}
      maxDistance={8}
      autoRotate
      autoRotateSpeed={0.3}
      target={[0, 1.6, 0]}
    />
  );
}

function AmbientEffects() {
  const haloRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (haloRef.current) {
      haloRef.current.rotation.z = state.clock.elapsedTime * 0.1;
      const scale = 1.5 + Math.sin(state.clock.elapsedTime * 0.5) * 0.1;
      haloRef.current.scale.setScalar(scale);
    }
  });

  return (
    <>
      <mesh ref={haloRef} position={[0, 1.6, -0.5]} rotation={[0, 0, 0]}>
        <ringGeometry args={[0.8, 1.2, 64]} />
        <meshBasicMaterial
          color={new THREE.Color(0.1, 0.3, 0.6)}
          transparent
          opacity={0.1}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>

      <ambientLight intensity={0.15} />
      <directionalLight position={[5, 5, 5]} intensity={0.3} color="#ffffff" />
      <pointLight position={[0, 3, 0]} intensity={0.5} color="#4488ff" distance={5} />
    </>
  );
}

function SceneContent({ marketState }: { marketState: MarketState }) {
  const { prediction, isConverging, isFlashing } = marketState;

  return (
    <>
      <Stars radius={100} depth={50} count={3000} factor={4} fade speed={0.5} />
      <fog attach="fog" args={['#000011', 5, 25]} />
      <AmbientEffects />
      <ParticleSystem
        scatterIntensity={prediction.scatterIntensity}
        systemEnergy={prediction.systemEnergy}
        isFlashing={isFlashing}
      />
      <OrbitalOrbs
        prediction={prediction}
        isConverging={isConverging}
        isFlashing={isFlashing}
      />
      <CameraController isFlashing={isFlashing} />
    </>
  );
}

export function NanoScene({ marketState }: NanoSceneProps) {
  return (
    <div className="absolute inset-0 w-full h-full">
      <Canvas
        camera={{ position: [0, 2, 4], fov: 50 }}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        }}
        dpr={[1, 2]}
      >
        <color attach="background" args={['#000008']} />
        <Suspense fallback={null}>
          <SceneContent marketState={marketState} />
          <EffectComposer>
            <Bloom
              intensity={marketState.isFlashing ? 2.5 : 1.2}
              luminanceThreshold={0.2}
              luminanceSmoothing={0.9}
              mipmapBlur
            />
            <ChromaticAberration
              {...({
                blendFunction: BlendFunction.NORMAL,
                offset: new THREE.Vector2(marketState.isFlashing ? 0.003 : 0.001, marketState.isFlashing ? 0.003 : 0.001)
              } as any)}
            />
            <Vignette
              offset={0.3}
              darkness={0.6}
              blendFunction={BlendFunction.NORMAL}
            />
          </EffectComposer>
        </Suspense>
      </Canvas>
    </div>
  );
}
