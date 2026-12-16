import { CharacterId, ColorScheme, PowerUpType } from './types';

// Logical coordinate system directly from PKTBALL config.lu / gameSettings.lu
export const COURT_W = 320;
export const COURT_H = 480;
export const CENTER_X = COURT_W / 2; // 160
export const CENTER_Y = COURT_H / 2; // 240

export const GAME_SETTINGS = {
  wallThickness: 10,
  hiddenThickness: 100,
  wallLength: 210,
  linesAt: 60,
  netsAt: 60,
  ballSize: 10,
  ballScale: 0.9,
  ballIsOutAt: 50,
  ballIsOutAtX: 50,
  maxSpeed: 1750,
  maxBallMultiplier: 2.25,
  perfectSpeed: 16,
  safetyFrames: 5,
  hitPauseTimeMs: 45,
  humanEase: 0.18,
  arrowEase: 0.2,
  distanceFromThumb: 60,
  humanSensitivity: 1.9,
  hitPointsPerMode: 1,
  goalPointsPerMode: 5,
  maxMultiplier: 4,
  multiplierDurationMs: 11000,
  initialLives: 2, // 1 active + 1 reserve extra ball
  maxExtraBalls: 2, // up to 2 reserve icons (3 total lives)
  reduceLifeMultiplierTo: 0.7,
  increaseLifeMultiplierBy: 0.1,
  endlessStartXP: 0.8,
  slowModeSpeed: 0.65,
  blasterMultiplier: 1.45,
  aiPerfectMultiplier: 1.05,
  livesAt: [50, 100, 200, 300, 400, 500, 750, 1000, 1250, 1500, 2000, 3000, 4000, 5000, 10000],
  // [scoreThreshold, value] from gameSettings.lu
  ballStartSpeeds: [
    [10, 350],
    [25, 325],
    [50, 335],
    [75, 360],
    [100, 375],
    [125, 390],
    [150, 420],
    [180, 390],
    [200, 410],
    [250, 430],
    [280, 400],
    [300, 415],
    [350, 435],
    [380, 400],
    [400, 420],
    [450, 440],
    [500, 425],
    [550, 450],
    [600, 480],
    [700, 500],
    [800, 520],
    [900, 550],
    [1000, 600],
    [2000, 800],
    [10000, 1000],
  ] as ReadonlyArray<[number, number]>,
  ballMultipliers: [
    [0, 1.0],
    [2, 1.05],
    [4, 1.1],
    [6, 1.2],
    [10, 1.25],
    [20, 1.3],
    [30, 1.325],
    [40, 1.35],
    [50, 1.4],
  ] as ReadonlyArray<[number, number]>,
  aiXP: [
    [10, 0.6],
    [20, 0.7],
    [30, 0.8],
    [40, 0.9],
    [50, 1.0],
    [60, 1.1],
    [100, 1.2],
    [200, 1.21],
    [300, 1.22],
    [1000, 1.4],
  ] as ReadonlyArray<[number, number]>,
  aiSpeed: [
    [0.9, 8],
    [1.0, 9],
    [1.1, 10],
    [1.2, 11],
    [1.22, 13],
    [1.4, 15],
  ] as ReadonlyArray<[number, number]>,
};

export function getEndlessTableValue(table: ReadonlyArray<[number, number]>, scoreOrVal: number): number {
  for (let i = 0; i < table.length; i++) {
    if (scoreOrVal < table[i][0]) {
      return table[i][1];
    }
  }
  return table[table.length - 1][1];
}

// Exact color schemes from colorSchemes.lu
export const CHARACTER_SCHEMES: Record<CharacterId, ColorScheme> = {
  jake: {
    id: 'jake',
    name: 'JAKE',
    tagline: 'All-Rounder · Classic Grass Court',
    uiBG: '#6AC66A',
    bg01: '#448B47',
    bg02: '#54AB57',
    bg03: '#3A8C3B',
    bg04: '#1F5A20',
    goalline: '#2A6B2A',
    shadow: '#3E8541',
    lines: '#308231',
    borders: '#FFFFFF',
    highScore: '#F8C433',
    ballFast: '#FF5147',
    thumbpeg: '#37933B',
    buttonPrimary: '#37923C',
    buttonPrimaryShadow: '#1F5A20',
    characterMain: '#FFE047',
    characterSecondary: '#FF6B4A',
    characterAccent: '#2563EB',
  },
  jen: {
    id: 'jen',
    name: 'JEN',
    tagline: 'Precision Ace · Cool Mint Court',
    uiBG: '#70E0C3',
    bg01: '#2F9A74',
    bg02: '#39C1A0',
    bg03: '#25906A',
    bg04: '#1B6848',
    goalline: '#20855E',
    shadow: '#258E68',
    lines: '#25906A',
    borders: '#FFFFFF',
    highScore: '#F8C433',
    ballFast: '#FF5147',
    thumbpeg: '#ED629A',
    buttonPrimary: '#25906A',
    buttonPrimaryShadow: '#1B6848',
    characterMain: '#FF7EB6',
    characterSecondary: '#FFF3B0',
    characterAccent: '#ED629A',
  },
};

export const POWERUP_LABELS: Record<PowerUpType, { title: string; color: string; short: string }> = {
  bigBall: { title: 'MEGA BALL', color: '#F8C433', short: 'MEGA' },
  fast: { title: 'SNAIL BALL', color: '#A1DD6F', short: 'SLOW' },
  curl: { title: 'CURVE BALL', color: '#FF9F43', short: 'CURVE' },
  blaster: { title: 'BLASTER', color: '#FF5147', short: 'BLAST' },
  safety: { title: 'SHIELDS', color: '#3EA9F5', short: 'SHIELD' },
  extraBall: { title: 'EXTRA BALL', color: '#34D399', short: '+1 BALL' },
};
