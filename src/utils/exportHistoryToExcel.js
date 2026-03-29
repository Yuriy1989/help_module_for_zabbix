// src/utils/exportHistoryToExcel.js
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

const EXCEL_MAX_ROWS = 1048576;
const EXCEL_MAX_CELL_TEXT_LENGTH = 32767;
const META_ROWS_BEFORE_DATA = 8;
const MAX_HISTORY_ROWS_PER_SHEET = EXCEL_MAX_ROWS - META_ROWS_BEFORE_DATA;
const OVERVIEW_SHEET_NAME = "Overview";

const toSafeString = (value) => {
  if (value === null || value === undefined) {
    return "";
  }

  const text = String(value);
  return text.length > EXCEL_MAX_CELL_TEXT_LENGTH
    ? text.slice(0, EXCEL_MAX_CELL_TEXT_LENGTH)
    : text;
};

const toSafeCellValue = (value) => {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "string") {
    return toSafeString(value);
  }

  return value;
};

const formatTs = (ts) => {
  if (!ts) return "";

  const d = new Date(Number(ts) * 1000);
  const pad = (n) => String(n).padStart(2, "0");

  const year = d.getFullYear();
  const month = pad(d.getMonth() + 1);
  const day = pad(d.getDate());
  const hours = pad(d.getHours());
  const minutes = pad(d.getMinutes());
  const seconds = pad(d.getSeconds());

  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
};

const makeSheetNameFactory = () => {
  const usedSheetNames = new Set();

  return (rawName) => {
    let base =
      rawName && String(rawName).trim().length ? String(rawName) : "Sheet";

    base = base.replace(/[[\]*/\\?:]/g, "_").slice(0, 31);
    if (!base) {
      base = "Sheet";
    }

    let name = base;
    let counter = 1;

    while (usedSheetNames.has(name)) {
      const suffix = `_${counter++}`;
      const maxBaseLen = 31 - suffix.length;
      name = `${base.slice(0, maxBaseLen)}${suffix}`;
    }

    usedSheetNames.add(name);
    return name;
  };
};

/**
 * rawResult: {
 *   items: [...],
 *   historyByItemId: { [itemid]: [ { clock, value, ns, itemid }, ... ] }
 * }
 * hostName: имя хоста (для названия файла)
 * rangeInfo: { from, till } - unix time (секунды)
 */
export default async function exportHistoryToExcel(
  rawResult,
  hostName,
  rangeInfo,
  options = {}
) {
  if (!rawResult || !rawResult.items || !rawResult.historyByItemId) {
    throw new Error("Пустой rawResult, нечего выгружать");
  }

  const workbook = new ExcelJS.Workbook();
  const { items, historyByItemId } = rawResult;
  const { from, till } = rangeInfo || {};
  const { fileNamePrefix = "zabbix_history", fileNameSuffix = "" } = options;
  const fromStr = formatTs(from);
  const tillStr = formatTs(till);
  const makeUniqueSheetName = makeSheetNameFactory();

  let splitSheetsCount = 0;

  const overviewSheet = workbook.addWorksheet(OVERVIEW_SHEET_NAME);
  overviewSheet.columns = [
    { header: "ItemID", key: "itemid", width: 18 },
    { header: "Item name", key: "name", width: 40 },
    { header: "Key", key: "key", width: 38 },
    { header: "Description", key: "description", width: 36 },
    { header: "Units", key: "units", width: 14 },
    { header: "Value type", key: "valueType", width: 12 },
    { header: "Points", key: "points", width: 12 },
    { header: "Min", key: "min", width: 18 },
    { header: "Avg", key: "avg", width: 18 },
    { header: "Max", key: "max", width: 18 },
  ];

  items.forEach((item) => {
    const hist = Array.isArray(historyByItemId[item.itemid])
      ? historyByItemId[item.itemid]
      : [];

    let min = null;
    let max = null;
    let sum = 0;
    let num = 0;

    hist.forEach((h) => {
      const v = Number(h?.value);
      if (Number.isNaN(v)) return;

      if (min === null || v < min) min = v;
      if (max === null || v > max) max = v;
      sum += v;
      num += 1;
    });

    overviewSheet.addRow({
      itemid: toSafeString(item.itemid),
      name: toSafeString(item.name),
      key: toSafeString(item.key_),
      description: toSafeString(item.description),
      units: toSafeString(item.units),
      valueType: item.value_type ?? "",
      points: hist.length,
      min,
      avg: num > 0 ? sum / num : "",
      max,
    });
  });

  items.forEach((item) => {
    const hist = Array.isArray(historyByItemId[item.itemid])
      ? historyByItemId[item.itemid]
      : [];

    const chunks = [];
    if (hist.length === 0) {
      chunks.push([]);
    } else {
      for (let i = 0; i < hist.length; i += MAX_HISTORY_ROWS_PER_SHEET) {
        chunks.push(hist.slice(i, i + MAX_HISTORY_ROWS_PER_SHEET));
      }
    }

    if (chunks.length > 1) {
      splitSheetsCount += chunks.length - 1;
    }

    chunks.forEach((chunk, index) => {
      const baseName = item.name || item.key_ || `item_${item.itemid}`;
      const suffix = chunks.length > 1 ? `_part${index + 1}` : "";
      const sheetName = makeUniqueSheetName(`${baseName}${suffix}`);
      const sheet = workbook.addWorksheet(sheetName);

      sheet.columns = [
        { header: "Time", key: "time", width: 22 },
        { header: "Clock (unix)", key: "clock", width: 16 },
        { header: "Value", key: "value", width: 24 },
      ];

      sheet.addRow(["Metric name", toSafeString(item.name)]);
      sheet.addRow(["Key", toSafeString(item.key_)]);
      sheet.addRow(["Description", toSafeString(item.description)]);
      sheet.addRow(["Units", toSafeString(item.units)]);
      sheet.addRow(["Value type", toSafeCellValue(item.value_type)]);
      sheet.addRow(["Period", `${fromStr} - ${tillStr}`]);
      sheet.addRow([]);
      sheet.addRow(["Time", "Clock (unix)", "Value"]);

      chunk.forEach((point) => {
        sheet.addRow([
          formatTs(point?.clock),
          Number(point?.clock) || "",
          toSafeCellValue(point?.value),
        ]);
      });
    });
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const prettyHost = (hostName || "host").replace(/[^a-zA-Z0-9_-]/g, "_");
  const safeSuffix = fileNameSuffix ? `_${fileNameSuffix}` : "";
  const fileName = `${fileNamePrefix}_${prettyHost}_${from || ""}_${
    till || ""
  }${safeSuffix}.xlsx`;

  saveAs(
    new Blob([buffer], { type: "application/octet-stream" }),
    fileName
  );

  return {
    itemsCount: items.length,
    splitSheetsCount,
  };
}
