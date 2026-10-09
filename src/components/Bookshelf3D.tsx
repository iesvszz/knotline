// Custom 3D bookshelf built with React Three Fiber — AshenPress-inspired.
// Lazy-loaded from Experience.tsx (SSR-safe). Requires Suspense wrapper.
//
// Layout: books are cover-out, standing upright on wooden shelf planks.
// Hover: book lifts and rotates −Y to reveal spine.
// Click: fires onPick with a synthetic DOMRect for the focus animation.

import { Canvas, useFrame, useLoader, useThree } from "@react-three/fiber";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import type { Publication } from "@/lib/publications";

// ─── Book cover dimensions (Three.js units) ──────────────────────────────
const BW = 0.9;        // cover width  (X-axis)
const BH = 1.27;       // cover height (Y-axis, A4 ratio ≈ BW × 1.414)
const BD = 0.155;      // spine depth  (Z-axis = book thickness)
const BGAP = 0.09;     // horizontal gap between books
const N_ROW = 5;       // max books per shelf row
const ROW_STEP = 2.55; // Y distance between row centres

// ─── Spine colour palette ────────────────────────────────────────────────
const SPINE_PALETTE = [
  "#1a2a4a", "#0e3a2a", "#2a1a0e",
  "#2a0e1a", "#0e1a3a", "#1a2e2a",
  "#2a2a10", "#1c0e30",
] as const;

// ─── Texture factories ───────────────────────────────────────────────────

function buildSpineTex(title: string, color: string): THREE.CanvasTexture {
  const W = 128, H = 512;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;

  // Colour-derived gradient
  const ri = parseInt(color.slice(1, 3), 16);
  const gi = parseInt(color.slice(3, 5), 16);
  const bi = parseInt(color.slice(5, 7), 16);
  const clamp = (v: number) => Math.min(255, Math.max(0, v));
  const lighter = `rgb(${clamp(ri + 32)},${clamp(gi + 32)},${clamp(bi + 28)})`;
  const darker  = `rgb(${clamp(ri - 22)},${clamp(gi - 22)},${clamp(bi - 20)})`;
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, darker);
  g.addColorStop(0.45, lighter);
  g.addColorStop(1, darker);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Decorative border lines
  ctx.fillStyle = "rgba(255,255,255,0.20)";
  ctx.fillRect(0, 0, W, 2);
  ctx.fillRect(0, H - 2, W, 2);
  ctx.fillRect(10, 0, 1.5, H);

  // "KNOTLINE" rotated near top
  ctx.save();
  ctx.translate(W / 2, 78);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = "rgba(255,255,255,0.40)";
  ctx.font = "600 10px Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("KNOTLINE", 0, 0);
  ctx.restore();

  // Publication title rotated near bottom
  const label = title.length > 22 ? title.slice(0, 22) + "…" : title;
  ctx.save();
  ctx.translate(W / 2, H - 52);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = "bold 14px Arial, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(label, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPageEdgeTex(): THREE.CanvasTexture {
  const W = 32, H = 512;
  const c = document.createElement("canvas");
  c.width = W; c.height = H;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#f0e8d4";
  ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 2 + Math.floor(Math.random() * 3)) {
    ctx.fillStyle = `rgba(0,0,0,${(0.012 + Math.random() * 0.03).toFixed(3)})`;
    ctx.fillRect(1, y, W - 2, 1);
  }
  return new THREE.CanvasTexture(c);
}

// ─── Shared geometry (one BoxGeometry for all books) ────────────────────
// Face order: +x, −x, +y, −y, +z (COVER), −z (back)
const BOOK_GEO = new THREE.BoxGeometry(BW, BH, BD);

// ─── Book3D ──────────────────────────────────────────────────────────────

interface Book3DProps {
  pub: Publication;
  posX: number;
  spineColor: string;
  onClick: () => void;
  hidden?: boolean;
}

function Book3D({ pub, posX, spineColor, onClick, hidden }: Book3DProps) {
  const groupRef = useRef<THREE.Group>(null!);
  const [hovered, setHovered] = useState(false);

  const coverTex = useLoader(THREE.TextureLoader, pub.cover);
  const spineTex = useMemo(() => buildSpineTex(pub.title, spineColor), [pub.title, spineColor]);
  const pageTex  = useMemo(() => buildPageEdgeTex(), []);

  // Material array — BoxGeometry face order: +x, −x, +y, −y, +z, −z
  // We keep cover on +z (facing camera). Spine on +x (revealed on −Y rotation hover).
  const mats = useMemo(() => {
    if (coverTex) coverTex.colorSpace = THREE.SRGBColorSpace;
    return [
      new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.72, metalness: 0.05 }),   // +x spine
      new THREE.MeshStandardMaterial({ map: pageTex,  roughness: 0.96 }),                    // −x page edge
      new THREE.MeshStandardMaterial({ map: pageTex,  roughness: 0.96 }),                    // +y top
      new THREE.MeshStandardMaterial({ color: "#c8c0a8", roughness: 1.0 }),                  // −y bottom
      new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.58, metalness: 0.06,
        emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0 }),                        // +z COVER
      new THREE.MeshStandardMaterial({ color: "#c0b89a", roughness: 0.92 }),                 // −z back
    ];
  }, [coverTex, spineTex, pageTex]);

  useFrame((_, dt) => {
    if (!groupRef.current) return;
    const k = 1 - Math.exp(-dt * 10);
    // Lift, push forward, slight Y-rotation to peek spine on hover
    groupRef.current.position.y += ((hovered ? 0.34 : 0) - groupRef.current.position.y) * k;
    groupRef.current.position.z += ((hovered ? 0.32 : 0) - groupRef.current.position.z) * k;
    groupRef.current.rotation.y += ((hovered ? -0.26 : 0) - groupRef.current.rotation.y) * k;
    // Subtle emissive glow on hover
    const coverMat = mats[4] as THREE.MeshStandardMaterial;
    coverMat.emissiveIntensity += ((hovered ? 0.07 : 0) - coverMat.emissiveIntensity) * k;
  });

  if (hidden) return null;

  return (
    <group
      ref={groupRef}
      position={[posX, 0, 0]}
      onPointerEnter={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerLeave={(e) => {
        e.stopPropagation();
        setHovered(false);
        document.body.style.cursor = "";
      }}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      <mesh geometry={BOOK_GEO} material={mats} castShadow receiveShadow />
    </group>
  );
}

// ─── ShelfRow ─────────────────────────────────────────────────────────────

function ShelfRow({
  pubs,
  rowY,
  onPick,
  hiddenSlug,
  paletteOffset,
}: {
  pubs: Publication[];
  rowY: number;
  onPick: (pub: Publication) => void;
  hiddenSlug?: string;
  paletteOffset: number;
}) {
  const n = pubs.length;
  const totalW = n * BW + Math.max(0, n - 1) * BGAP;
  const startX = -totalW / 2 + BW / 2;
  const shelfW = totalW + 1.8;

  return (
    <group position={[0, rowY, 0]}>
      {/* Back panel — dark oak */}
      <mesh position={[0, 0.06, -BD / 2 - 0.52]} receiveShadow>
        <boxGeometry args={[shelfW, BH + 0.64, 0.055]} />
        <meshStandardMaterial color="#0e0a06" roughness={0.97} />
      </mesh>

      {/* Shelf plank — warm oak */}
      <mesh position={[0, -BH / 2 - 0.054, -0.26]} receiveShadow castShadow>
        <boxGeometry args={[shelfW, 0.10, BD + 1.18]} />
        <meshStandardMaterial color="#7a5028" roughness={0.78} metalness={0.03} />
      </mesh>

      {/* Front lip */}
      <mesh position={[0, -BH / 2 - 0.048, BD / 2 + 0.58]}>
        <boxGeometry args={[shelfW, 0.12, 0.092]} />
        <meshStandardMaterial color="#5c3818" roughness={0.88} />
      </mesh>

      {/* Warm per-row lamp */}
      <pointLight
        position={[0, BH / 2 + 1.7, 1.1]}
        color="#ffc86a"
        intensity={5.5}
        distance={8}
        decay={2}
      />

      {/* Books */}
      {pubs.map((pub, i) => (
        <Book3D
          key={pub.slug}
          pub={pub}
          posX={startX + i * (BW + BGAP)}
          spineColor={SPINE_PALETTE[(paletteOffset + i) % SPINE_PALETTE.length]!}
          onClick={() => onPick(pub)}
          hidden={pub.slug === hiddenSlug}
        />
      ))}
    </group>
  );
}

// ─── Camera Rig ──────────────────────────────────────────────────────────

function CameraRig({ rowCount }: { rowCount: number }) {
  const { camera } = useThree();
  const tY = useRef(0);
  const tZ = useRef(9);

  useEffect(() => {
    tY.current = ((rowCount - 1) * ROW_STEP) / 2;
    tZ.current = rowCount <= 1 ? 8.5 : rowCount <= 2 ? 10.5 : 13;
  }, [rowCount]);

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-dt * 2.5);
    camera.position.y += (tY.current - camera.position.y) * k;
    camera.position.z += (tZ.current - camera.position.z) * k;
    camera.lookAt(0, tY.current, 0);
  });

  return null;
}

// ─── Public export ───────────────────────────────────────────────────────

export function Bookshelf3D({
  pubs,
  onPick,
  hiddenSlug,
}: {
  pubs: Publication[];
  onPick: (pub: Publication, rect: DOMRect) => void;
  hiddenSlug?: string;
}) {
  const rows: Publication[][] = [];
  for (let i = 0; i < pubs.length; i += N_ROW) rows.push(pubs.slice(i, i + N_ROW));

  const handlePick = useCallback(
    (pub: Publication) => {
      onPick(
        pub,
        new DOMRect(window.innerWidth / 2 - 96, window.innerHeight / 2 - 136, 192, 272),
      );
    },
    [onPick],
  );

  const canvasH = Math.max(520, rows.length * 340);

  return (
    <div style={{ height: canvasH, minHeight: 520 }} className="w-full">
      <Canvas
        shadows
        dpr={[1, 1.5]}
        camera={{ position: [0, 0, 9], fov: 38 }}
        gl={{
          antialias: true,
          alpha: false,
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.18,
        }}
      >
        <color attach="background" args={["#09090c"]} />
        <ambientLight color="#c8b490" intensity={0.28} />
        <directionalLight
          position={[5, 9, 7]}
          intensity={1.25}
          color="#e8dcc8"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-bias={-0.001}
        />
        <directionalLight position={[-4, 3, 5]} intensity={0.22} color="#9ab4cc" />

        <Suspense fallback={null}>
          <CameraRig rowCount={rows.length} />
          {rows.map((row, ri) => (
            <ShelfRow
              key={ri}
              pubs={row}
              rowY={(rows.length - 1 - ri) * ROW_STEP}
              onPick={handlePick}
              hiddenSlug={hiddenSlug}
              paletteOffset={ri * N_ROW}
            />
          ))}
        </Suspense>
      </Canvas>
    </div>
  );
}
