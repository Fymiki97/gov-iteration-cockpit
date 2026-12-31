import {
  getDbsheetCache,
  getAutoRefreshStatus,
  activateAutoRefresh,
  waitForRefresh,
  triggerRefresh,
} from "~/utils/dbsheet-cache";

export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const yearQuery = parseInt(String(query.year || ""), 10);
  const targetYear = (yearQuery === 2026 || yearQuery === 2027) ? yearQuery : 2027;

  const cookieHeader = getRequestHeader(event, "cookie") ?? "";
  const match = cookieHeader.match(/(?:^|;\s*)gateway_token=([^;]+)/);
  if (match) {
    const config = useRuntimeConfig(event);
    const endpoint = (config.appBaseEndpoint as string) || "https://o.wpsgo.com/app/app-base";
    activateAutoRefresh(match[1], endpoint);
  }

  let data = getDbsheetCache(targetYear);
  const status = getAutoRefreshStatus();

  // 没有对应缓存且有 token → 等待当前刷新完成（最多 20 秒）
  if (!data && status.hasToken) {
    triggerRefresh();
    await waitForRefresh(20_000, targetYear);
    data = getDbsheetCache(targetYear);
  }

  if (!data) {
    const errorDetails = {
      error: status.hasToken ? "refresh_failed" : "no_token",
      status,
      targetYear,
      timestamp: Date.now()
    };
    return errorDetails;
  }

  setResponseHeader(event, "X-Data-Age", String(Date.now() - data.ts));
  setResponseHeader(event, "X-Auto-Refresh", status.isRunning ? "active" : "inactive");
  setResponseHeader(event, "X-Data-Year", String(targetYear));
  return data;
});
