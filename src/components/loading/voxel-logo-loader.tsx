"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const CYCLE_DURATION = 6.0; // seconds

type InteriorType = "code" | "repo" | "dependency" | "analysis" | "data";

type VoxelSpec = {
  id: string;
  interior: InteriorType;
  size: [number, number, number];
  initialPos: [number, number, number];
  finalPos: [number, number, number];
  initialRot: [number, number, number];
  finalRot: [number, number, number];
  color: number;
  emissive: number;
  emissiveIntensity: number;
  shellOpacity: number;
  edgeColor: number;
  edgeOpacity: number;
  assembleStart: number;
  assembleDuration: number;
  disassembleStart: number;
  disassembleDuration: number;
  phase: number;
  floatAmp: number;
  rotTurns: [number, number, number];
};

const U = 0.44;
const G = 0.026;
const OY = 1.24;
const span = (k: number): number => k * U - G;
const cx = (start: number, k: number): number => (start + (k - 1) / 2 - 1.5) * U;
const cy = (start: number, k: number): number => OY + (start + (k - 1) / 2 - 1.5) * U;
const cz = (start: number, k: number): number => (start + (k - 1) / 2 - 1.5) * U;

const VOXEL_SPECS: VoxelSpec[] = [
  {
    id: "top-right-back-a",
    interior: "code",
    size: [span(2), span(1), span(2)],
    initialPos: [1.65, 2.55, -1.35],
    finalPos: [cx(2, 2), cy(3, 1), cz(0, 2)],
    initialRot: [0.15, 0.35, -0.18],
    finalRot: [0, 0, 0],
    color: 0x1e293b,
    emissive: 0x0f172a,
    emissiveIntensity: 0.25,
    shellOpacity: 0.38,
    edgeColor: 0x64748b,
    edgeOpacity: 0.55,
    assembleStart: 0.0,
    assembleDuration: 1.1,
    disassembleStart: 4.52,
    disassembleDuration: 1.44,
    phase: 0.2,
    floatAmp: 0.09,
    rotTurns: [0.25, 0.5, -0.25],
  },
  {
    id: "top-right-back-b",
    interior: "repo",
    size: [span(2), span(1), span(2)],
    initialPos: [2.05, 1.85, -1.55],
    finalPos: [cx(2, 2), cy(2, 1), cz(0, 2)],
    initialRot: [-0.18, 0.28, 0.14],
    finalRot: [0, 0, 0],
    color: 0x1a2234,
    emissive: 0x0f172a,
    emissiveIntensity: 0.22,
    shellOpacity: 0.38,
    edgeColor: 0x526075,
    edgeOpacity: 0.5,
    assembleStart: 0.08,
    assembleDuration: 1.12,
    disassembleStart: 4.56,
    disassembleDuration: 1.42,
    phase: 0.9,
    floatAmp: 0.08,
    rotTurns: [-0.25, 0.5, 0.25],
  },
  {
    id: "low-right-back-a",
    interior: "dependency",
    size: [span(2), span(1), span(2)],
    initialPos: [2.15, 0.85, -1.4],
    finalPos: [cx(2, 2), cy(1, 1), cz(0, 2)],
    initialRot: [0.2, -0.32, 0.16],
    finalRot: [0, 0, 0],
    color: 0x161e2e,
    emissive: 0x0a0f1c,
    emissiveIntensity: 0.2,
    shellOpacity: 0.4,
    edgeColor: 0x475569,
    edgeOpacity: 0.48,
    assembleStart: 0.14,
    assembleDuration: 1.15,
    disassembleStart: 4.54,
    disassembleDuration: 1.44,
    phase: 1.5,
    floatAmp: 0.07,
    rotTurns: [0.25, -0.5, 0.25],
  },
  {
    id: "low-right-back-b",
    interior: "data",
    size: [span(2), span(1), span(2)],
    initialPos: [1.85, 0.32, -1.25],
    finalPos: [cx(2, 2), cy(0, 1), cz(0, 2)],
    initialRot: [-0.14, -0.4, 0.22],
    finalRot: [0, 0, 0],
    color: 0x111724,
    emissive: 0x090d16,
    emissiveIntensity: 0.2,
    shellOpacity: 0.42,
    edgeColor: 0x3b4454,
    edgeOpacity: 0.45,
    assembleStart: 0.18,
    assembleDuration: 1.12,
    disassembleStart: 4.58,
    disassembleDuration: 1.4,
    phase: 2.1,
    floatAmp: 0.06,
    rotTurns: [-0.25, -0.5, 0.25],
  },
  {
    id: "core-blue-lower",
    interior: "dependency",
    size: [span(1), span(2), span(2)],
    initialPos: [-1.85, 0.42, -1.65],
    finalPos: [cx(1, 1), cy(0, 2), cz(0, 2)],
    initialRot: [-0.25, 0.42, 0.2],
    finalRot: [0, 0, 0],
    color: 0x2563eb,
    emissive: 0x1d4ed8,
    emissiveIntensity: 0.55,
    shellOpacity: 0.44,
    edgeColor: 0x93c5fd,
    edgeOpacity: 0.72,
    assembleStart: 0.12,
    assembleDuration: 1.18,
    disassembleStart: 4.55,
    disassembleDuration: 1.42,
    phase: 2.7,
    floatAmp: 0.1,
    rotTurns: [-0.5, 0.5, 0.25],
  },
  {
    id: "core-top-bridge",
    interior: "analysis",
    size: [span(1), span(2), span(2)],
    initialPos: [-0.95, 2.85, -1.7],
    finalPos: [cx(1, 1), cy(2, 2), cz(0, 2)],
    initialRot: [0.22, 0.35, -0.2],
    finalRot: [0, 0, 0],
    color: 0x1f2a3d,
    emissive: 0x0f172a,
    emissiveIntensity: 0.25,
    shellOpacity: 0.38,
    edgeColor: 0x64748b,
    edgeOpacity: 0.55,
    assembleStart: 0.28,
    assembleDuration: 1.2,
    disassembleStart: 4.6,
    disassembleDuration: 1.38,
    phase: 3.3,
    floatAmp: 0.09,
    rotTurns: [0.25, 0.5, -0.25],
  },
  {
    id: "mid-right-upper",
    interior: "analysis",
    size: [span(2), span(2), span(1)],
    initialPos: [2.45, 2.2, 0.65],
    finalPos: [cx(2, 2), cy(2, 2), cz(2, 1)],
    initialRot: [-0.16, -0.38, 0.18],
    finalRot: [0, 0, 0],
    color: 0x1c2536,
    emissive: 0x0f172a,
    emissiveIntensity: 0.22,
    shellOpacity: 0.38,
    edgeColor: 0x526075,
    edgeOpacity: 0.52,
    assembleStart: 0.36,
    assembleDuration: 1.22,
    disassembleStart: 4.58,
    disassembleDuration: 1.4,
    phase: 3.9,
    floatAmp: 0.08,
    rotTurns: [-0.25, -0.5, 0.25],
  },
  {
    id: "mid-right-lower",
    interior: "code",
    size: [span(2), span(1), span(1)],
    initialPos: [2.35, 1.05, 1.25],
    finalPos: [cx(2, 2), cy(1, 1), cz(2, 1)],
    initialRot: [0.18, -0.3, -0.16],
    finalRot: [0, 0, 0],
    color: 0x161d2b,
    emissive: 0x0a0f1c,
    emissiveIntensity: 0.2,
    shellOpacity: 0.4,
    edgeColor: 0x475569,
    edgeOpacity: 0.48,
    assembleStart: 0.45,
    assembleDuration: 1.18,
    disassembleStart: 4.62,
    disassembleDuration: 1.36,
    phase: 4.4,
    floatAmp: 0.07,
    rotTurns: [0.25, -0.25, -0.25],
  },
  {
    id: "mid-base-slab",
    interior: "repo",
    size: [span(2), span(1), span(1)],
    initialPos: [1.95, 0.36, 1.75],
    finalPos: [cx(2, 2), cy(0, 1), cz(2, 1)],
    initialRot: [0.15, 0.32, -0.14],
    finalRot: [0, 0, 0],
    color: 0x121824,
    emissive: 0x090d16,
    emissiveIntensity: 0.2,
    shellOpacity: 0.42,
    edgeColor: 0x3b4454,
    edgeOpacity: 0.45,
    assembleStart: 0.3,
    assembleDuration: 1.15,
    disassembleStart: 4.64,
    disassembleDuration: 1.34,
    phase: 5.0,
    floatAmp: 0.06,
    rotTurns: [0.25, 0.5, -0.25],
  },
  {
    id: "mid-center-base",
    interior: "data",
    size: [span(1), span(1), span(1)],
    initialPos: [0.35, 0.32, 2.25],
    finalPos: [cx(1, 1), cy(0, 1), cz(2, 1)],
    initialRot: [-0.2, 0.25, 0.18],
    finalRot: [0, 0, 0],
    color: 0x131926,
    emissive: 0x090d16,
    emissiveIntensity: 0.2,
    shellOpacity: 0.42,
    edgeColor: 0x3b4454,
    edgeOpacity: 0.45,
    assembleStart: 0.42,
    assembleDuration: 1.1,
    disassembleStart: 4.66,
    disassembleDuration: 1.32,
    phase: 5.6,
    floatAmp: 0.06,
    rotTurns: [-0.25, 0.5, 0.25],
  },
  {
    id: "center-spine-top",
    interior: "code",
    size: [span(1), span(2), span(2)],
    initialPos: [0.25, 3.05, 1.65],
    finalPos: [cx(1, 1), cy(2, 2), cz(2, 2)],
    initialRot: [-0.22, -0.28, 0.2],
    finalRot: [0, 0, 0],
    color: 0x161d2c,
    emissive: 0x0a0f1c,
    emissiveIntensity: 0.25,
    shellOpacity: 0.38,
    edgeColor: 0x64748b,
    edgeOpacity: 0.58,
    assembleStart: 0.62,
    assembleDuration: 1.25,
    disassembleStart: 4.62,
    disassembleDuration: 1.36,
    phase: 0.5,
    floatAmp: 0.08,
    rotTurns: [-0.25, -0.5, 0.25],
  },
  {
    id: "center-spine-mid",
    interior: "dependency",
    size: [span(1), span(1), span(2)],
    initialPos: [-0.35, 1.55, 2.45],
    finalPos: [cx(1, 1), cy(1, 1), cz(2, 2)],
    initialRot: [0.18, -0.32, 0.16],
    finalRot: [0, 0, 0],
    color: 0x141a28,
    emissive: 0x0a0f1c,
    emissiveIntensity: 0.22,
    shellOpacity: 0.4,
    edgeColor: 0x64748b,
    edgeOpacity: 0.55,
    assembleStart: 0.75,
    assembleDuration: 1.2,
    disassembleStart: 4.65,
    disassembleDuration: 1.33,
    phase: 1.2,
    floatAmp: 0.07,
    rotTurns: [0.25, -0.5, 0.25],
  },
  {
    id: "right-pillar-upper",
    interior: "repo",
    size: [span(2), span(2), span(1)],
    initialPos: [2.4, 2.35, 2.05],
    finalPos: [cx(2, 2), cy(2, 2), cz(3, 1)],
    initialRot: [0.15, 0.42, -0.18],
    finalRot: [0, 0, 0],
    color: 0x121826,
    emissive: 0x090d16,
    emissiveIntensity: 0.22,
    shellOpacity: 0.42,
    edgeColor: 0x475569,
    edgeOpacity: 0.55,
    assembleStart: 0.72,
    assembleDuration: 1.28,
    disassembleStart: 4.6,
    disassembleDuration: 1.38,
    phase: 1.9,
    floatAmp: 0.08,
    rotTurns: [0.25, 0.5, -0.25],
  },
  {
    id: "right-pillar-lower",
    interior: "analysis",
    size: [span(2), span(1), span(1)],
    initialPos: [2.55, 1.05, 2.2],
    finalPos: [cx(2, 2), cy(1, 1), cz(3, 1)],
    initialRot: [-0.14, 0.36, 0.18],
    finalRot: [0, 0, 0],
    color: 0x101622,
    emissive: 0x090d16,
    emissiveIntensity: 0.2,
    shellOpacity: 0.44,
    edgeColor: 0x475569,
    edgeOpacity: 0.52,
    assembleStart: 0.85,
    assembleDuration: 1.2,
    disassembleStart: 4.64,
    disassembleDuration: 1.34,
    phase: 2.5,
    floatAmp: 0.07,
    rotTurns: [-0.25, 0.5, 0.25],
  },
  {
    id: "bottom-foot-spacer",
    interior: "data",
    size: [span(1), span(1), span(1)],
    initialPos: [1.55, 0.34, 2.55],
    finalPos: [cx(2, 1), cy(0, 1), cz(3, 1)],
    initialRot: [0.2, -0.3, 0.16],
    finalRot: [0, 0, 0],
    color: 0x0e131e,
    emissive: 0x070a12,
    emissiveIntensity: 0.18,
    shellOpacity: 0.44,
    edgeColor: 0x334155,
    edgeOpacity: 0.42,
    assembleStart: 0.9,
    assembleDuration: 1.1,
    disassembleStart: 4.68,
    disassembleDuration: 1.3,
    phase: 3.1,
    floatAmp: 0.06,
    rotTurns: [0.25, -0.5, 0.25],
  },
  {
    id: "front-left-lower",
    interior: "code",
    size: [span(1), span(2), span(2)],
    initialPos: [-2.15, 0.55, 2.15],
    finalPos: [cx(0, 1), cy(0, 2), cz(2, 2)],
    initialRot: [-0.18, -0.38, 0.16],
    finalRot: [0, 0, 0],
    color: 0x131928,
    emissive: 0x090d16,
    emissiveIntensity: 0.22,
    shellOpacity: 0.4,
    edgeColor: 0x64748b,
    edgeOpacity: 0.58,
    assembleStart: 0.88,
    assembleDuration: 1.22,
    disassembleStart: 4.66,
    disassembleDuration: 1.32,
    phase: 3.7,
    floatAmp: 0.08,
    rotTurns: [-0.25, -0.5, 0.25],
  },
  {
    id: "front-left-upper",
    interior: "dependency",
    size: [span(1), span(2), span(1)],
    initialPos: [-1.85, 2.45, 2.35],
    finalPos: [cx(0, 1), cy(2, 2), cz(3, 1)],
    initialRot: [0.18, -0.36, 0.2],
    finalRot: [0, 0, 0],
    color: 0x161e30,
    emissive: 0x0a0f1c,
    emissiveIntensity: 0.24,
    shellOpacity: 0.38,
    edgeColor: 0x94a3b8,
    edgeOpacity: 0.62,
    assembleStart: 1.05,
    assembleDuration: 1.18,
    disassembleStart: 4.7,
    disassembleDuration: 1.28,
    phase: 4.3,
    floatAmp: 0.09,
    rotTurns: [0.25, -0.5, 0.25],
  },
  {
    id: "left-electric-blue",
    interior: "analysis",
    size: [span(1), span(2), span(2)],
    initialPos: [-2.65, 2.35, -0.65],
    finalPos: [cx(0, 1), cy(2, 2), cz(0, 2)],
    initialRot: [0.22, -0.38, 0.24],
    finalRot: [0, 0, 0],
    color: 0x60a5fa,
    emissive: 0x3b82f6,
    emissiveIntensity: 0.55,
    shellOpacity: 0.45,
    edgeColor: 0xdbeafe,
    edgeOpacity: 0.78,
    assembleStart: 1.25,
    assembleDuration: 1.25,
    disassembleStart: 4.72,
    disassembleDuration: 1.26,
    phase: 4.8,
    floatAmp: 0.1,
    rotTurns: [0.5, -0.5, 0.25],
  },
  {
    id: "left-top-cap-blue",
    interior: "data",
    size: [span(1), span(1), span(1)],
    initialPos: [-2.15, 2.95, 0.75],
    finalPos: [cx(0, 1), cy(3, 1), cz(2, 1)],
    initialRot: [0.25, 0.3, -0.2],
    finalRot: [0, 0, 0],
    color: 0x3b82f6,
    emissive: 0x2563eb,
    emissiveIntensity: 0.52,
    shellOpacity: 0.48,
    edgeColor: 0xbfdbfe,
    edgeOpacity: 0.75,
    assembleStart: 1.45,
    assembleDuration: 1.15,
    disassembleStart: 4.74,
    disassembleDuration: 1.24,
    phase: 5.4,
    floatAmp: 0.09,
    rotTurns: [0.5, 0.5, -0.25],
  },
  {
    id: "left-ice-white",
    interior: "code",
    size: [span(1), span(2), span(2)],
    initialPos: [-2.55, 0.68, -1.45],
    finalPos: [cx(0, 1), cy(0, 2), cz(0, 2)],
    initialRot: [-0.2, 0.38, -0.16],
    finalRot: [0, 0, 0],
    color: 0xdbeafe,
    emissive: 0x93c5fd,
    emissiveIntensity: 0.52,
    shellOpacity: 0.48,
    edgeColor: 0xffffff,
    edgeOpacity: 0.85,
    assembleStart: 1.55,
    assembleDuration: 1.2,
    disassembleStart: 4.76,
    disassembleDuration: 1.22,
    phase: 0.7,
    floatAmp: 0.09,
    rotTurns: [-0.25, 0.5, -0.25],
  },
  {
    id: "left-mid-step",
    interior: "repo",
    size: [span(1), span(1), span(1)],
    initialPos: [-2.35, 1.65, 1.05],
    finalPos: [cx(0, 1), cy(2, 1), cz(2, 1)],
    initialRot: [0.28, -0.25, 0.2],
    finalRot: [0, 0, 0],
    color: 0x93c5fd,
    emissive: 0x3b82f6,
    emissiveIntensity: 0.48,
    shellOpacity: 0.46,
    edgeColor: 0xe0f2fe,
    edgeOpacity: 0.78,
    assembleStart: 1.72,
    assembleDuration: 1.12,
    disassembleStart: 4.75,
    disassembleDuration: 1.23,
    phase: 1.6,
    floatAmp: 0.08,
    rotTurns: [0.5, -0.25, 0.25],
  },
  {
    id: "bottom-foot-1",
    interior: "data",
    size: [span(1), span(1), span(1)],
    initialPos: [0.95, 0.32, 2.75],
    finalPos: [cx(1, 1), cy(0, 1), cz(3, 1)],
    initialRot: [0.2, 0.3, -0.22],
    finalRot: [0, 0, 0],
    color: 0xdbeafe,
    emissive: 0x60a5fa,
    emissiveIntensity: 0.55,
    shellOpacity: 0.5,
    edgeColor: 0xffffff,
    edgeOpacity: 0.82,
    assembleStart: 1.9,
    assembleDuration: 1.1,
    disassembleStart: 4.78,
    disassembleDuration: 1.2,
    phase: 2.3,
    floatAmp: 0.07,
    rotTurns: [0.25, 0.5, -0.25],
  },
  {
    id: "bottom-foot-2",
    interior: "dependency",
    size: [span(1), span(1), span(1)],
    initialPos: [2.45, 0.32, 2.55],
    finalPos: [cx(3, 1), cy(0, 1), cz(3, 1)],
    initialRot: [-0.22, -0.32, 0.2],
    finalRot: [0, 0, 0],
    color: 0x93c5fd,
    emissive: 0x3b82f6,
    emissiveIntensity: 0.5,
    shellOpacity: 0.48,
    edgeColor: 0xe0f2fe,
    edgeOpacity: 0.78,
    assembleStart: 2.05,
    assembleDuration: 1.05,
    disassembleStart: 4.8,
    disassembleDuration: 1.18,
    phase: 3.5,
    floatAmp: 0.07,
    rotTurns: [-0.25, -0.5, 0.25],
  },
];

// Adjacent cube pairs inside the assembled 4x4x4 logo for inter-cube data-flow conduits
const INTER_CUBE_LINKS: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [4, 5],
  [5, 0],
  [6, 7],
  [10, 11],
  [12, 13],
  [15, 16],
  [17, 18],
  [18, 20],
  [19, 17],
  [19, 4],
  [21, 11],
  [22, 13],
];

const PARTICLE_COUNT = 54;
type ExplosionParticleSpec = {
  origin: [number, number, number];
  dir: [number, number, number];
  curveAxis: [number, number, number];
  distance: number;
  curveAmp: number;
  scale: number;
  color: number;
  delay: number;
};

const EXPLOSION_PARTICLES: ExplosionParticleSpec[] = Array.from(
  { length: PARTICLE_COUNT },
  (_, i) => {
    const srcCube = VOXEL_SPECS[i % VOXEL_SPECS.length];
    const golden = (i * 2.3999632) % (Math.PI * 2);
    const elev = ((i % 7) - 3) * 0.2 + 0.14;
    const dx = Math.cos(golden) * Math.cos(elev);
    const dy = Math.sin(elev);
    const dz = Math.sin(golden) * Math.cos(elev);
    const palette = [0x38bdf8, 0x60a5fa, 0xa78bfa, 0xe0f2fe, 0x34d399];
    return {
      origin: srcCube.finalPos,
      dir: [dx, dy, dz],
      curveAxis: [-dz * 0.55, 0.4, dx * 0.55],
      distance: 1.45 + (i % 5) * 0.38,
      curveAmp: 0.24 + (i % 3) * 0.1,
      scale: 0.03 + (i % 4) * 0.011,
      color: palette[i % palette.length],
      delay: (i % 6) * 0.03,
    };
  },
);

const CODE_TOKENS = [
  { text: "import {}", color: "#38bdf8" },
  { text: "ts-morph", color: "#a78bfa" },
  { text: "AST", color: "#e0f2fe" },
  { text: "=>", color: "#60a5fa" },
  { text: "dagre", color: "#34d399" },
  { text: "resolve()", color: "#38bdf8" },
  { text: "type Edge", color: "#c084fc" },
  { text: "fold()", color: "#60a5fa" },
  { text: "0x8f31c0", color: "#93c5fd" },
  { text: "graph", color: "#34d399" },
  { text: "async", color: "#38bdf8" },
  { text: "explain()", color: "#a78bfa" },
] as const;

type TokenSpriteSpec = {
  text: string;
  color: string;
  origin: [number, number, number];
  dir: [number, number, number];
  curve: [number, number, number];
  distance: number;
  delay: number;
};

const TOKEN_SPRITE_SPECS: TokenSpriteSpec[] = CODE_TOKENS.map((tok, i) => {
  const srcCube = VOXEL_SPECS[(i * 2) % VOXEL_SPECS.length];
  const angle = (i / CODE_TOKENS.length) * Math.PI * 2 + 0.35;
  const elev = ((i % 4) - 1.3) * 0.24 + 0.15;
  return {
    text: tok.text,
    color: tok.color,
    origin: srcCube.finalPos,
    dir: [
      Math.cos(angle) * Math.cos(elev),
      Math.sin(elev),
      Math.sin(angle) * Math.cos(elev),
    ],
    curve: [-Math.sin(angle) * 0.38, 0.32, Math.cos(angle) * 0.38],
    distance: 1.75 + (i % 3) * 0.42,
    delay: (i % 4) * 0.035,
  };
});

function createTokenTexture(text: string, color: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = "rgba(10, 13, 20, 0.78)";
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(12, 12, 232, 40, 10);
    ctx.fill();
    ctx.stroke();

    ctx.font = "600 22px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillStyle = color;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function easeSettle(t: number) {
  const c = Math.max(0, Math.min(1, t));
  if (c < 0.82) {
    const u = c / 0.82;
    return 1 - Math.pow(1 - u, 3);
  }
  const s = (c - 0.82) / 0.18;
  return 1 + Math.sin(s * Math.PI) * 0.012 * (1 - s);
}

function easeInOutCubic(t: number) {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function easeOutCubic(t: number) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

function createFloorGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 128);
    grad.addColorStop(0, "rgba(56, 189, 248, 0.36)");
    grad.addColorStop(0.35, "rgba(37, 99, 235, 0.18)");
    grad.addColorStop(0.7, "rgba(139, 92, 246, 0.06)");
    grad.addColorStop(1, "rgba(8, 9, 13, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

type InteriorHandle = {
  group: THREE.Group;
  update: (twoPiNorm: number, activity: number) => void;
};

/**
 * Builds distinct 3D internal geometry inside each translucent cube container.
 */
function buildCubeInterior(
  spec: VoxelSpec,
  sharedGeos: {
    barGeo: THREE.BoxGeometry;
    nodeGeo: THREE.OctahedronGeometry;
    dotGeo: THREE.BoxGeometry;
  },
  disposables: Array<{ dispose: () => void }>,
): InteriorHandle {
  const group = new THREE.Group();
  const sx = spec.size[0] * 0.62;
  const sy = spec.size[1] * 0.62;
  const sz = spec.size[2] * 0.62;

  if (spec.interior === "code") {
    const colors = [0x38bdf8, 0xa78bfa, 0x34d399, 0xe0f2fe];
    const bars: Array<{ mesh: THREE.Mesh; baseY: number; idx: number }> = [];
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colors[i % colors.length],
        transparent: true,
        opacity: 0.85,
      });
      disposables.push(mat);
      const mesh = new THREE.Mesh(sharedGeos.barGeo, mat);
      const wScale = 0.55 + ((i * 37) % 35) / 100;
      mesh.scale.set(sx * wScale, 0.024, 0.024);
      const baseY = ((i - 1.5) / 2) * sy * 0.68;
      mesh.position.set(0, baseY, ((i % 2) - 0.5) * sz * 0.36);
      group.add(mesh);
      bars.push({ mesh, baseY, idx: i });
    }
    return {
      group,
      update: (twoPiNorm, activity) => {
        for (const b of bars) {
          b.mesh.position.y =
            b.baseY + Math.sin(twoPiNorm * 2 + spec.phase + b.idx) * sy * 0.08 * activity;
        }
      },
    };
  }

  if (spec.interior === "repo") {
    const trunkMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.75,
    });
    disposables.push(trunkMat);
    const trunk = new THREE.Mesh(sharedGeos.barGeo, trunkMat);
    trunk.scale.set(0.02, sy * 0.72, 0.02);
    trunk.position.set(-sx * 0.24, 0, 0);
    group.add(trunk);

    const nodes: THREE.Mesh[] = [];
    const nodeColors = [0x34d399, 0x60a5fa, 0xa78bfa];
    for (let i = 0; i < 3; i++) {
      const nMat = new THREE.MeshBasicMaterial({
        color: nodeColors[i],
        transparent: true,
        opacity: 0.9,
      });
      disposables.push(nMat);
      const n = new THREE.Mesh(sharedGeos.dotGeo, nMat);
      n.scale.set(sx * 0.42, 0.032, 0.04);
      n.position.set(sx * 0.08, ((i - 1) / 1.2) * sy * 0.5, (i - 1) * sz * 0.2);
      group.add(n);
      nodes.push(n);
    }

    return {
      group,
      update: (twoPiNorm, activity) => {
        nodes.forEach((n, idx) => {
          const pulse = 1 + Math.sin(twoPiNorm * 2 + spec.phase + idx * 1.4) * 0.16 * activity;
          n.scale.x = sx * 0.42 * pulse;
        });
      },
    };
  }

  if (spec.interior === "dependency") {
    const pts: THREE.Vector3[] = [
      new THREE.Vector3(-sx * 0.3, -sy * 0.25, -sz * 0.2),
      new THREE.Vector3(sx * 0.28, sy * 0.26, sz * 0.2),
      new THREE.Vector3(sx * 0.25, -sy * 0.24, sz * 0.24),
      new THREE.Vector3(-sx * 0.22, sy * 0.25, -sz * 0.25),
    ];
    const linePts = [pts[0], pts[1], pts[1], pts[2], pts[2], pts[3], pts[3], pts[0]];
    const lineGeo = new THREE.BufferGeometry().setFromPoints(linePts);
    const lineMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    });
    disposables.push(lineGeo, lineMat);
    const lines = new THREE.LineSegments(lineGeo, lineMat);
    group.add(lines);

    const nodeMat = new THREE.MeshBasicMaterial({
      color: 0x93c5fd,
      transparent: true,
      opacity: 0.95,
    });
    disposables.push(nodeMat);
    for (const p of pts) {
      const m = new THREE.Mesh(sharedGeos.nodeGeo, nodeMat);
      m.scale.setScalar(Math.min(sx, sy, sz) * 0.16);
      m.position.copy(p);
      group.add(m);
    }

    const pulseMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
    disposables.push(pulseMat);
    const pulseDot = new THREE.Mesh(sharedGeos.dotGeo, pulseMat);
    pulseDot.scale.setScalar(0.036);
    group.add(pulseDot);

    return {
      group,
      update: (twoPiNorm, activity) => {
        const u = ((twoPiNorm / (Math.PI * 2)) * 2 + spec.phase) % 1;
        pulseDot.position.lerpVectors(pts[0], pts[1], u);
        group.rotation.y = Math.sin(twoPiNorm + spec.phase) * 0.22 * activity;
      },
    };
  }

  if (spec.interior === "analysis") {
    const coreMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      wireframe: true,
      transparent: true,
      opacity: 0.55,
    });
    const scanMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
    });
    disposables.push(coreMat, scanMat);

    const core = new THREE.Mesh(sharedGeos.dotGeo, coreMat);
    core.scale.set(sx * 0.65, sy * 0.65, sz * 0.65);
    group.add(core);

    const scanBar = new THREE.Mesh(sharedGeos.barGeo, scanMat);
    scanBar.scale.set(sx * 0.78, 0.018, sz * 0.78);
    group.add(scanBar);

    return {
      group,
      update: (twoPiNorm, activity) => {
        scanBar.position.y = Math.sin(twoPiNorm * 2 + spec.phase) * sy * 0.34 * activity;
      },
    };
  }

  // "data": rotating inner octahedron core + 2 orbiting micro-data cubes
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xa78bfa,
    wireframe: true,
    transparent: true,
    opacity: 0.85,
  });
  const satMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.95,
  });
  disposables.push(coreMat, satMat);

  const core = new THREE.Mesh(sharedGeos.nodeGeo, coreMat);
  core.scale.setScalar(Math.min(sx, sy, sz) * 0.34);
  group.add(core);

  const sat1 = new THREE.Mesh(sharedGeos.dotGeo, satMat);
  sat1.scale.setScalar(0.032);
  const sat2 = new THREE.Mesh(sharedGeos.dotGeo, satMat);
  sat2.scale.setScalar(0.028);
  group.add(sat1, sat2);

  const orbitR = Math.min(sx, sz) * 0.38;
  return {
    group,
    update: (twoPiNorm, activity) => {
      const a = twoPiNorm * 2 + spec.phase;
      core.rotation.y = a * 0.5 * activity;
      core.rotation.x = a * 0.3 * activity;
      sat1.position.set(Math.cos(a) * orbitR, Math.sin(a * 0.5) * sy * 0.2, Math.sin(a) * orbitR);
      sat2.position.set(
        Math.cos(a + Math.PI) * orbitR,
        Math.cos(a * 0.5) * sy * 0.2,
        Math.sin(a + Math.PI) * orbitR,
      );
    },
  };
}

const LEFT_CODE_LINES = [
  { n: "01", parts: [{ c: "text-cyan-400", t: "import" }, { c: "text-slate-400", t: " type { " }, { c: "text-violet-400", t: "ParsedGraph" }, { c: "text-slate-400", t: " } " }, { c: "text-cyan-400", t: "from" }, { c: "text-emerald-400", t: ' "@/lib/parser/types"' }] },
  { n: "02", parts: [{ c: "text-emerald-400/80", t: "// Resolve real AST imports via tsconfig.json" }] },
  { n: "03", parts: [{ c: "text-cyan-400", t: "export function" }, { c: "text-slate-200", t: " resolveModuleEdges(" }, { c: "text-violet-400", t: "files" }, { c: "text-slate-400", t: ": string[]) {" }] },
  { n: "04", parts: [{ c: "text-blue-400", t: "  const" }, { c: "text-slate-200", t: " edges: " }, { c: "text-violet-400", t: "ResolvedEdge" }, { c: "text-slate-400", t: "[] = [];" }] },
  { n: "05", parts: [{ c: "text-cyan-400", t: "  for" }, { c: "text-slate-400", t: " (" }, { c: "text-blue-400", t: "const" }, { c: "text-slate-200", t: " source " }, { c: "text-cyan-400", t: "of" }, { c: "text-slate-200", t: " files) {" }] },
  { n: "06", parts: [{ c: "text-blue-400", t: "    const" }, { c: "text-slate-200", t: " imports = scanAstImports(source);" }] },
  { n: "07", parts: [{ c: "text-blue-400", t: "    const" }, { c: "text-slate-200", t: " target = resolveWithTsConfig(imports);" }] },
  { n: "08", parts: [{ c: "text-cyan-400", t: "    if" }, { c: "text-slate-400", t: " (target) edges.push({ source, target });" }] },
  { n: "09", parts: [{ c: "text-slate-400", t: "  }" }] },
  { n: "10", parts: [{ c: "text-cyan-400", t: "  return" }, { c: "text-slate-200", t: " deduplicateEdges(edges);" }] },
  { n: "11", parts: [{ c: "text-slate-400", t: "}" }] },
  { n: "12", parts: [{ c: "text-emerald-400/80", t: "# Python transitive blast-radius & cycle check" }] },
  { n: "13", parts: [{ c: "text-cyan-400", t: "def" }, { c: "text-slate-200", t: " trace_blast_radius(" }, { c: "text-violet-400", t: "node_id" }, { c: "text-slate-400", t: ": str, " }, { c: "text-violet-400", t: "edges" }, { c: "text-slate-400", t: "):" }] },
  { n: "14", parts: [{ c: "text-slate-200", t: "    visited, queue = set(), [node_id]" }] },
  { n: "15", parts: [{ c: "text-cyan-400", t: "    while" }, { c: "text-slate-200", t: " queue:" }] },
  { n: "16", parts: [{ c: "text-slate-200", t: "        curr = queue.pop(0)" }] },
  { n: "17", parts: [{ c: "text-cyan-400", t: "        for" }, { c: "text-slate-200", t: " src, dst " }, { c: "text-cyan-400", t: "in" }, { c: "text-slate-200", t: " edges:" }] },
  { n: "18", parts: [{ c: "text-cyan-400", t: "            if" }, { c: "text-slate-200", t: " dst == curr " }, { c: "text-cyan-400", t: "and" }, { c: "text-slate-200", t: " src " }, { c: "text-cyan-400", t: "not in" }, { c: "text-slate-200", t: " visited:" }] },
  { n: "19", parts: [{ c: "text-slate-200", t: "                visited.add(src); queue.append(src)" }] },
  { n: "20", parts: [{ c: "text-cyan-400", t: "    return" }, { c: "text-slate-200", t: " sorted(visited)" }] },
];

const CENTER_CODE_LINES = [
  "export function Explorer({ nodes, edges }: ExplorerProps) {",
  "  const folded = useMemo(() => foldDirectories(nodes, edges), [nodes, edges]);",
  "  const cycles = useMemo(() => findImportLoops(edges), [edges]);",
  "  return <DependencyCanvas nodes={folded} cycles={cycles} />;",
  "}",
  "async function explainTarget(fileId: string, commitSha: string) {",
  "  const neighbours = getOneHopNeighbours(fileId, commitSha);",
  "  return await openRouterExplain(neighbours);",
  "}",
];

const REPO_TREE = [
  { name: "src/app/page.tsx", role: "route", color: "bg-cyan-400/85" },
  { name: "src/lib/parser/parse.ts", role: "ast", color: "bg-blue-400/85" },
  { name: "src/lib/parser/resolve.ts", role: "resolver", color: "bg-violet-400/85" },
  { name: "src/lib/graph/fold.ts", role: "layout", color: "bg-emerald-400/85" },
  { name: "src/lib/ai/explain.ts", role: "cache", color: "bg-sky-400/85" },
] as const;

type CodingBackdropProps = {
  backdropRef: React.RefObject<HTMLDivElement | null>;
};

function CodingBackdrop({ backdropRef }: CodingBackdropProps) {
  return (
    <div
      ref={backdropRef}
      aria-hidden="true"
      className="pointer-events-none absolute -inset-6 z-0 overflow-hidden select-none will-change-transform"
    >
      {/* Full-screen ambient atmospheric depth gradients */}
      <div
        className="absolute left-0 top-1/4 h-[480px] w-[480px] rounded-full opacity-22 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(37,99,235,0.45) 0%, rgba(139,92,246,0.18) 50%, transparent 75%)",
        }}
      />
      <div
        className="absolute bottom-1/4 right-0 h-[480px] w-[480px] rounded-full opacity-22 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(56,189,248,0.4) 0%, rgba(37,99,235,0.16) 50%, transparent 75%)",
        }}
      />

      {/* Full-screen SVG dependency network connecting left, center, and right */}
      <svg
        viewBox="0 0 1200 720"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full opacity-35"
      >
        <path
          d="M 180 140 C 420 140, 460 350, 600 350 C 740 350, 800 180, 1020 180"
          stroke="#1e293b"
          strokeWidth="1"
          fill="none"
        />
        <path
          d="M 180 140 C 420 140, 460 350, 600 350 C 740 350, 800 180, 1020 180"
          stroke="#38bdf8"
          strokeWidth="1.2"
          fill="none"
          className="animate-flow-dash"
        />
        <circle r="2.6" fill="#38bdf8">
          <animateMotion
            dur="4.8s"
            repeatCount="indefinite"
            path="M 180 140 C 420 140, 460 350, 600 350 C 740 350, 800 180, 1020 180"
          />
        </circle>

        <path
          d="M 160 560 C 380 560, 450 370, 600 370 C 760 370, 820 530, 1040 530"
          stroke="#1e293b"
          strokeWidth="1"
          fill="none"
        />
        <path
          d="M 160 560 C 380 560, 450 370, 600 370 C 760 370, 820 530, 1040 530"
          stroke="#8b5cf6"
          strokeWidth="1.2"
          fill="none"
          className="animate-flow-dash"
        />
        <circle r="2.4" fill="#a78bfa">
          <animateMotion
            dur="5.4s"
            repeatCount="indefinite"
            path="M 160 560 C 380 560, 450 370, 600 370 C 760 370, 820 530, 1040 530"
          />
        </circle>
      </svg>

      {/* Top telemetry & AST path bar */}
      <div className="absolute inset-x-8 top-6 flex items-center justify-between border-b border-slate-800/40 pb-2 font-mono text-[10px] text-slate-500 opacity-70">
        <div className="flex items-center gap-3">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400/85 animate-pulse" />
          <span className="text-slate-300">explain-codebase/src/lib/parser</span>
          <span className="hidden text-slate-600 sm:inline">· ts-morph AST ·</span>
          <span className="hidden text-violet-400/75 md:inline">commit-pinned</span>
        </div>
        <div className="hidden items-center gap-4 text-[10px] sm:flex">
          <span className="text-cyan-400/80">ast.walk()</span>
          <span className="text-slate-600">→</span>
          <span className="text-violet-400/80">dagre.layout()</span>
          <span className="text-slate-600">→</span>
          <span className="text-emerald-400/80">rls.verify()</span>
        </div>
      </div>

      {/* Center-back deep React/TSX scrolling layer behind the 3D cubes */}
      <div
        className="absolute inset-x-10 top-20 mx-auto max-w-3xl overflow-hidden opacity-24"
        style={{
          maskImage:
            "radial-gradient(ellipse at center, black 35%, transparent 82%)",
        }}
      >
        <div className="animate-code-scroll space-y-2 font-mono text-[10px] leading-relaxed text-slate-400">
          {[...CENTER_CODE_LINES, ...CENTER_CODE_LINES, ...CENTER_CODE_LINES].map(
            (line, idx) => (
              <div key={idx} className="whitespace-pre text-center">
                {line}
              </div>
            ),
          )}
        </div>
      </div>

      {/* Left edge: developer editor panel with continuous smooth code scroll */}
      <div
        className="animate-float-slow absolute left-8 top-16 hidden h-[74%] w-[335px] overflow-hidden rounded-xl border border-slate-800/55 bg-[#0a0d15]/75 opacity-55 shadow-2xl backdrop-blur-sm md:block"
        style={{
          maskImage:
            "linear-gradient(to bottom, transparent 0%, black 12%, black 86%, transparent 100%)",
        }}
      >
        <div className="flex items-center justify-between border-b border-slate-800/60 bg-slate-950/70 px-3 py-2 font-mono text-[10px]">
          <div className="flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-slate-700" />
            <span className="h-2 w-2 rounded-full bg-slate-700" />
            <span className="h-2 w-2 rounded-full bg-slate-700" />
            <span className="ml-2 text-slate-200">resolve.ts</span>
            <span className="ml-2 text-slate-500">walk.py</span>
          </div>
          <span className="rounded border border-cyan-500/20 bg-cyan-500/10 px-1.5 py-0.5 text-[9px] text-cyan-400">
            AST
          </span>
        </div>

        <div className="animate-scan-line pointer-events-none absolute inset-x-2 top-9 h-7 bg-gradient-to-b from-transparent via-cyan-500/12 to-transparent" />

        <div className="p-3">
          <div className="animate-code-scroll space-y-1.5 font-mono text-[10px] leading-relaxed">
            {[...LEFT_CODE_LINES, ...LEFT_CODE_LINES].map((line, i) => (
              <div
                key={`${line.n}-${i}`}
                className={`flex gap-2.5 whitespace-pre rounded px-1 ${
                  i % 7 === 2 ? "bg-cyan-500/8" : ""
                }`}
              >
                <span className="w-4 shrink-0 text-right text-slate-600">{line.n}</span>
                <span>
                  {line.parts.map((p, idx) => (
                    <span key={idx} className={p.c}>
                      {p.t}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right edge: repository file tree + dependency pipeline flow */}
      <div
        className="absolute right-8 top-16 hidden w-[305px] space-y-3 opacity-55 md:block"
        style={{
          maskImage:
            "linear-gradient(to bottom, black 0%, black 90%, transparent 100%)",
        }}
      >
        <div className="rounded-xl border border-slate-800/55 bg-[#0a0d15]/75 p-3.5 shadow-2xl backdrop-blur-sm">
          <div className="mb-3 flex items-center justify-between border-b border-slate-800/60 pb-2 font-mono text-[10px] text-slate-400">
            <span>repository.tree</span>
            <span className="text-cyan-400/85">live edges</span>
          </div>

          <div className="relative space-y-2.5 pl-4">
            <svg
              viewBox="0 0 16 140"
              className="absolute left-0 top-1 h-[126px] w-4 overflow-visible"
            >
              <path d="M 6 4 V 132" stroke="#1e293b" strokeWidth="1.2" fill="none" />
              <path
                d="M 6 4 V 132"
                stroke="#38bdf8"
                strokeWidth="1.4"
                fill="none"
                className="animate-flow-dash"
              />
              <circle r="2.4" fill="#38bdf8">
                <animateMotion dur="2.6s" repeatCount="indefinite" path="M 6 4 V 132" />
              </circle>
            </svg>

            {REPO_TREE.map((item) => (
              <div
                key={item.name}
                className="flex items-center justify-between gap-2 rounded-md border border-slate-800/55 bg-slate-950/65 px-2.5 py-1.5 font-mono text-[10px]"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.color}`} />
                  <span className="truncate text-slate-300">{item.name}</span>
                </div>
                <span className="text-[9px] text-slate-500">{item.role}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-slate-800/55 bg-[#0a0d15]/75 p-3.5 font-mono text-[10px] leading-relaxed backdrop-blur-sm">
          <div className="animate-scan-line pointer-events-none absolute inset-x-0 top-0 h-5 bg-gradient-to-b from-transparent via-violet-500/12 to-transparent" />
          <div className="mb-2 flex items-center justify-between text-slate-500">
            <span>graph.pipeline</span>
            <span className="text-violet-400/85">ts-morph</span>
          </div>
          <svg viewBox="0 0 240 44" className="mb-2 h-10 w-full">
            <path d="M 18 22 H 222" stroke="#1e293b" strokeWidth="1.2" fill="none" />
            <path
              d="M 18 22 H 222"
              stroke="#3b82f6"
              strokeWidth="1.5"
              fill="none"
              className="animate-flow-dash"
            />
            <circle cx="18" cy="22" r="4" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
            <circle cx="120" cy="22" r="4" fill="#0f172a" stroke="#a78bfa" strokeWidth="1.5" />
            <circle cx="222" cy="22" r="4" fill="#0f172a" stroke="#34d399" strokeWidth="1.5" />
            <circle r="2.4" fill="#38bdf8">
              <animateMotion dur="2.2s" repeatCount="indefinite" path="M 18 22 H 222" />
            </circle>
          </svg>
          <p className="text-slate-400">
            <span className="text-cyan-400">fold</span> →{" "}
            <span className="text-violet-400">dagre</span> →{" "}
            <span className="text-emerald-400">explain</span>
          </p>
        </div>
      </div>

      {/* Bottom edge subtle code & token stream */}
      <div className="absolute inset-x-8 bottom-12 hidden items-center justify-between border-t border-slate-800/35 pt-2 font-mono text-[9px] text-slate-500 opacity-55 sm:flex">
        <span>
          <span className="text-cyan-400/80">type</span>{" "}
          <span className="text-violet-400/80">AnalysisGraph</span> = {"{ "}
          nodes: FileNode[]; edges: ResolvedEdge[]; {"}"}
        </span>
        <span className="hidden lg:inline">
          <span className="text-emerald-400/80">{"// zero hallucinated edges"}</span>
        </span>
      </div>
    </div>
  );
}

type VoxelLogoLoaderProps = {
  /** Optional status label shown discreetly below the 3D canvas */
  label?: string;
  /** Compact mode for inline route/suspense fallbacks */
  compact?: boolean;
  /** Called once when the first complete 6-second animation cycle finishes */
  onCycleComplete?: () => void;
};

export function VoxelLogoLoader({
  label = "explain-codebase",
  compact = false,
  onCycleComplete,
}: VoxelLogoLoaderProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const cursorGlowRef = useRef<HTMLDivElement>(null);
  const [webglSupported, setWebglSupported] = useState(true);
  const onCycleCompleteRef = useRef(onCycleComplete);

  useEffect(() => {
    onCycleCompleteRef.current = onCycleComplete;
  }, [onCycleComplete]);

  useEffect(() => {
    if (webglSupported) return;
    const fallbackTimer = window.setTimeout(() => {
      onCycleCompleteRef.current?.();
    }, CYCLE_DURATION * 1000);
    return () => window.clearTimeout(fallbackTimer);
  }, [webglSupported]);

  useEffect(() => {
    const outer = outerRef.current;
    const container = containerRef.current;
    if (!container || !outer) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      queueMicrotask(() => setWebglSupported(false));
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setClearColor(0x000000, 0);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x08090d, 0.044);

    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 100);
    const wideCamPos = new THREE.Vector3(-5.85, 4.65, 6.05);
    const closeCamPos = new THREE.Vector3(-4.2, 3.48, 4.4);
    const lookTarget = new THREE.Vector3(0, 1.22, 0);
    camera.position.copy(wideCamPos);
    camera.lookAt(lookTarget);

    // Subtle dark isometric grid floor
    const grid = new THREE.GridHelper(24, 24, 0x1e2536, 0x131823);
    grid.position.y = 0;
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    for (const gm of gridMats) {
      gm.transparent = true;
      gm.opacity = 0.56;
    }
    scene.add(grid);

    // Soft blue/cyan/violet floor reflection & contact shadow plane
    const glowTexture = createFloorGlowTexture();
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTexture,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    });
    const glowGeo = new THREE.PlaneGeometry(4.4, 4.4);
    const glowPlane = new THREE.Mesh(glowGeo, glowMat);
    glowPlane.rotation.x = -Math.PI / 2;
    glowPlane.position.y = 0.01;
    scene.add(glowPlane);

    // Restrained radial energy burst ring for expansion onset
    const ringGeo = new THREE.RingGeometry(0.28, 0.42, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const burstRing = new THREE.Mesh(ringGeo, ringMat);
    burstRing.rotation.x = -Math.PI / 2;
    burstRing.position.set(0, 0.03, 0);
    scene.add(burstRing);

    // Ambient + key + blue/cyan/violet rim lighting
    const ambientLight = new THREE.AmbientLight(0x94addb, 0.72);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0xe0f2fe, 1.5);
    keyLight.position.set(-4.5, 7.5, 3.8);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.1);
    rimLight.position.set(-3.5, 2.5, -4.5);
    scene.add(rimLight);

    const violetRim = new THREE.DirectionalLight(0x6d28d9, 0.6);
    violetRim.position.set(4.8, 3.0, -3.5);
    scene.add(violetRim);

    const bluePoint = new THREE.PointLight(0x3b82f6, 0.8, 8.0);
    bluePoint.position.set(-1.3, 1.4, 0.35);
    scene.add(bluePoint);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    const sharedGeos = {
      barGeo: new THREE.BoxGeometry(1, 1, 1),
      nodeGeo: new THREE.OctahedronGeometry(1, 0),
      dotGeo: new THREE.BoxGeometry(1, 1, 1),
    };

    const disposables: Array<{ dispose: () => void }> = [
      glowTexture,
      glowMat,
      glowGeo,
      ringGeo,
      ringMat,
      sharedGeos.barGeo,
      sharedGeos.nodeGeo,
      sharedGeos.dotGeo,
    ];

    // Build translucent glass-like cube containers with 3D coding interiors
    const items = VOXEL_SPECS.map((spec) => {
      const cubeGroup = new THREE.Group();

      const boxGeo = new THREE.BoxGeometry(spec.size[0], spec.size[1], spec.size[2]);
      const mat = new THREE.MeshStandardMaterial({
        color: spec.color,
        emissive: spec.emissive,
        emissiveIntensity: spec.emissiveIntensity,
        roughness: 0.16,
        metalness: 0.22,
        transparent: true,
        opacity: spec.shellOpacity * 0.5,
        depthWrite: false,
      });
      const shell = new THREE.Mesh(boxGeo, mat);

      const edgesGeo = new THREE.EdgesGeometry(boxGeo);
      const lineMat = new THREE.LineBasicMaterial({
        color: spec.edgeColor,
        transparent: true,
        opacity: spec.edgeOpacity * 0.5,
      });
      const edges = new THREE.LineSegments(edgesGeo, lineMat);
      shell.add(edges);

      const interior = buildCubeInterior(spec, sharedGeos, disposables);
      cubeGroup.add(interior.group);
      cubeGroup.add(shell);

      rootGroup.add(cubeGroup);
      disposables.push(boxGeo, mat, edgesGeo, lineMat);

      return { spec, mesh: cubeGroup, mat, lineMat, interior };
    });

    // Inter-cube data-flow conduits that illuminate when the logo assembles
    const conduitPts: THREE.Vector3[] = [];
    for (const [aIdx, bIdx] of INTER_CUBE_LINKS) {
      conduitPts.push(
        new THREE.Vector3(...VOXEL_SPECS[aIdx].finalPos),
        new THREE.Vector3(...VOXEL_SPECS[bIdx].finalPos),
      );
    }
    const conduitGeo = new THREE.BufferGeometry().setFromPoints(conduitPts);
    const conduitMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const conduitLines = new THREE.LineSegments(conduitGeo, conduitMat);
    rootGroup.add(conduitLines);
    disposables.push(conduitGeo, conduitMat);

    // Instanced glowing code fragments released from cube interiors during expansion
    const particleGeo = new THREE.BoxGeometry(1, 1, 1);
    const particleMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const instancedParticles = new THREE.InstancedMesh(
      particleGeo,
      particleMat,
      PARTICLE_COUNT,
    );
    instancedParticles.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const tmpColor = new THREE.Color();
    EXPLOSION_PARTICLES.forEach((p, idx) => {
      tmpColor.setHex(p.color);
      instancedParticles.setColorAt(idx, tmpColor);
    });
    if (instancedParticles.instanceColor) {
      instancedParticles.instanceColor.needsUpdate = true;
    }
    scene.add(instancedParticles);
    disposables.push(particleGeo, particleMat);

    // Thin data-flow lines connecting released fragments back to source cubes
    const linePositions = new Float32Array(PARTICLE_COUNT * 6);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(linePositions, 3).setUsage(THREE.DynamicDrawUsage),
    );
    const trailMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const trailLines = new THREE.LineSegments(trailGeo, trailMat);
    scene.add(trailLines);
    disposables.push(trailGeo, trailMat);

    // Glowing code-token sprites emitted from cubes during expansion
    const tokenSprites = TOKEN_SPRITE_SPECS.map((spec) => {
      const tex = createTokenTexture(spec.text, spec.color);
      const mat = new THREE.SpriteMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      sprite.scale.set(0.66, 0.165, 1);
      scene.add(sprite);
      disposables.push(tex, mat);
      return { spec, sprite, mat };
    });

    const dummy = new THREE.Object3D();

    const targetCursor = { x: 0, y: 0, active: 0 };
    const currentCursor = { x: 0, y: 0, active: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const rect = outer.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      targetCursor.x = Math.max(-1, Math.min(1, nx));
      targetCursor.y = Math.max(-1, Math.min(1, ny));
      targetCursor.active = 1;

      if (cursorGlowRef.current) {
        cursorGlowRef.current.style.transform = `translate3d(${e.clientX - rect.left - 140}px, ${e.clientY - rect.top - 140}px, 0)`;
      }
    };

    const handlePointerLeave = () => {
      targetCursor.x = 0;
      targetCursor.y = 0;
      targetCursor.active = 0;
    };

    outer.addEventListener("pointermove", handlePointerMove, { passive: true });
    outer.addEventListener("pointerleave", handlePointerLeave, { passive: true });

    const applyTimeline = (t: number) => {
      const twoPiNorm = (Math.PI * 2 * t) / CYCLE_DURATION;

      // Smooth cursor interpolation
      currentCursor.x += (targetCursor.x - currentCursor.x) * 0.06;
      currentCursor.y += (targetCursor.y - currentCursor.y) * 0.06;
      currentCursor.active += (targetCursor.active - currentCursor.active) * 0.08;

      if (backdropRef.current) {
        backdropRef.current.style.transform = `translate3d(${(-currentCursor.x * 14).toFixed(2)}px, ${(-currentCursor.y * 10).toFixed(2)}px, 0)`;
      }
      if (cursorGlowRef.current) {
        cursorGlowRef.current.style.opacity = (currentCursor.active * 0.22).toFixed(3);
      }

      // Smooth cinematic camera zoom-in
      const zoomIn = easeInOutCubic(clamp01(t / 3.1));
      const zoomOut = 1 - easeInOutCubic(clamp01((t - 4.5) / 1.48));
      const zoomFactor = zoomIn * zoomOut;

      camera.position.lerpVectors(wideCamPos, closeCamPos, zoomFactor);
      camera.position.x += currentCursor.x * 0.34;
      camera.position.y -= currentCursor.y * 0.24;
      camera.lookAt(lookTarget);

      // Subtle continuous oscillation of the assembled structure
      rootGroup.rotation.y = Math.sin(twoPiNorm) * 0.075;
      rootGroup.rotation.x = Math.cos(twoPiNorm) * 0.03;

      const buildup =
        t >= 4.25 && t <= 4.65
          ? Math.sin(((t - 4.25) / 0.4) * Math.PI)
          : 0;

      const glowIn = clamp01(t / 2.6);
      const glowOut = 1 - clamp01((t - 4.5) / 1.48);
      const glowFactor = easeInOutCubic(glowIn) * easeInOutCubic(glowOut);
      glowMat.opacity = 0.16 + glowFactor * 0.76 + buildup * 0.25;
      bluePoint.intensity = 0.65 + glowFactor * 2.1 + buildup * 1.4;

      // Illuminate inter-cube data-flow conduits when assembled
      const conduitIn = clamp01((t - 2.3) / 1.1);
      const conduitOut = 1 - clamp01((t - 4.52) / 0.45);
      conduitMat.opacity =
        easeInOutCubic(conduitIn) *
        conduitOut *
        (0.45 + Math.sin(twoPiNorm * 3) * 0.15);

      for (const { spec, mesh, mat, lineMat, interior } of items) {
        const aEnd = spec.assembleStart + spec.assembleDuration;
        const dStart = spec.disassembleStart;
        const dEnd = dStart + spec.disassembleDuration;

        let factor = 0;
        let rotProgress = 0;
        if (t < spec.assembleStart) {
          factor = 0;
          rotProgress = 0;
        } else if (t < aEnd) {
          const p = (t - spec.assembleStart) / spec.assembleDuration;
          factor = easeSettle(p);
          rotProgress = easeOutCubic(p);
        } else if (t < dStart) {
          factor = 1;
          rotProgress = 1;
        } else if (t < dEnd) {
          const p = (t - dStart) / spec.disassembleDuration;
          factor = 1 - easeInOutCubic(p);
          rotProgress = 1 + easeInOutCubic(p);
        } else {
          factor = 0;
          rotProgress = 2;
        }

        const clampedFactor = clamp01(factor);
        const looseWeight = 1 - clampedFactor;

        const floatY = Math.sin(twoPiNorm + spec.phase) * spec.floatAmp * looseWeight;
        const floatX =
          Math.cos(twoPiNorm + spec.phase * 1.3) * spec.floatAmp * 0.45 * looseWeight;

        const spinX = rotProgress * Math.PI * 2 * spec.rotTurns[0];
        const spinY = rotProgress * Math.PI * 2 * spec.rotTurns[1];
        const spinZ = rotProgress * Math.PI * 2 * spec.rotTurns[2];

        mesh.position.set(
          THREE.MathUtils.lerp(spec.initialPos[0], spec.finalPos[0], factor) + floatX,
          THREE.MathUtils.lerp(spec.initialPos[1], spec.finalPos[1], factor) + floatY,
          THREE.MathUtils.lerp(spec.initialPos[2], spec.finalPos[2], factor),
        );
        mesh.rotation.set(
          THREE.MathUtils.lerp(spec.initialRot[0], spec.finalRot[0], factor) + spinX,
          THREE.MathUtils.lerp(spec.initialRot[1], spec.finalRot[1], factor) + spinY,
          THREE.MathUtils.lerp(spec.initialRot[2], spec.finalRot[2], factor) + spinZ,
        );

        // Animate internal coding geometry inside each cube
        interior.update(twoPiNorm, 0.65 + 0.35 * clampedFactor + buildup * 0.4);

        const opacityScale = 0.55 + 0.45 * clampedFactor;
        mat.opacity = spec.shellOpacity * opacityScale;
        lineMat.opacity = spec.edgeOpacity * opacityScale;
      }

      // Release internal coding elements from cube interiors during expansion (4.48s -> 5.92s)
      const expStart = 4.48;
      const expDur = 1.44;
      const expElapsed = t - expStart;

      if (expElapsed > 0 && expElapsed < expDur) {
        const expNorm = expElapsed / expDur;
        const ringP = easeOutCubic(clamp01(expNorm * 1.4));
        burstRing.scale.setScalar(1 + ringP * 5.2);
        ringMat.opacity = Math.sin(clamp01(expNorm * 1.25) * Math.PI) * 0.42;

        const fade =
          clamp01(expNorm / 0.16) * (1 - clamp01((expNorm - 0.5) / 0.5));
        particleMat.opacity = fade * 0.92;
        trailMat.opacity = fade * 0.3;

        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const p = EXPLOSION_PARTICLES[i];
          const localP = clamp01((expElapsed - p.delay) / (expDur - p.delay));
          const dist = easeOutCubic(localP) * p.distance;
          const arc = Math.sin(localP * Math.PI) * p.curveAmp;

          const ox = p.origin[0];
          const oy = p.origin[1];
          const oz = p.origin[2];

          const px = ox + p.dir[0] * dist + p.curveAxis[0] * arc;
          const py = oy + p.dir[1] * dist + p.curveAxis[1] * arc;
          const pz = oz + p.dir[2] * dist + p.curveAxis[2] * arc;

          dummy.position.set(px, py, pz);
          dummy.rotation.set(localP * 2.2, localP * 3.1, 0);
          const s = p.scale * (1 - localP * 0.4);
          dummy.scale.setScalar(s);
          dummy.updateMatrix();
          instancedParticles.setMatrixAt(i, dummy.matrix);

          const base = i * 6;
          linePositions[base] = ox;
          linePositions[base + 1] = oy;
          linePositions[base + 2] = oz;
          linePositions[base + 3] = px;
          linePositions[base + 4] = py;
          linePositions[base + 5] = pz;
        }
        instancedParticles.instanceMatrix.needsUpdate = true;
        trailGeo.attributes.position.needsUpdate = true;

        for (const { spec, sprite, mat } of tokenSprites) {
          const lp = clamp01((expElapsed - spec.delay) / (expDur - spec.delay));
          const dist = easeOutCubic(lp) * spec.distance;
          const arc = Math.sin(lp * Math.PI) * 0.34;
          sprite.position.set(
            spec.origin[0] + spec.dir[0] * dist + spec.curve[0] * arc,
            spec.origin[1] + spec.dir[1] * dist + spec.curve[1] * arc,
            spec.origin[2] + spec.dir[2] * dist + spec.curve[2] * arc,
          );
          const tokFade =
            clamp01(lp / 0.2) * (1 - clamp01((lp - 0.55) / 0.45));
          mat.opacity = tokFade * 0.88;
        }
      } else {
        ringMat.opacity = 0;
        particleMat.opacity = 0;
        trailMat.opacity = 0;
        for (const { mat } of tokenSprites) {
          mat.opacity = 0;
        }
      }
    };

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(1, Math.floor(entry.contentRect.width));
      const h = Math.max(1, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const startTime = performance.now();
    let completedFirstCycle = false;

    const renderLoop = (now: number) => {
      const totalSec = (now - startTime) / 1000;
      if (!completedFirstCycle && totalSec >= CYCLE_DURATION) {
        completedFirstCycle = true;
        onCycleCompleteRef.current?.();
      }
      const elapsedSec = totalSec % CYCLE_DURATION;
      applyTimeline(elapsedSec);
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      outer.removeEventListener("pointermove", handlePointerMove);
      outer.removeEventListener("pointerleave", handlePointerLeave);
      resizeObserver.disconnect();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={outerRef}
      role="status"
      aria-label={`Loading ${label}`}
      className={`relative flex h-full w-full flex-1 flex-col items-center justify-center overflow-hidden bg-[#08090d] ${
        compact ? "min-h-[320px]" : "min-h-[420px]"
      }`}
    >
      <CodingBackdrop backdropRef={backdropRef} />

      <div
        ref={cursorGlowRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-[5] h-72 w-72 rounded-full opacity-0 blur-3xl will-change-transform"
        style={{
          background:
            "radial-gradient(circle, rgba(56,189,248,0.45) 0%, rgba(139,92,246,0.2) 50%, transparent 75%)",
        }}
      />

      {webglSupported ? (
        <div
          ref={containerRef}
          className="absolute inset-0 z-10"
        />
      ) : (
        <div className="relative z-10 flex flex-col items-center justify-center gap-3 p-8 text-center">
          <div className="grid h-16 w-16 grid-cols-2 gap-1 rounded-xl border border-slate-800 bg-slate-950 p-2">
            <div className="rounded-sm bg-blue-500/90" />
            <div className="rounded-sm bg-slate-800" />
            <div className="rounded-sm bg-sky-100" />
            <div className="rounded-sm bg-slate-900" />
          </div>
          <span className="font-mono text-xs text-slate-400">{label}</span>
        </div>
      )}

      {label && (
        <div className="pointer-events-none absolute bottom-4 left-1/2 z-20 -translate-x-1/2">
          <span className="font-mono text-[11px] tracking-widest text-slate-400/80 uppercase">
            {label}
          </span>
        </div>
      )}
    </div>
  );
}
