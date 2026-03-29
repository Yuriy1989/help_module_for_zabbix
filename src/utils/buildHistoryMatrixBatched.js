export default async function buildHistoryMatrixBatched({
  api,
  authToken,
  server,
  items,
  timeFrom,
  timeTill,
  chunkSize = 6,
  limitPerItem = 50000,
  concurrency = 2,
  onProgress,
}) {
  const safeItems = Array.isArray(items) ? items.filter((item) => item?.itemid) : [];

  if (!safeItems.length) {
    throw new Error("Нет выбранных item для history");
  }

  const totalParts = Math.ceil(safeItems.length / chunkSize);
  const valuesByItemId = {};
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

      if (!valuesByItemId[item.itemid]) {
        valuesByItemId[item.itemid] = {};
      }

      points.forEach((point) => {
        const clock = Number(point?.clock);
        if (!Number.isFinite(clock) || clock <= 0) {
          return;
        }

        clocksSet.add(clock);
        valuesByItemId[item.itemid][clock] = point?.value ?? "";
      });
    });
  }

  const clocks = Array.from(clocksSet).sort((a, b) => a - b);

  return {
    items: safeItems,
    clocks,
    valuesByItemId,
    totalParts,
  };
}
