const fs = require('fs');

// 2027 年里程碑表的典型矩阵表头字段 (行 = 月份，列 = 里程碑类型)
const mock2027Records = [
  {
    id: "rec123",
    fields: {
      "月份": "4月",
      "需求排期会计划完成日期": "2027/04/10",
      "需求排期会实际完成日期": "2027/04/11",
      "需求排期会进度": "正常",
      "需求排期会备注": "一切顺利",
      "架构评审计划完成日期": "2027/04/15",
      "架构评审实际完成日期": "",
      "架构评审进度": "进行中",
      "测试用例评审计划完成日期": "2027/04/20"
    }
  },
  {
    id: "rec124",
    fields: {
      "月份": "5月",
      "需求排期会计划完成日期": "2027/05/10",
      "需求排期会实际完成日期": "",
      "需求排期会进度": "未开始",
      "架构评审计划完成日期": "2027/05/15"
    }
  }
];

// 前端中的 parseMils 逻辑移植用于测试
function fld(r) {
  if (typeof r.fields === "string") { try { return JSON.parse(r.fields); } catch { return {}; } }
  return r.fields || {};
}
function str(v) {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.map(str).filter(Boolean).join(", ");
  return "";
}

function parseMils(records) {
  const result = [];
  if (records.length === 0) return result;

  const r0 = records[0];
  const f0 = fld(r0);
  const keys0 = Object.keys(f0);
  const monthKey = keys0.find(k => k === "月份" || k === "迭代月份" || k === "排期月度" || k === "月度");
  const is2027Matrix = !!monthKey || (!f0["里程碑"] && keys0.some(k => k.includes("计划完成日期") && !/^\d+月/.test(k)));

  console.log("is2027Matrix Detected:", is2027Matrix, "monthKey:", monthKey);

  if (is2027Matrix) {
    const actualMonthKey = monthKey || "月份";
    for (const r of records) {
      const f = fld(r);
      const rawMonth = str(f[actualMonthKey]) || str(f["里程碑"]);
      if (!rawMonth || !rawMonth.includes("月")) continue;
      const month = rawMonth.trim();

      const mileData = {};
      for (const [key, val] of Object.entries(f)) {
        if (key === actualMonthKey || key === "里程碑" || key === "id") continue;
        
        let mileName = "";
        let fieldType = null;
        
        if (key.endsWith("计划完成日期") || key.endsWith("计划完成时间")) {
          mileName = key.replace(/计划完成(日期|时间)$/, "");
          fieldType = "plan";
        } else if (key.endsWith("实际完成日期") || key.endsWith("实际完成时间")) {
          mileName = key.replace(/实际完成(日期|时间)$/, "");
          fieldType = "actual";
        } else if (key.endsWith("进度") || key.endsWith("状态")) {
          mileName = key.replace(/(进度|状态)$/, "");
          fieldType = "progress";
        } else if (key.endsWith("备注")) {
          mileName = key.replace(/备注$/, "");
          fieldType = "note";
        } else if (key.includes("计划") && !key.includes("实际") && !key.includes("进度") && !key.includes("备注")) {
          mileName = key.replace(/计划$/, "");
          fieldType = "plan";
        } else if (key.includes("实际") && !key.includes("进度") && !key.includes("备注")) {
          mileName = key.replace(/实际$/, "");
          fieldType = "actual";
        }

        if (mileName && fieldType) {
          mileName = mileName.trim();
          if (!mileData[mileName]) mileData[mileName] = { plan: "", actual: "", progress: "", note: "" };
          mileData[mileName][fieldType] = str(val);
        }
      }

      console.log(`Month [${month}] miles extracted:`, JSON.stringify(mileData, null, 2));

      for (const [mileName, d] of Object.entries(mileData)) {
        if (!d.plan) continue;
        const eventDate = (d.actual || d.plan || "").replace(/\//g, "-");
        let status = d.progress;
        if (!status && d.actual) status = "已完成";
        else if (!status && d.plan) status = "待完成";

        result.push({ id: r.id || "", name: mileName, month, status, eventDate, hasActual: !!d.actual, note: d.note });
      }
    }
  }
  return result;
}

const parsed = parseMils(mock2027Records);
console.log("Parsed Result Count:", parsed.length);
console.log("Parsed Result:", JSON.stringify(parsed, null, 2));
