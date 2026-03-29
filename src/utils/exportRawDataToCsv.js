import { saveAs } from "file-saver";

const YIELD_EVERY_ROWS = 100;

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

const escapeCsvValue = (value) => {
  const text = toSafeString(value);
  return `"${text.replace(/"/g, '""')}"`;
};

const waitForUi = () =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

const supportsStreamingSave = () =>
  typeof window !== "undefined" &&
  typeof window.showSaveFilePicker === "function";

const buildHistoryHeader = () =>
  [
    "Item name",
    "Key",
    "ItemID",
    "Timestamp",
    "Clock",
    "Value",
  ].map(escapeCsvValue).join(";");

const buildTrendsHeader = () =>
  [
    "Item name",
    "Key",
    "ItemID",
    "Timestamp",
    "Clock",
    "Samples",
    "Value min",
    "Value avg",
    "Value max",
  ].map(escapeCsvValue).join(";");

const createHistoryRowWriter = (matrix) => {
  const items = Array.isArray(matrix?.items) ? matrix.items : [];

  const totalRows = items.reduce((sum, item) => {
    const valueMap = matrix?.valuesByItemId?.[item.itemid] || {};
    return sum + Object.keys(valueMap).length;
  }, 0);

  async function* rows() {
    for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
      const item = items[itemIndex];
      const valueMap = matrix?.valuesByItemId?.[item.itemid] || {};
      const clocks = Object.keys(valueMap)
        .map((clock) => Number(clock))
        .filter((clock) => Number.isFinite(clock) && clock > 0)
        .sort((a, b) => a - b);

      for (let clockIndex = 0; clockIndex < clocks.length; clockIndex += 1) {
        const clock = clocks[clockIndex];
        const row = [
          item.name || item.key_ || item.itemid,
          item.key_ || "",
          item.itemid,
          formatTs(clock),
          clock,
          valueMap[clock] ?? "",
        ];

        yield row.map(escapeCsvValue).join(";");
      }
    }
  }

  return {
    headerLine: buildHistoryHeader(),
    rows,
    totalRows,
  };
};

const createTrendRowWriter = (trendResult) => {
  const items = Array.isArray(trendResult?.items) ? trendResult.items : [];
  const trendsByItemId = trendResult?.trendsByItemId || {};

  const totalRows = items.reduce((sum, item) => {
    const trends = Array.isArray(trendsByItemId[item.itemid])
      ? trendsByItemId[item.itemid]
      : [];
    return sum + trends.length;
  }, 0);

  async function* rows() {
    for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
      const item = items[itemIndex];
      const trends = Array.isArray(trendsByItemId[item.itemid])
        ? trendsByItemId[item.itemid]
        : [];

      for (let trendIndex = 0; trendIndex < trends.length; trendIndex += 1) {
        const trend = trends[trendIndex];
        const clock = Number(trend?.clock);
        const row = [
          item.name || item.key_ || item.itemid,
          item.key_ || "",
          item.itemid,
          formatTs(clock),
          Number.isFinite(clock) ? clock : "",
          trend?.num ?? "",
          trend?.value_min ?? "",
          trend?.value_avg ?? "",
          trend?.value_max ?? "",
        ];

        yield row.map(escapeCsvValue).join(";");
      }
    }
  }

  return {
    headerLine: buildTrendsHeader(),
    rows,
    totalRows,
  };
};

async function writeLinesWithStream({ fileName, headerLine, rows, totalRows, onProgress }) {
  const fileHandle = await window.showSaveFilePicker({
    suggestedName: fileName,
    types: [
      {
        description: "CSV files",
        accept: {
          "text/csv": [".csv"],
        },
      },
    ],
  });

  const writable = await fileHandle.createWritable();

  try {
    await writable.write("\uFEFF");
    await writable.write(`${headerLine}\n`);

    let processedRows = 0;
    for await (const rowLine of rows()) {
      await writable.write(`${rowLine}\n`);
      processedRows += 1;

      if (processedRows % YIELD_EVERY_ROWS === 0) {
        onProgress?.({ processedRows, totalRows });
        await waitForUi();
      }
    }

    onProgress?.({ processedRows: totalRows, totalRows });
    await writable.close();
  } catch (error) {
    await writable.abort();
    throw error;
  }
}

async function writeLinesWithBlob({ fileName, headerLine, rows, totalRows, onProgress }) {
  const blobParts = ["\uFEFF", `${headerLine}\n`];
  let processedRows = 0;

  for await (const rowLine of rows()) {
    blobParts.push(`${rowLine}\n`);
    processedRows += 1;

    if (processedRows % YIELD_EVERY_ROWS === 0) {
      onProgress?.({ processedRows, totalRows });
      await waitForUi();
    }
  }

  onProgress?.({ processedRows: totalRows, totalRows });
  saveAs(
    new Blob(blobParts, { type: "text/csv;charset=utf-8;" }),
    fileName
  );
}

export default async function exportRawDataToCsv(payload, options = {}) {
  const { mode, fileName, onProgress } = options;

  if (mode !== "history" && mode !== "trends") {
    throw new Error("Неизвестный режим выгрузки сырых данных");
  }

  const writer =
    mode === "history"
      ? createHistoryRowWriter(payload)
      : createTrendRowWriter(payload);

  if (!writer.totalRows) {
    throw new Error("Нет данных для выгрузки");
  }

  try {
    if (supportsStreamingSave()) {
      await writeLinesWithStream({
        fileName,
        headerLine: writer.headerLine,
        rows: writer.rows,
        totalRows: writer.totalRows,
        onProgress,
      });
      return;
    }
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    console.warn("Streaming raw CSV save failed, fallback to Blob export", error);
  }

  await writeLinesWithBlob({
    fileName,
    headerLine: writer.headerLine,
    rows: writer.rows,
    totalRows: writer.totalRows,
    onProgress,
  });
}
