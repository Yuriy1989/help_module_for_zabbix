import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

const EXCEL_MAX_COLUMNS = 16384;
const STATIC_COLUMNS = 1;
const MAX_TIME_COLUMNS_PER_SHEET = EXCEL_MAX_COLUMNS - STATIC_COLUMNS;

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

export default async function exportTrendsMatrixToExcel(
  rawResult,
  hostName,
  rangeInfo
) {
  if (!rawResult || !rawResult.items || !rawResult.trendsByItemId) {
    throw new Error("Пустой результат, нечего выгружать");
  }

  const workbook = new ExcelJS.Workbook();
  const { items, trendsByItemId } = rawResult;
  const { from, till } = rangeInfo || {};
  const makeSheetName = makeSheetNameFactory();

  const allClocks = Array.from(
    new Set(
      items.flatMap((item) =>
        (Array.isArray(trendsByItemId[item.itemid]) ? trendsByItemId[item.itemid] : [])
          .map((trend) => Number(trend?.clock))
          .filter((clock) => Number.isFinite(clock) && clock > 0)
      )
    )
  ).sort((a, b) => a - b);

  if (!allClocks.length) {
    throw new Error("Нет трендов для матричной выгрузки");
  }

  let splitSheetsCount = 0;

  for (let i = 0; i < allClocks.length; i += MAX_TIME_COLUMNS_PER_SHEET) {
    const clockChunk = allClocks.slice(i, i + MAX_TIME_COLUMNS_PER_SHEET);
    if (i > 0) {
      splitSheetsCount += 1;
    }

    const suffix = allClocks.length > MAX_TIME_COLUMNS_PER_SHEET ? `_part${splitSheetsCount + 1}` : "";
    const sheet = workbook.addWorksheet(makeSheetName(`TrendMatrix${suffix}`));

    const headerRow = ["Item name", ...clockChunk.map((clock) => formatTs(clock))];
    sheet.addRow(headerRow);

    items.forEach((item) => {
      const trendMap = new Map(
        (Array.isArray(trendsByItemId[item.itemid]) ? trendsByItemId[item.itemid] : []).map(
          (trend) => [Number(trend?.clock), trend]
        )
      );

      const row = [
        toSafeString(item.name || item.key_ || item.itemid),
        ...clockChunk.map((clock) => {
          const trend = trendMap.get(clock);
          if (!trend) return "";

          const value = Number(trend?.value_avg);
          return Number.isNaN(value) ? toSafeString(trend?.value_avg) : value;
        }),
      ];

      sheet.addRow(row);
    });

    sheet.getColumn(1).width = 34;
    for (let col = 2; col <= headerRow.length; col += 1) {
      sheet.getColumn(col).width = 18;
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const safeHost = (hostName || "host").replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `zabbix_trends_matrix_${safeHost}_${from || ""}_${
    till || ""
  }.xlsx`;

  saveAs(new Blob([buffer], { type: "application/octet-stream" }), fileName);

  return {
    itemsCount: items.length,
    timePointsCount: allClocks.length,
    splitSheetsCount,
  };
}
