import type { ClusterPillar, RawWord } from '../types/mindmap';

export const CANVAS_WIDTH = 1040;
export const CANVAS_HEIGHT = 780;
export const CX = 520;
export const CY = 390;
export const R_CORE = 112;
export const R_MID = 212;
export const R_OUTER_BASE = 338;

export const ROLE_LABELS: Record<string, string> = {
  target: '대상',
  problem: '결핍',
  mechanism: '방식',
  twist: '반전',
  value: '가치',
};

export interface PositionedCluster extends ClusterPillar {
  x: number;
  y: number;
  angle: number;
}

export interface PositionedWord extends RawWord {
  x: number;
  y: number;
  angle: number;
}

export function computeMindMapLayout(
  clusters: ClusterPillar[],
  words: RawWord[]
): { positionedClusters: PositionedCluster[]; positionedWords: PositionedWord[] } {
  const cCount = clusters.length;
  const pClusters: PositionedCluster[] = clusters.map((c, idx) => {
    const angle = (idx / Math.max(cCount, 1)) * Math.PI * 2 - Math.PI / 2;
    return {
      ...c,
      angle,
      x: CX + Math.cos(angle) * R_MID,
      y: CY + Math.sin(angle) * R_MID,
    };
  });

  const clusterMap = new Map<string, PositionedCluster>();
  pClusters.forEach((c) => clusterMap.set(c.id, c));

  const pWords: PositionedWord[] = [];
  if (cCount === 0) {
    words.forEach((w, idx) => {
      const angle = (idx / Math.max(words.length, 1)) * Math.PI * 2 - Math.PI / 2;
      const ringOffset = words.length > 10 && idx % 2 === 1 ? 36 : 0;
      const r = R_OUTER_BASE - 10 + ringOffset;
      pWords.push({
        ...w,
        angle,
        x: CX + Math.cos(angle) * r,
        y: CY + Math.sin(angle) * r,
      });
    });
  } else {
    const grouped = new Map<string, RawWord[]>();
    const unassigned: RawWord[] = [];
    words.forEach((w) => {
      if (w.clusterId && clusterMap.has(w.clusterId)) {
        const list = grouped.get(w.clusterId) ?? [];
        list.push(w);
        grouped.set(w.clusterId, list);
      } else {
        unassigned.push(w);
      }
    });

    unassigned.forEach((w, idx) => {
      const fallback = pClusters[idx % pClusters.length];
      if (fallback) {
        const list = grouped.get(fallback.id) ?? [];
        list.push(w);
        grouped.set(fallback.id, list);
      }
    });

    const sectorSpread = Math.min((Math.PI * 1.6) / Math.max(cCount, 1), 1.05);
    pClusters.forEach((cluster) => {
      const sectorWords = grouped.get(cluster.id) ?? [];
      const n = sectorWords.length;
      sectorWords.forEach((w, i) => {
        const offsetRatio = n === 1 ? 0 : i / (n - 1) - 0.5;
        const angle = cluster.angle + offsetRatio * sectorSpread;
        const radialStagger = n > 3 && i % 2 === 1 ? 42 : 0;
        const r = R_OUTER_BASE + radialStagger;
        pWords.push({
          ...w,
          angle,
          x: CX + Math.cos(angle) * r,
          y: CY + Math.sin(angle) * r,
        });
      });
    });
  }

  return { positionedClusters: pClusters, positionedWords: pWords };
}

export function getInwardCurveControlPoint(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  pullOffset = 0.25
): { cxCtrl: number; cyCtrl: number } {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return {
    cxCtrl: mx + (CX - mx) * pullOffset,
    cyCtrl: my + (CY - my) * pullOffset,
  };
}
