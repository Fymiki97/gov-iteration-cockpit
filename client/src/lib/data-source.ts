/**
 * 全局数据源与多年份配置
 */

export interface YearConfig {
  year: number;
  fileId: string;
  sheets: {
    requirements: number;
    milestones: number;
    risks: number;
  };
}

export const YEAR_CONFIGS: Record<number, YearConfig> = {
  2026: {
    year: 2026,
    fileId: "Dm5Wx1ph11MNih2SbwZurxjFLUZTboQEF",
    sheets: {
      requirements: 21,
      milestones: 23,
      risks: 24,
    },
  },
  2027: {
    year: 2027,
    fileId: "j1DgSJtW8xMaBtThz4wh1xkv2xgC25NJU",
    sheets: {
      requirements: 21,
      milestones: 23,
      risks: 24,
    },
  },
};

export const DEFAULT_YEAR = 2027;
export const SUPPORTED_YEARS = [2026, 2027] as const;

export function getYearConfig(year: number): YearConfig {
  return YEAR_CONFIGS[year] || YEAR_CONFIGS[DEFAULT_YEAR];
}
