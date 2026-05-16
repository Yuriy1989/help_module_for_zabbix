import * as XLSX from "xlsx";
import { SEVERITY_LABELS, URL_ZABBIX } from "./constants";

const buildZabbixEventUrl = (alert) =>
  `${URL_ZABBIX}/tr_events.php?triggerid=${alert.objectid}&eventid=${alert.eventid}`;

export const exportAnalysisAlertsToExcel = (alerts, formatDate) => {
  const rows = alerts.map((alert) => ({
    Дата: formatDate(alert.clock),
    Сервис: alert.serviceName || "-",
    Host: alert.hostName || "-",
    "Host description": alert.hostDescription || "-",
    "Trigger description": alert.triggerDescription || "-",
    "Trigger comments": alert.triggerComments || "-",
    "Уровень важности": SEVERITY_LABELS[alert.severity] || alert.severity,
    "Название алерта": alert.name || "-",
    EventID: alert.eventid || "-",
    TriggerID: alert.triggerId || alert.objectid || "-",
    "Ссылка на Zabbix": buildZabbixEventUrl(alert),
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Alert Details");
  XLSX.writeFile(workbook, "alert_details.xlsx");
};

export const exportAnalysisSummaryToExcel = (rows) => {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Alerts Summary");
  XLSX.writeFile(workbook, "alerts_summary.xlsx");
};
