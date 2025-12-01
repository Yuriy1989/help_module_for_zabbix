// src/utils/exportHistoryToExcel.js
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

/**
 * rawResult: {
 *   items: [...],
 *   historyByItemId: { [itemid]: [ { clock, value, ns, itemid }, ... ] }
 * }
 * hostName: имя хоста (для названия файла)
 * rangeInfo: { from, till } - unix time (секунды)
 */
export default function exportHistoryToExcel(rawResult, hostName, rangeInfo) {
  if (!rawResult || !rawResult.items || !rawResult.historyByItemId) {
    console.error("Пустой rawResult, нечего выгружать");
    return;
  }

  const workbook = XLSX.utils.book_new();

  const { items, historyByItemId } = rawResult;
  const { from, till } = rangeInfo || {};

  const formatTs = (ts) => {
    if (!ts) return "";
    const d = new Date(Number(ts) * 1000); // JS сам учтёт локальную таймзону
    const pad = (n) => String(n).padStart(2, "0");

    const year = d.getFullYear();
    const month = pad(d.getMonth() + 1);
    const day = pad(d.getDate());
    const hours = pad(d.getHours());
    const minutes = pad(d.getMinutes());
    const seconds = pad(d.getSeconds());

    return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
  };

  const fromStr = formatTs(from);
  const tillStr = formatTs(till);

  // --- 1. Лист Overview со сводкой по метрикам ---
  const overviewRows = [
    [
      "ItemID",
      "Item name",
      "Key",
      "Description",
      "Units",
      "Value type",
      "Points",
      "Min",
      "Avg",
      "Max",
    ],
  ];

  items.forEach((item) => {
    const hist = historyByItemId[item.itemid] || [];
    const count = hist.length;

    let min = null;
    let max = null;
    let sum = 0;
    let num = 0;

    hist.forEach((h) => {
      const v = Number(h.value);
      if (Number.isNaN(v)) return;
      if (min === null || v < min) min = v;
      if (max === null || v > max) max = v;
      sum += v;
      num += 1;
    });

    const avg = num > 0 ? sum / num : null;

    overviewRows.push([
      item.itemid,
      item.name || "",
      item.key_ || "",
      item.description || "",
      item.units || "",
      item.value_type,
      count,
      min,
      avg,
      max,
    ]);
  });

  const overviewSheet = XLSX.utils.aoa_to_sheet(overviewRows);
  XLSX.utils.book_append_sheet(workbook, overviewSheet, "Overview");

  // --- 2. По листу на каждый item ---
  // следим за уже занятыми именами листов, чтобы не ловить ошибку "already exists"
  const usedSheetNames = new Set();

  const makeUniqueSheetName = (rawName) => {
    let base =
      rawName && String(rawName).trim().length ? String(rawName) : "Sheet";

    // убираем запрещённые символы и ограничиваем длину
    base = base.replace(/[\[\]\*\/\\\?\:]/g, "_").slice(0, 31);
    if (!base) base = "Sheet";

    let name = base;
    let counter = 1;

    // если имя уже занято, добавляем _1, _2, ...
    while (usedSheetNames.has(name)) {
      const suffix = `_${counter++}`;
      const maxBaseLen = 31 - suffix.length;
      name = base.slice(0, maxBaseLen) + suffix;
    }

    usedSheetNames.add(name);
    return name;
  };

  items.forEach((item) => {
    const hist = historyByItemId[item.itemid] || [];

    const rows = [];

    // Шапка с описанием
    rows.push(["Metric name", item.name || ""]);
    rows.push(["Key", item.key_ || ""]);
    rows.push(["Description", item.description || ""]);
    rows.push(["Units", item.units || ""]);
    rows.push(["Value type", item.value_type]);
    rows.push(["Period", `${fromStr} — ${tillStr}`]);
    rows.push([]); // пустая строка
    rows.push(["Time", "Clock (unix)", "Value"]);

    // Данные
    hist.forEach((h) => {
      rows.push([formatTs(h.clock), Number(h.clock), h.value]);
    });

    const sheet = XLSX.utils.aoa_to_sheet(rows);

    const baseName = item.name || item.key_ || `item_${item.itemid}`;
    const sheetName = makeUniqueSheetName(baseName);

    XLSX.utils.book_append_sheet(workbook, sheet, sheetName);
  });

  // --- 3. Сохраняем файл ---
  const wbout = XLSX.write(workbook, { bookType: "xlsx", type: "array" });

  const prettyHost = (hostName || "host").replace(/[^a-zA-Z0-9_\-]/g, "_");
  const fileName = `zabbix_history_${prettyHost}_${from || ""}_${
    till || ""
  }.xlsx`;

  const blob = new Blob([wbout], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8",
  });

  saveAs(blob, fileName);
}
