import { useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  ConfigProvider,
  DatePicker,
  Divider,
  Input,
  Segmented,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  message,
  theme,
} from "antd";
import DownloadForOfflineIcon from "@mui/icons-material/DownloadForOffline";
import SearchIcon from "@mui/icons-material/Search";

import { api } from "../utils/Api";
import { TOKEN, ZABBIX_SERVER } from "../utils/constants";
import buildHistoryMatrixBatched from "../utils/buildHistoryMatrixBatched";
import exportMatrixToCsv from "../utils/exportMatrixToCsv";
import exportRawDataToCsv from "../utils/exportRawDataToCsv";
import "./reportError.css";

const { Text, Title } = Typography;
const { RangePicker } = DatePicker;

const TREND_SUPPORTED_VALUE_TYPES = new Set(["0", "3"]);
const VALUE_TYPE_OPTIONS = [
  { value: "0", label: "0 - float" },
  { value: "1", label: "1 - char" },
  { value: "2", label: "2 - log" },
  { value: "3", label: "3 - unsigned" },
  { value: "4", label: "4 - text" },
];

const formatTs = (ts) => {
  if (!ts) return "";

  const d = new Date(Number(ts) * 1000);
  const pad = (n) => String(n).padStart(2, "0");

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(
    d.getDate()
  )} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

const buildTrendMatrix = (rawResult) => {
  if (!rawResult?.items?.length || !rawResult?.trendsByItemId) {
    return null;
  }

  const clocksSet = new Set();
  const valuesByItemId = {};

  rawResult.items.forEach((item) => {
    const trends = Array.isArray(rawResult.trendsByItemId[item.itemid])
      ? rawResult.trendsByItemId[item.itemid]
      : [];

    valuesByItemId[item.itemid] = {};

    trends.forEach((trend) => {
      const clock = Number(trend?.clock);
      if (!Number.isFinite(clock) || clock <= 0) {
        return;
      }

      clocksSet.add(clock);
      valuesByItemId[item.itemid][clock] = trend?.value_avg ?? "";
    });
  });

  return {
    items: rawResult.items,
    clocks: Array.from(clocksSet).sort((a, b) => a - b),
    valuesByItemId,
  };
};

const RAW_PREVIEW_LIMIT = 200;

const ReportTrends = () => {
  const [hosts, setHosts] = useState([]);
  const [hostsLoading, setHostsLoading] = useState(false);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [csvLoading, setCsvLoading] = useState(false);

  const [selectedHostId, setSelectedHostId] = useState(null);
  const [selectedHostName, setSelectedHostName] = useState(null);
  const [range, setRange] = useState([]);
  const [dataMode, setDataMode] = useState(null);

  const [items, setItems] = useState([]);
  const [selectedItemIds, setSelectedItemIds] = useState([]);
  const [itemFilterText, setItemFilterText] = useState("");
  const [itemFilterValueTypes, setItemFilterValueTypes] = useState([]);
  const [showOnlyTrendable, setShowOnlyTrendable] = useState(true);
  const [tableNameFilter, setTableNameFilter] = useState("");
  const [tableKeyFilter, setTableKeyFilter] = useState("");
  const [tableTrendFilter, setTableTrendFilter] = useState([]);

  const [trendResult, setTrendResult] = useState(null);
  const [historyMatrix, setHistoryMatrix] = useState(null);
  const [lastRange, setLastRange] = useState({ from: null, till: null });
  const [previewMode, setPreviewMode] = useState("matrix");

  const hostOptions = useMemo(
    () =>
      (hosts || []).map((host) => ({
        value: host.hostid,
        label: host.name || host.host,
      })),
    [hosts]
  );

  const filteredItems = useMemo(() => {
    const search = itemFilterText.trim().toLowerCase();

    return items.filter((item) => {
      const matchesSearch =
        !search ||
        String(item?.name || "")
          .toLowerCase()
          .includes(search) ||
        String(item?.key_ || "")
          .toLowerCase()
          .includes(search) ||
        String(item?.itemid || "")
          .toLowerCase()
          .includes(search);

      const matchesValueType =
        itemFilterValueTypes.length === 0 ||
        itemFilterValueTypes.includes(String(item?.value_type));

      const matchesTrendable =
        !showOnlyTrendable ||
        TREND_SUPPORTED_VALUE_TYPES.has(String(item?.value_type));

      return matchesSearch && matchesValueType && matchesTrendable;
    });
  }, [items, itemFilterText, itemFilterValueTypes, showOnlyTrendable]);

  const itemRows = useMemo(
    () =>
      items.map((item) => ({
        key: item.itemid,
        itemid: item.itemid,
        name: item.name || "",
        key_: item.key_ || "",
        description: item.description || "",
        units: item.units || "",
        value_type: item.value_type,
        isTrendSupported: TREND_SUPPORTED_VALUE_TYPES.has(
          String(item?.value_type)
        ),
      })),
    [items]
  );

  const trendMatrix = useMemo(() => buildTrendMatrix(trendResult), [trendResult]);
  const activeMatrix = dataMode === "history" ? historyMatrix : trendMatrix;

  const previewClocks = useMemo(
    () => (activeMatrix?.clocks || []).slice(0, 20),
    [activeMatrix]
  );

  const previewColumns = useMemo(
    () => [
      {
        title: "Item name",
        dataIndex: "name",
        key: "name",
        fixed: "left",
        width: 260,
      },
      ...previewClocks.map((clock) => ({
        title: formatTs(clock),
        dataIndex: String(clock),
        key: String(clock),
        width: 170,
        ellipsis: true,
      })),
    ],
    [previewClocks]
  );

  const previewRows = useMemo(() => {
    if (!activeMatrix?.items?.length) {
      return [];
    }

    return activeMatrix.items.map((item) => {
      const valueMap = activeMatrix.valuesByItemId?.[item.itemid] || {};
      return {
        key: item.itemid,
        name: item.name || item.key_ || item.itemid,
        ...Object.fromEntries(
          previewClocks.map((clock) => [String(clock), valueMap[clock] ?? ""])
        ),
      };
    });
  }, [activeMatrix, previewClocks]);

  const rawPreviewColumns = useMemo(() => {
    if (dataMode === "history") {
      return [
        {
          title: "Item name",
          dataIndex: "name",
          key: "name",
          width: 260,
          ellipsis: true,
        },
        {
          title: "Key",
          dataIndex: "key_",
          key: "key_",
          width: 260,
          ellipsis: true,
        },
        {
          title: "Time",
          dataIndex: "time",
          key: "time",
          width: 180,
        },
        {
          title: "Value",
          dataIndex: "value",
          key: "value",
          width: 180,
          ellipsis: true,
        },
      ];
    }

    return [
      {
        title: "Item name",
        dataIndex: "name",
        key: "name",
        width: 260,
        ellipsis: true,
      },
      {
        title: "Key",
        dataIndex: "key_",
        key: "key_",
        width: 260,
        ellipsis: true,
      },
      {
        title: "Time",
        dataIndex: "time",
        key: "time",
        width: 180,
      },
      {
        title: "Min",
        dataIndex: "value_min",
        key: "value_min",
        width: 120,
      },
      {
        title: "Avg",
        dataIndex: "value_avg",
        key: "value_avg",
        width: 120,
      },
      {
        title: "Max",
        dataIndex: "value_max",
        key: "value_max",
        width: 120,
      },
      {
        title: "Samples",
        dataIndex: "num",
        key: "num",
        width: 100,
      },
    ];
  }, [dataMode]);

  const rawPreviewRows = useMemo(() => {
    if (dataMode === "history") {
      if (!historyMatrix?.items?.length) {
        return [];
      }

      const rows = [];
      for (let itemIndex = 0; itemIndex < historyMatrix.items.length; itemIndex += 1) {
        const item = historyMatrix.items[itemIndex];
        const valueMap = historyMatrix.valuesByItemId?.[item.itemid] || {};
        const clocks = Object.keys(valueMap)
          .map((clock) => Number(clock))
          .filter((clock) => Number.isFinite(clock) && clock > 0)
          .sort((a, b) => a - b);

        for (let clockIndex = 0; clockIndex < clocks.length; clockIndex += 1) {
          const clock = clocks[clockIndex];
          rows.push({
            key: `${item.itemid}_${clock}`,
            name: item.name || item.key_ || item.itemid,
            key_: item.key_ || "",
            time: formatTs(clock),
            value: valueMap[clock] ?? "",
          });

          if (rows.length >= RAW_PREVIEW_LIMIT) {
            return rows;
          }
        }
      }

      return rows;
    }

    if (!trendResult?.items?.length || !trendResult?.trendsByItemId) {
      return [];
    }

    const rows = [];
    for (let itemIndex = 0; itemIndex < trendResult.items.length; itemIndex += 1) {
      const item = trendResult.items[itemIndex];
      const trends = Array.isArray(trendResult.trendsByItemId[item.itemid])
        ? trendResult.trendsByItemId[item.itemid]
        : [];

      for (let trendIndex = 0; trendIndex < trends.length; trendIndex += 1) {
        const trend = trends[trendIndex];
        rows.push({
          key: `${item.itemid}_${trend.clock}_${trendIndex}`,
          name: item.name || item.key_ || item.itemid,
          key_: item.key_ || "",
          time: formatTs(trend?.clock),
          value_min: trend?.value_min ?? "",
          value_avg: trend?.value_avg ?? "",
          value_max: trend?.value_max ?? "",
          num: trend?.num ?? "",
        });

        if (rows.length >= RAW_PREVIEW_LIMIT) {
          return rows;
        }
      }
    }

    return rows;
  }, [dataMode, historyMatrix, trendResult]);

  const resetLoadedData = () => {
    setTrendResult(null);
    setHistoryMatrix(null);
    setDataMode(null);
    setLastRange({ from: null, till: null });
    setPreviewMode("matrix");
  };

  const resetHostData = () => {
    setItems([]);
    setSelectedItemIds([]);
    setItemFilterText("");
    setItemFilterValueTypes([]);
    setShowOnlyTrendable(true);
    setTableNameFilter("");
    setTableKeyFilter("");
    setTableTrendFilter([]);
    resetLoadedData();
  };

  const getTextFilterProps = (title, value, setValue, dataIndex) => ({
    filterDropdown: ({ confirm, clearFilters }) => (
      <div style={{ padding: 8, width: 220 }}>
        <Space direction="vertical" style={{ display: "flex" }}>
          <Input
            placeholder={`Фильтр: ${title}`}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onPressEnter={() => confirm()}
            allowClear
          />
          <Space>
            <Button type="primary" size="small" onClick={() => confirm()}>
              Применить
            </Button>
            <Button
              size="small"
              onClick={() => {
                setValue("");
                clearFilters?.();
                confirm();
              }}
            >
              Сбросить
            </Button>
          </Space>
        </Space>
      </div>
    ),
    filterIcon: () => (
      <SearchIcon
        style={{ fontSize: 16, color: value ? "#7c3aed" : undefined }}
      />
    ),
    filteredValue: value ? [value] : null,
    onFilter: (filterValue, record) =>
      String(record?.[dataIndex] || "")
        .toLowerCase()
        .includes(String(filterValue).toLowerCase()),
  });

  const handleLoadHosts = async () => {
    setHostsLoading(true);
    try {
      const data = await api.getAllHosts(TOKEN, ZABBIX_SERVER);
      const list = data?.result || data || [];
      setHosts(list);
      message.success(`Загружено хостов: ${list.length}`);
    } catch (e) {
      console.error("Ошибка загрузки хостов", e);
      message.error("Не удалось загрузить список хостов");
    } finally {
      setHostsLoading(false);
    }
  };

  const handleLoadItems = async () => {
    if (!selectedHostId) {
      message.warning("Выберите хост");
      return;
    }

    setItemsLoading(true);
    resetHostData();

    try {
      const hostItems = await api.getHostItems(TOKEN, ZABBIX_SERVER, selectedHostId);
      setItems(hostItems);
      setSelectedItemIds(
        hostItems
          .filter((item) =>
            TREND_SUPPORTED_VALUE_TYPES.has(String(item?.value_type))
          )
          .map((item) => item.itemid)
      );

      message.success(`Загружено item: ${hostItems.length}`);
    } catch (e) {
      console.error("Ошибка загрузки item", e);
      message.error(e?.message || "Не удалось загрузить item");
    } finally {
      setItemsLoading(false);
    }
  };

  const getSelectedItemsAndRange = () => {
    if (!selectedHostId) {
      throw new Error("Выберите хост");
    }
    if (!items.length) {
      throw new Error("Сначала загрузите item хоста");
    }
    if (!selectedItemIds.length) {
      throw new Error("Выберите хотя бы один item");
    }
    if (!range || range.length !== 2 || !range[0] || !range[1]) {
      throw new Error("Выберите период");
    }

    const from = Math.floor(range[0].valueOf() / 1000);
    const till = Math.floor(range[1].valueOf() / 1000);

    if (from >= till) {
      throw new Error("Неверный диапазон времени");
    }

    return {
      from,
      till,
      selectedItems: items.filter((item) => selectedItemIds.includes(item.itemid)),
    };
  };

  const handleLoadTrendsTable = async () => {
    try {
      const { from, till, selectedItems } = getSelectedItemsAndRange();
      setDataLoading(true);
      resetLoadedData();

      const result = await api.getItemTrendsForPeriod(
        TOKEN,
        ZABBIX_SERVER,
        selectedItems,
        from,
        till
      );

      setTrendResult(result);
      setDataMode("trends");
      setLastRange({ from, till });
      message.success(`Тренды загружены для ${result?.items?.length ?? 0} item`);
    } catch (e) {
      console.error("Ошибка загрузки трендов", e);
      message.error(e?.message || "Не удалось загрузить тренды");
    } finally {
      setDataLoading(false);
    }
  };

  const handleLoadHistoryTable = async () => {
    try {
      const { from, till, selectedItems } = getSelectedItemsAndRange();
      setDataLoading(true);
      resetLoadedData();

      const matrix = await buildHistoryMatrixBatched({
        api,
        authToken: TOKEN,
        server: ZABBIX_SERVER,
        items: selectedItems,
        timeFrom: from,
        timeTill: till,
        chunkSize: 8,
        limitPerItem: 50000,
        concurrency: 2,
        onProgress: ({ partNumber, totalParts }) => {
          message.loading({
            key: "data-load-progress",
            content: `Подготовка history-таблицы: часть ${partNumber} из ${totalParts}`,
            duration: 0,
          });
        },
      });

      setHistoryMatrix(matrix);
      setDataMode("history");
      setLastRange({ from, till });
      message.success({
        key: "data-load-progress",
        content: `History-таблица подготовлена: ${matrix.items.length} item, ${matrix.clocks.length} колонок времени.`,
      });
    } catch (e) {
      console.error("Ошибка подготовки history", e);
      message.error({
        key: "data-load-progress",
        content: e?.message || "Не удалось подготовить history-таблицу.",
      });
    } finally {
      setDataLoading(false);
    }
  };

  const handleExportCsv = async () => {
    if (!activeMatrix) {
      message.warning("Сначала загрузите таблицу трендов или истории");
      return;
    }

    const safeHost = (selectedHostName || selectedHostId || "host").replace(
      /[^a-zA-Z0-9_-]/g,
      "_"
    );
    const fileName = `zabbix_${dataMode}_${safeHost}_${lastRange.from || ""}_${
      lastRange.till || ""
    }.csv`;

    try {
      setCsvLoading(true);
      await exportMatrixToCsv(activeMatrix, fileName, {
        onProgress: ({ processedRows, totalRows }) => {
          message.loading({
            key: "csv-export-progress",
            content: `Сборка CSV: ${processedRows} из ${totalRows} строк`,
            duration: 0,
          });
        },
      });
      message.success({
        key: "csv-export-progress",
        content: "CSV выгружен",
      });
    } catch (e) {
      console.error("Ошибка выгрузки CSV", e);
      message.error({
        key: "csv-export-progress",
        content: e?.message || "Не удалось выгрузить CSV.",
      });
    } finally {
      setCsvLoading(false);
    }
  };

  const handleExportRawCsv = async () => {
    const sourcePayload = dataMode === "history" ? historyMatrix : trendResult;

    if (!sourcePayload) {
      message.warning("Сначала загрузите таблицу трендов или истории");
      return;
    }

    const safeHost = (selectedHostName || selectedHostId || "host").replace(
      /[^a-zA-Z0-9_-]/g,
      "_"
    );
    const fileName = `zabbix_${dataMode}_raw_${safeHost}_${lastRange.from || ""}_${
      lastRange.till || ""
    }.csv`;

    try {
      setCsvLoading(true);
      await exportRawDataToCsv(sourcePayload, {
        mode: dataMode,
        fileName,
        onProgress: ({ processedRows, totalRows }) => {
          message.loading({
            key: "csv-export-progress",
            content: `Сборка сырого CSV: ${processedRows} из ${totalRows} строк`,
            duration: 0,
          });
        },
      });
      message.success({
        key: "csv-export-progress",
        content: "Сырой CSV выгружен",
      });
    } catch (e) {
      console.error("Ошибка выгрузки сырого CSV", e);
      message.error({
        key: "csv-export-progress",
        content: e?.message || "Не удалось выгрузить сырой CSV.",
      });
    } finally {
      setCsvLoading(false);
    }
  };

  const itemColumns = useMemo(
    () => [
      {
        title: "Item name",
        dataIndex: "name",
        key: "name",
        width: 260,
        ...getTextFilterProps("Item name", tableNameFilter, setTableNameFilter, "name"),
      },
      {
        title: "Key",
        dataIndex: "key_",
        key: "key_",
        width: 260,
        ...getTextFilterProps("Key", tableKeyFilter, setTableKeyFilter, "key_"),
      },
      {
        title: "Trend",
        dataIndex: "isTrendSupported",
        key: "isTrendSupported",
        width: 110,
        filters: [
          { text: "Да", value: "yes" },
          { text: "Нет", value: "no" },
        ],
        filteredValue: tableTrendFilter.length ? tableTrendFilter : null,
        onFilter: (value, record) =>
          value === "yes" ? record.isTrendSupported : !record.isTrendSupported,
        render: (value) =>
          value ? <Tag color="success">Да</Tag> : <Tag color="default">Нет</Tag>,
      },
      {
        title: "Описание",
        dataIndex: "description",
        key: "description",
        ellipsis: true,
      },
      {
        title: "Тип",
        dataIndex: "value_type",
        key: "value_type",
        width: 90,
      },
      {
        title: "Ед.",
        dataIndex: "units",
        key: "units",
        width: 90,
      },
      {
        title: "ItemID",
        dataIndex: "itemid",
        key: "itemid",
        width: 150,
      },
    ],
    [tableKeyFilter, tableNameFilter, tableTrendFilter]
  );

  const rowSelection = {
    selectedRowKeys: selectedItemIds,
    onChange: (keys) => setSelectedItemIds(keys),
    getCheckboxProps: (record) => ({
      disabled: !record.isTrendSupported,
    }),
  };

  const filteredItemRows = itemRows.filter((row) =>
    filteredItems.some((item) => item.itemid === row.itemid)
  );

  return (
    <ConfigProvider
      theme={{
        algorithm: theme.darkAlgorithm,
        token: {
          colorPrimary: "#7c3aed",
          colorInfo: "#7c3aed",
          colorBgBase: "#0b1221",
          colorBgContainer: "#111a2c",
          colorBorder: "#1e293b",
          borderRadius: 12,
          fontSize: 13,
        },
        components: {
          Card: { headerBg: "#0f172a", colorBorderSecondary: "#1e293b" },
          Table: {
            headerBg: "#0f172a",
            headerSplitColor: "#1e293b",
            borderColor: "#1e293b",
          },
          Tag: { defaultColor: "#1f2937" },
        },
      }}
    >
      <Space direction="vertical" size="middle" style={{ display: "flex", padding: 12 }}>
        <Card size="small" variant="outlined">
          <Space direction="vertical" size={10} style={{ display: "flex" }}>
            <Title level={4} style={{ margin: 0 }}>
              Отчеты по трендам и истории
            </Title>
            <Alert
              type="info"
              showIcon
              message="Пошаговая работа"
              description={
                <div>
                  1. Сначала загрузите хосты.
                  <br />
                  2. Выберите хост и загрузите item.
                  <br />
                  3. Отфильтруйте и выберите нужные item.
                  <br />
                  4. Выберите период.
                  <br />
                  5. Загрузите таблицу трендов или истории.
                  <br />
                  6. После проверки скачайте CSV.
                  <br />
                  `Тренды` это агрегированные значения `trend.get` с усреднением по времени. `История` это сырые значения `history.get`, обычно их заметно больше.
                </div>
              }
            />
            <Button
              type="primary"
              onClick={handleLoadHosts}
              loading={hostsLoading}
              disabled={hostsLoading}
              style={{ width: "fit-content" }}
            >
              1. Загрузка хостов
            </Button>
          </Space>
        </Card>

        <Card size="small" variant="outlined" title="2. Выбор хоста и загрузка item">
          <Space wrap>
            <Select
              showSearch
              style={{ minWidth: 280 }}
              placeholder="Выберите хост"
              value={selectedHostId}
              optionFilterProp="label"
              disabled={!hosts.length}
              onChange={(value, option) => {
                setSelectedHostId(value);
                setSelectedHostName(option?.label || null);
                resetHostData();
              }}
              filterOption={(input, option) =>
                (option?.label || "").toLowerCase().includes(input.toLowerCase())
              }
            >
              {hostOptions.map((host) => (
                <Select.Option
                  key={host.value}
                  value={host.value}
                  label={host.label}
                >
                  {host.label}
                </Select.Option>
              ))}
            </Select>

            <Button
              type="primary"
              onClick={handleLoadItems}
              loading={itemsLoading}
              disabled={!selectedHostId}
            >
              2. Загрузка item
            </Button>
          </Space>
        </Card>

        <Card size="small" variant="outlined" title="3. Фильтры и выбор item">
          <Space direction="vertical" size={10} style={{ display: "flex" }}>
            <Space wrap>
              <Input
                style={{ minWidth: 260 }}
                placeholder="Фильтр item: name / key / itemid"
                value={itemFilterText}
                onChange={(e) => setItemFilterText(e.target.value)}
                disabled={!items.length}
              />
              <Select
                mode="multiple"
                allowClear
                style={{ minWidth: 220 }}
                placeholder="Фильтр по value_type"
                value={itemFilterValueTypes}
                options={VALUE_TYPE_OPTIONS}
                onChange={(values) => setItemFilterValueTypes(values)}
                disabled={!items.length}
                maxTagCount="responsive"
              />
              <Button
                onClick={() => setShowOnlyTrendable((prev) => !prev)}
                disabled={!items.length}
              >
                {showOnlyTrendable ? "Только с trend.get" : "Показать все item"}
              </Button>
              <Button
                onClick={() => setSelectedItemIds(filteredItems.filter((item) =>
                  TREND_SUPPORTED_VALUE_TYPES.has(String(item?.value_type))
                ).map((item) => item.itemid))}
                disabled={!filteredItems.length}
              >
                Выбрать все по фильтру
              </Button>
              <Button
                onClick={() => setSelectedItemIds([])}
                disabled={!selectedItemIds.length}
              >
                Снять все выбранные
              </Button>
            </Space>

            <Table
              size="small"
              rowSelection={rowSelection}
              columns={itemColumns}
              dataSource={filteredItemRows}
              onChange={(_, tableFilters) => {
                setTableTrendFilter(tableFilters.isTrendSupported || []);
              }}
              pagination={{ pageSize: 10 }}
              scroll={{ x: 1600 }}
            />
          </Space>
        </Card>

        <Card size="small" variant="outlined" title="4. Выбор периода">
          <RangePicker
            showTime
            format="YYYY-MM-DD HH:mm:ss"
            value={range}
            onChange={(values) => {
              setRange(values || []);
              resetLoadedData();
            }}
          />
        </Card>

        <Card size="small" variant="outlined" title="5. Подготовка данных">
          <Space wrap>
            <Button
              type="primary"
              onClick={handleLoadTrendsTable}
              loading={dataLoading && dataMode !== "history"}
              disabled={!selectedItemIds.length || dataLoading}
            >
              Загрузить таблицу трендов
            </Button>
            <Button
              type="primary"
              onClick={handleLoadHistoryTable}
              loading={dataLoading && dataMode !== "trends"}
              disabled={!selectedItemIds.length || dataLoading}
            >
              Загрузить таблицу истории
            </Button>
            {dataLoading && <Spin size="small" />}
          </Space>
        </Card>

        <Card size="small" variant="outlined" title="6. Выгрузка CSV">
          <Space direction="vertical" size={10} style={{ display: "flex" }}>
            <Text type="secondary">
              `Матрица` удобна для анализа по времени, но может быть очень широкой. `Сырые данные` выгружаются длинным списком строк и обычно лучше открываются в Excel и LibreOffice.
            </Text>
            <Space wrap>
              <Button
                onClick={handleExportCsv}
                disabled={!activeMatrix || csvLoading}
                loading={csvLoading}
                icon={<DownloadForOfflineIcon />}
              >
                Скачать CSV матрицы
              </Button>
              <Button
                type="primary"
                onClick={handleExportRawCsv}
                disabled={(!activeMatrix && !trendResult) || csvLoading}
                loading={csvLoading}
                icon={<DownloadForOfflineIcon />}
              >
                Скачать сырые данные CSV
              </Button>
            </Space>
          </Space>
        </Card>

        <Card size="small" variant="outlined" title="7. Таблица данных">
          {activeMatrix ? (
            <Space direction="vertical" size={10} style={{ display: "flex" }}>
              <Space wrap>
                <Text type="secondary">
                  Режим: {dataMode === "history" ? "История" : "Тренды"}.
                </Text>
                <Segmented
                  size="small"
                  value={previewMode}
                  onChange={setPreviewMode}
                  options={[
                    { label: "Матрица", value: "matrix" },
                    { label: "Сырые строки", value: "raw" },
                  ]}
                />
              </Space>

              {previewMode === "matrix" ? (
                <>
                  <Text type="secondary">
                    В preview показаны первые {previewClocks.length} колонок времени из{" "}
                    {activeMatrix.clocks.length}.
                  </Text>
                  <Table
                    size="small"
                    columns={previewColumns}
                    dataSource={previewRows}
                    pagination={{ pageSize: 10 }}
                    scroll={{ x: "max-content" }}
                  />
                </>
              ) : (
                <>
                  <Text type="secondary">
                    Показаны первые {rawPreviewRows.length} строк сырых данных. Такой формат
                    подходит для CSV лучше, чем широкая матрица.
                  </Text>
                  <Table
                    size="small"
                    columns={rawPreviewColumns}
                    dataSource={rawPreviewRows}
                    pagination={{ pageSize: 10 }}
                    scroll={{ x: "max-content" }}
                  />
                </>
              )}
            </Space>
          ) : (
            <Text type="secondary">
              Таблица появится после загрузки трендов или истории.
            </Text>
          )}
        </Card>

        <Card size="small" variant="outlined">
          <Space
            split={<Divider type="vertical" style={{ borderColor: "#334155" }} />}
            wrap
          >
            <Text>
              Всего хостов: <Text strong>{hosts.length}</Text>
            </Text>
            <Text>
              Все item хоста: <Text strong>{items.length}</Text>
            </Text>
            <Text>
              Item после фильтра: <Text strong>{filteredItems.length}</Text>
            </Text>
            <Text>
              Выбрано item: <Text strong>{selectedItemIds.length}</Text>
            </Text>
            <Text>
              Активный режим: <Text strong>{dataMode || "-"}</Text>
            </Text>
          </Space>
        </Card>
      </Space>
    </ConfigProvider>
  );
};

export default ReportTrends;
