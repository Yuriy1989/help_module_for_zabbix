import { saveAs } from "file-saver";

const YIELD_EVERY_ROWS = 5;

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

async function writeCsvWithStream({
  fileName,
  items,
  clocks,
  valuesByItemId,
  onProgress,
}) {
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

    let headerLine = escapeCsvValue("Item name");
    for (let i = 0; i < clocks.length; i += 1) {
      headerLine += `;${escapeCsvValue(formatTs(clocks[i]))}`;
    }
    await writable.write(`${headerLine}\n`);

    for (let rowIndex = 0; rowIndex < items.length; rowIndex += 1) {
      const item = items[rowIndex];
      const valueMap = valuesByItemId[item.itemid] || {};

      let rowLine = escapeCsvValue(item.name || item.key_ || item.itemid);
      for (let i = 0; i < clocks.length; i += 1) {
        rowLine += `;${escapeCsvValue(valueMap[clocks[i]] ?? "")}`;
      }

      await writable.write(`${rowLine}\n`);

      if (rowIndex % YIELD_EVERY_ROWS === 0) {
        onProgress?.({
          processedRows: rowIndex + 1,
          totalRows: items.length,
        });
        await waitForUi();
      }
    }

    await writable.close();
  } catch (error) {
    await writable.abort();
    throw error;
  }
}

async function writeCsvWithBlob({
  fileName,
  items,
  clocks,
  valuesByItemId,
  onProgress,
}) {
  const blobParts = [];
  blobParts.push("\uFEFF");

  let headerLine = escapeCsvValue("Item name");
  for (let i = 0; i < clocks.length; i += 1) {
    headerLine += `;${escapeCsvValue(formatTs(clocks[i]))}`;
  }
  blobParts.push(`${headerLine}\n`);

  for (let rowIndex = 0; rowIndex < items.length; rowIndex += 1) {
    const item = items[rowIndex];
    const valueMap = valuesByItemId[item.itemid] || {};

    let rowLine = escapeCsvValue(item.name || item.key_ || item.itemid);
    for (let i = 0; i < clocks.length; i += 1) {
      rowLine += `;${escapeCsvValue(valueMap[clocks[i]] ?? "")}`;
    }
    blobParts.push(`${rowLine}\n`);

    if (rowIndex % YIELD_EVERY_ROWS === 0) {
      onProgress?.({
        processedRows: rowIndex + 1,
        totalRows: items.length,
      });
      await waitForUi();
    }
  }

  saveAs(
    new Blob(blobParts, { type: "text/csv;charset=utf-8;" }),
    fileName
  );
}

export default async function exportMatrixToCsv(
  matrix,
  fileName,
  options = {}
) {
  if (!matrix?.items?.length || !matrix?.clocks?.length) {
    throw new Error("Таблица не подготовлена");
  }

  const { onProgress } = options;
  const { items, clocks, valuesByItemId } = matrix;

  try {
    if (supportsStreamingSave()) {
      await writeCsvWithStream({
        fileName,
        items,
        clocks,
        valuesByItemId,
        onProgress,
      });
      return;
    }
  } catch (error) {
    if (error?.name === "AbortError") {
      throw error;
    }
    console.warn("Streaming CSV save failed, fallback to Blob export", error);
  }

  await writeCsvWithBlob({
    fileName,
    items,
    clocks,
    valuesByItemId,
    onProgress,
  });
}
