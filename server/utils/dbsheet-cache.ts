const REFRESH_INTERVAL_MS = 60_000;
const MAX_RETRIES = 5;

export interface CachedPayload {
  requirements: unknown;
  milestones: unknown;
  risks: unknown;
  ts: number;
}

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

// 缓存两年的数据
let caches: Record<number, CachedPayload | null> = {
  2026: null,
  2027: null,
};

let savedGatewayToken: string | null = null;
let appBaseEndpoint = "https://o.wpsgo.com/app/app-base";
let refreshTimer: ReturnType<typeof setInterval> | null = null;
let activeRefreshPromise: Promise<void> | null = null;

// 记录最后一次加载错误
let lastErrors: Record<string, string> = {};

export function getDbsheetCache(year = 2027): CachedPayload | null {
  return caches[year] || null;
}

export function getAllDbsheetCaches(): Record<number, CachedPayload | null> {
  return caches;
}

export function setDbsheetCache(year: number, data: CachedPayload): void {
  caches[year] = data;
}

export function getAutoRefreshStatus() {
  return {
    hasToken: !!savedGatewayToken,
    hasCache2026: !!caches[2026],
    hasCache2027: !!caches[2027],
    isRunning: !!refreshTimer,
    errors: lastErrors,
  };
}

/**
 * 等待当前正在进行的刷新完成（带超时）。
 */
export async function waitForRefresh(timeoutMs = 20_000, year = 2027): Promise<boolean> {
  if (!activeRefreshPromise) return false;
  await Promise.race([
    activeRefreshPromise,
    new Promise(r => setTimeout(r, timeoutMs)),
  ]);
  return !!caches[year];
}

export function activateAutoRefresh(gatewayToken: string, endpoint?: string): void {
  savedGatewayToken = gatewayToken;
  if (endpoint) appBaseEndpoint = endpoint;

  if (!refreshTimer) {
    refreshTimer = setInterval(() => {
      if (savedGatewayToken) doRefresh(savedGatewayToken);
    }, REFRESH_INTERVAL_MS);
    console.info("[auto-refresh] 已启动，每 1 分钟自动刷新");
    doRefresh(savedGatewayToken);
  } else {
    console.info("[auto-refresh] token 已更新");
  }
}

/** 触发一次刷新（如果没有正在进行的刷新） */
export function triggerRefresh(): void {
  if (savedGatewayToken && !activeRefreshPromise) {
    doRefresh(savedGatewayToken);
  }
}

function doRefresh(token: string): void {
  if (activeRefreshPromise) return;
  activeRefreshPromise = refreshAllYears(token).finally(() => {
    activeRefreshPromise = null;
  });
}

/**
 * fetchSheetWithPagination: 在多维表行数较多时进行分页拉取，并自动合并结果
 */
async function fetchSheetWithPagination(
  gatewayToken: string,
  fileId: string,
  sheetId: number,
  pageSize = 1000,
  maxRecords = 2000,
): Promise<unknown | null> {
  let allRecords: any[] = [];
  let offset = "";
  let lastResponse: any = null;

  while (allRecords.length < maxRecords) {
    const url = `${appBaseEndpoint}/base-proxy/v7/coop/dbsheet/${fileId}/sheets/${sheetId}/records`;
    let body: any = {
      prefer_id: false,
      page_size: pageSize,
    };
    if (offset) {
      body.offset = offset;
    }

    let pageResult: any = null;
    let success = false;

    for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: `gateway_token=${gatewayToken}` },
          body: JSON.stringify(body),
        });

        if (res.ok) {
          pageResult = await res.json();
          success = true;
          break;
        }

        const text = await res.text().catch(() => "");
        if (res.status === 403 && attempt < MAX_RETRIES - 1) {
          const delay = 1000 * (attempt + 1);
          console.warn(`[auto-refresh] file ${fileId} sheet ${sheetId} 403, 重试 ${attempt + 1}/${MAX_RETRIES} (${delay}ms)`);
          await new Promise(r => setTimeout(r, delay));
          continue;
        }

        const errMsg = `HTTP ${res.status}: ${text.slice(0, 150)}`;
        lastErrors[`file_${fileId}_sheet_${sheetId}`] = errMsg;
        console.warn(`[auto-refresh] file ${fileId} sheet ${sheetId}: ${errMsg}`);
        break;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        if (attempt < MAX_RETRIES - 1) {
          await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
          continue;
        }
        lastErrors[`file_${fileId}_sheet_${sheetId}`] = `NetworkError: ${errMsg}`;
        console.warn(`[auto-refresh] file ${fileId} sheet ${sheetId} 网络错误:`, errMsg);
        break;
      }
    }

    if (!success || !pageResult) {
      // 报错则退回单页，保留最后的有效全数据或返回 null
      break;
    }

    lastResponse = pageResult;
    const records = pageResult.detail?.records || pageResult.records || pageResult.data?.records || [];
    if (records.length === 0) {
      break;
    }

    allRecords = allRecords.concat(records);
    offset = pageResult.detail?.offset || pageResult.offset || pageResult.data?.offset || "";
    if (!offset) {
      break;
    }
  }

  if (allRecords.length === 0 && lastResponse === null) {
    return null;
  }

  // 组装回与 listRecords 结构完全吻合的标准响应
  return {
    code: 0,
    msg: "ok",
    data: {
      records: allRecords,
      offset: offset || null,
    },
  };
}

async function refreshYear(gatewayToken: string, cfg: YearConfig): Promise<CachedPayload | null> {
  // 需求多维表全量分页拉取（2026历史可能有 1100+ 条），其余表不用分页
  const [reqRes, milRes, riskRes] = await Promise.all([
    fetchSheetWithPagination(gatewayToken, cfg.fileId, cfg.sheets.requirements, 1000, 2000),
    fetchSheetWithPagination(gatewayToken, cfg.fileId, cfg.sheets.milestones, 200, 200),
    fetchSheetWithPagination(gatewayToken, cfg.fileId, cfg.sheets.risks, 50, 50),
  ]);

  if (reqRes || milRes || riskRes) {
    return {
      requirements: reqRes,
      milestones: milRes,
      risks: riskRes,
      ts: Date.now(),
    };
  }
  return null;
}

async function refreshAllYears(gatewayToken: string): Promise<void> {
  console.info("[auto-refresh] 开始全量刷新 2026, 2027 多数据源...");

  const [res2026, res2027] = await Promise.all([
    refreshYear(gatewayToken, YEAR_CONFIGS[2026]),
    refreshYear(gatewayToken, YEAR_CONFIGS[2027]),
  ]);

  if (res2026) {
    caches[2026] = res2026;
    console.info(`[auto-refresh] ✅ 2026 数据刷新成功 (${(res2026.requirements as any)?.data?.records?.length || 0} 行)`);
  }
  if (res2027) {
    caches[2027] = res2027;
    console.info(`[auto-refresh] ✅ 2027 数据刷新成功 (${(res2027.requirements as any)?.data?.records?.length || 0} 行)`);
  }

  if (!res2026 && !res2027) {
    console.warn("[auto-refresh] ⚠️ 两张数据源表刷新全部失败，保留旧缓存");
  }
}
