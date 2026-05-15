import { saveAs } from "file-saver";
import ExcelJS from "exceljs";

const formatQueryFields = (queryFields) => {
  if (!Array.isArray(queryFields) || queryFields.length === 0) {
    return "-";
  }

  return queryFields
    .map((field) => {
      if (typeof field === "string") {
        return field;
      }

      const name = field?.name ?? field?.key ?? "";
      const value = field?.value ?? "";
      return name || value ? `${name}: ${value}` : JSON.stringify(field);
    })
    .join(", ");
};

const exportItemsByHostToExcel = (items = []) => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Items");

  worksheet.columns = [
    { header: "№", key: "number", width: 6 },
    { header: "Host", key: "hostName", width: 28 },
    { header: "Name", key: "name", width: 45 },
    { header: "Key", key: "key", width: 45 },
    { header: "URL", key: "url", width: 55 },
    { header: "Query fields", key: "queryFields", width: 55 },
  ];

  worksheet.getRow(1).font = { bold: true, size: 12 };
  worksheet.getRow(1).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 12 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF4F81BD" },
    };
    cell.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  });

  items.forEach((item, index) => {
    const row = worksheet.addRow({
      number: index + 1,
      hostName: item?.hosts?.[0]?.name || item?.hosts?.[0]?.host || item?.hostName || "-",
      name: item?.name || "-",
      key: item?.key_ || "-",
      url: item?.url || "-",
      queryFields: formatQueryFields(item?.query_fields),
    });

    row.eachCell((cell) => {
      cell.alignment = { wrapText: true, vertical: "middle" };
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    });
  });

  worksheet.eachRow((row) => {
    row.eachCell((cell) => {
      cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
      };
    });
  });

  workbook.xlsx.writeBuffer().then((buffer) => {
    saveAs(
      new Blob([buffer], { type: "application/octet-stream" }),
      "ZabbixHostItems.xlsx",
    );
  });
};

export default exportItemsByHostToExcel;
