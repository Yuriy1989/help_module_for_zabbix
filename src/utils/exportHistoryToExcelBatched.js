import { saveAs } from "file-saver";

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

export default async function exportHistoryToExcelBatched({
  api,
  authToken,
  server,
  items,
  timeFrom,
  timeTill,
  hostName,
  chunkSize = 6,
  limitPerItem = 50000,
  concurrency = 2,
  onProgress,
}) {
  const safeItems = Array.isArray(items) ? items.filter((item) => item?.itemid) : [];

  if (!safeItems.length) {
    throw new Error("Нет выбранных item для history-выгрузки");
  }

  const totalParts = Math.ceil(safeItems.length / chunkSize);
  const historyStoreByItemId = new Map();
  const clocksSet = new Set();

  for (let i = 0; i < safeItems.length; i += chunkSize) {
    const batchItems = safeItems.slice(i, i + chunkSize);
    const partNumber = Math.floor(i / chunkSize) + 1;

    onProgress?.({
      partNumber,
      totalParts,
      currentItems: batchItems.length,
      processedItems: i,
      totalItems: safeItems.length,
    });

    const historyResult = await api.getItemsHistoryForPeriod(
      authToken,
      server,
      batchItems,
      timeFrom,
      timeTill,
      {
        concurrency,
        limitPerItem,
      }
    );

    batchItems.forEach((item) => {
      const points = Array.isArray(historyResult.historyByItemId[item.itemid])
        ? historyResult.historyByItemId[item.itemid]
        : [];

      if (!historyStoreByItemId.has(item.itemid)) {
        historyStoreByItemId.set(item.itemid, new Map());
      }

      const itemStore = historyStoreByItemId.get(item.itemid);

      points.forEach((point) => {
        const clock = Number(point?.clock);
        if (!Number.isFinite(clock) || clock <= 0) {
          return;
        }

        clocksSet.add(clock);
        itemStore.set(clock, point?.value ?? "");
      });
    });
  }

  const clocks = Array.from(clocksSet).sort((a, b) => a - b);
  if (!clocks.length) {
    throw new Error("Нет history-данных для выгрузки");
  }

  const blobParts = [];
  blobParts.push("\uFEFF");
  blobParts.push(
    ["Item name", ...clocks.map((clock) => formatTs(clock))]
      .map(escapeCsvValue)
      .join(";") + "\n"
  );

  safeItems.forEach((item) => {
    const itemStore = historyStoreByItemId.get(item.itemid) || new Map();
    const row = [
      item.name || item.key_ || item.itemid,
      ...clocks.map((clock) => itemStore.get(clock) ?? ""),
    ];
    blobParts.push(row.map(escapeCsvValue).join(";") + "\n");
  });

  const safeHost = (hostName || "host").replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `zabbix_history_table_${safeHost}_${timeFrom || ""}_${
    timeTill || ""
  }.csv`;

  saveAs(
    new Blob(blobParts, { type: "text/csv;charset=utf-8;" }),
    fileName
  );

  return {
    exportedParts: totalParts,
    itemsCount: safeItems.length,
    timePointsCount: clocks.length,
    splitSheetsCount: 0,
  };
}
