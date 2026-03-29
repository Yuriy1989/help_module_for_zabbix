import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

const EXCEL_MAX_ROWS = 1048576;
const META_ROWS_BEFORE_DATA = 8;
const MAX_TREND_ROWS_PER_SHEET = EXCEL_MAX_ROWS - META_ROWS_BEFORE_DATA;

const toSafeString = (value) => {
  if (value === null || value === undefined) {
    return "";
  }

  const text = String(value);
  return text.length > 32767 ? text.slice(0, 32767) : text;
};

const formatTs = (ts) => {
  if (!ts) return "";

  const d = new Date(Number(ts) * 1000);
  const pad = (n) => String(n).padStart(2, "0");

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const makeSheetNameFactory = () => {
  const used = new Set();

  return (rawName) => {
    let base = rawName && String(rawName).trim() ? String(rawName) : "Sheet";
    base = base.replace(/[[\]*/\\?:]/g, "_").slice(0, 31);
    if (!base) base = "Sheet";

    let name = base;
    let counter = 1;

    while (used.has(name)) {
      const suffix = `_${counter++}`;
      name = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    }

    used.add(name);
    return name;
  };
};

export default async function exportTrendsToExcel(rawResult, hostName, rangeInfo) {
  if (!rawResult || !rawResult.items || !rawResult.trendsByItemId) {
    throw new Error("Пустой результат, нечего выгружать");
  }

  const workbook = new ExcelJS.Workbook();
  const { items, trendsByItemId } = rawResult;
  const { from, till } = rangeInfo || {};
  const fromStr = formatTs(from);
  const tillStr = formatTs(till);
  const makeSheetName = makeSheetNameFactory();

  let splitSheetsCount = 0;

  const overview = workbook.addWorksheet("Overview");
  overview.columns = [
    { header: "ItemID", key: "itemid", width: 18 },
    { header: "Item name", key: "name", width: 40 },
    { header: "Key", key: "key", width: 40 },
    { header: "Description", key: "description", width: 36 },
    { header: "Units", key: "units", width: 14 },
    { header: "Value type", key: "valueType", width: 12 },
    { header: "Trend points", key: "count", width: 14 },
    { header: "Total samples", key: "samples", width: 14 },
    { header: "Min", key: "min", width: 18 },
    { header: "Avg", key: "avg", width: 18 },
    { header: "Max", key: "max", width: 18 },
  ];

  items.forEach((item) => {
    const trends = Array.isArray(trendsByItemId[item.itemid])
      ? trendsByItemId[item.itemid]
      : [];

    let min = null;
    let max = null;
    let sumWeighted = 0;
    let totalSamples = 0;

    trends.forEach((trend) => {
      const valueMin = Number(trend?.value_min);
      const valueAvg = Number(trend?.value_avg);
      const valueMax = Number(trend?.value_max);
      const num = Number(trend?.num) || 0;

      if (!Number.isNaN(valueMin) && (min === null || valueMin < min)) {
        min = valueMin;
      }

      if (!Number.isNaN(valueMax) && (max === null || valueMax > max)) {
        max = valueMax;
      }

      if (!Number.isNaN(valueAvg) && num > 0) {
        sumWeighted += valueAvg * num;
        totalSamples += num;
      }
    });

    overview.addRow({
      itemid: toSafeString(item.itemid),
      name: toSafeString(item.name),
      key: toSafeString(item.key_),
      description: toSafeString(item.description),
      units: toSafeString(item.units),
      valueType: item.value_type ?? "",
      count: trends.length,
      samples: totalSamples,
      min,
      avg: totalSamples > 0 ? sumWeighted / totalSamples : "",
      max,
    });
  });

  items.forEach((item) => {
    const trends = Array.isArray(trendsByItemId[item.itemid])
      ? trendsByItemId[item.itemid]
      : [];

    const chunks = [];
    if (trends.length === 0) {
      chunks.push([]);
    } else {
      for (let i = 0; i < trends.length; i += MAX_TREND_ROWS_PER_SHEET) {
        chunks.push(trends.slice(i, i + MAX_TREND_ROWS_PER_SHEET));
      }
    }

    if (chunks.length > 1) {
      splitSheetsCount += chunks.length - 1;
    }

    chunks.forEach((chunk, index) => {
      const suffix = chunks.length > 1 ? `_part${index + 1}` : "";
      const sheet = workbook.addWorksheet(
        makeSheetName(`${item.name || item.key_ || item.itemid}${suffix}`)
      );

      sheet.columns = [
        { header: "Time", key: "time", width: 22 },
        { header: "Clock (unix)", key: "clock", width: 16 },
        { header: "Samples", key: "num", width: 14 },
        { header: "Min", key: "min", width: 18 },
        { header: "Avg", key: "avg", width: 18 },
        { header: "Max", key: "max", width: 18 },
      ];

      sheet.addRow(["Metric name", toSafeString(item.name)]);
      sheet.addRow(["Key", toSafeString(item.key_)]);
      sheet.addRow(["Description", toSafeString(item.description)]);
      sheet.addRow(["Units", toSafeString(item.units)]);
      sheet.addRow(["Value type", item.value_type ?? ""]);
      sheet.addRow(["Period", `${fromStr} - ${tillStr}`]);
      sheet.addRow([]);
      sheet.addRow(["Time", "Clock (unix)", "Samples", "Min", "Avg", "Max"]);

      chunk.forEach((trend) => {
        sheet.addRow([
          formatTs(trend?.clock),
          Number(trend?.clock) || "",
          Number(trend?.num) || "",
          Number(trend?.value_min),
          Number(trend?.value_avg),
          Number(trend?.value_max),
        ]);
      });
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const safeHost = (hostName || "host").replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `zabbix_trends_${safeHost}_${from || ""}_${till || ""}.xlsx`;

  saveAs(new Blob([buffer], { type: "application/octet-stream" }), fileName);

  return {
    itemsCount: items.length,
    splitSheetsCount,
  };
}
