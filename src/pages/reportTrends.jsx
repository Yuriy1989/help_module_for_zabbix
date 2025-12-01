// C:\Server\data\htdocs\modulewebreactforzabbix\src\pages\reportTrends.jsx

import { useEffect, useMemo, useState } from "react";
import {
  ConfigProvider,
  theme,
  Space,
  Button,
  Card,
  Spin,
  Typography,
  Divider,
  DatePicker,
  Select,
  Table,
  message,
} from "antd";
import DownloadForOfflineIcon from "@mui/icons-material/DownloadForOffline";

import { api } from "../utils/Api";
import { TOKEN, ZABBIX_SERVER } from "../utils/constants";
import exportHistoryToExcel from "../utils/exportHistoryToExcel";
import "./reportError.css"; // используем ту же тёмную тему и оверлей

const { Text } = Typography;
const { RangePicker } = DatePicker;
const { Option } = Select;

const ReportTrends = () => {
  const [hosts, setHosts] = useState([]);
  const [hostsLoading, setHostsLoading] = useState(false);

  const [selectedHostId, setSelectedHostId] = useState(null);
  const [selectedHostName, setSelectedHostName] = useState(null);
  const [range, setRange] = useState([]); // [dayjs, dayjs]

  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);
  const [rawResult, setRawResult] = useState(null);
  const [lastRange, setLastRange] = useState({ from: null, till: null });

  // === Загрузка списка хостов ===
  useEffect(() => {
    const loadHosts = async () => {
      setHostsLoading(true);
      try {
        const data = await api.getAllHosts(TOKEN, ZABBIX_SERVER);
        const list = data?.result || data || [];
        setHosts(list);
      } catch (e) {
        console.error("Ошибка загрузки хостов", e);
        message.error("Не удалось загрузить список хостов");
      } finally {
        setHostsLoading(false);
      }
    };

    loadHosts();
  }, []);

  const hostOptions = useMemo(
    () =>
      (hosts || []).map((h) => ({
        value: h.hostid,
        label: h.name || h.host,
      })),
    [hosts]
  );

  // === Загрузка полной history по всем item хоста ===
  const handleLoadHistory = async () => {
    if (!selectedHostId) {
      message.warning("Выберите хост");
      return;
    }
    if (!range || range.length !== 2 || !range[0] || !range[1]) {
      message.warning("Выберите период");
      return;
    }

    const from = Math.floor(range[0].valueOf() / 1000);
    const till = Math.floor(range[1].valueOf() / 1000);
    if (from >= till) {
      message.error("Неверный диапазон времени");
      return;
    }

    setLoading(true);
    setRows([]);
    setRawResult(null);

    try {
      const result = await api.getHostItemsHistoryFull(
        TOKEN,
        ZABBIX_SERVER,
        selectedHostId,
        from,
        till,
        {
          concurrency: 3,
          limitPerItem: 100000, // при необходимости уменьшай, если API начнет душить
        }
      );

      setRawResult(result);
      setLastRange({ from, till });

      const { items = [], historyByItemId = {} } = result;

      // "Паспорт" по item'ам: что за метрика, в чем измеряется, сколько точек, пример значений
      const tableRows = items.map((item) => {
        const history = historyByItemId[item.itemid] || [];
        const count = history.length;

        let firstClock = null;
        let lastClock = null;
        let firstValue = null;
        let lastValue = null;

        if (count > 0) {
          const hFirst = history[0];
          const hLast = history[history.length - 1];
          firstClock = hFirst.clock;
          lastClock = hLast.clock;
          firstValue = hFirst.value;
          lastValue = hLast.value;
        }

        return {
          key: item.itemid,
          itemid: item.itemid,
          name: item.name,
          key_: item.key_,
          description: item.description || "",
          units: item.units || "",
          value_type: item.value_type,
          count,
          firstClock,
          lastClock,
          firstValue,
          lastValue,
        };
      });

      setRows(tableRows);
    } catch (e) {
      console.error("Ошибка при загрузке history", e);
      message.error(e?.message || "Ошибка при загрузке history");
    } finally {
      setLoading(false);
    }
  };

  // === Скачивание сырых данных в JSON ===
  const handleDownloadJson = () => {
    if (!rawResult || !selectedHostId) {
      message.warning("Сначала загрузите данные");
      return;
    }

    const fileNameParts = [
      "history_full",
      selectedHostName || selectedHostId,
      lastRange.from,
      lastRange.till,
    ].filter(Boolean);

    const blob = new Blob([JSON.stringify(rawResult, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${fileNameParts.join("_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // === Экспорт в Excel: по листу на каждую метрику + сводка Overview ===
  const handleExportExcel = () => {
    if (!rawResult) {
      message.warning("Сначала загрузите данные");
      return;
    }
    exportHistoryToExcel(
      rawResult,
      selectedHostName || selectedHostId,
      lastRange
    );
  };

  const columns = useMemo(
    () => [
      {
        title: "Item name",
        dataIndex: "name",
        key: "name",
        width: 250,
      },
      {
        title: "Key",
        dataIndex: "key_",
        key: "key_",
        width: 220,
      },
      {
        title: "Описание",
        dataIndex: "description",
        key: "description",
        ellipsis: true,
      },
      {
        title: "Тип (value_type)",
        dataIndex: "value_type",
        key: "value_type",
        width: 120,
      },
      {
        title: "Ед.",
        dataIndex: "units",
        key: "units",
        width: 80,
      },
      {
        title: "Кол-во точек",
        dataIndex: "count",
        key: "count",
        width: 120,
      },
      {
        title: "Первое значение",
        dataIndex: "firstValue",
        key: "firstValue",
        width: 140,
      },
      {
        title: "Последнее значение",
        dataIndex: "lastValue",
        key: "lastValue",
        width: 140,
      },
      {
        title: "Первый clock",
        dataIndex: "firstClock",
        key: "firstClock",
        width: 140,
      },
      {
        title: "Последний clock",
        dataIndex: "lastClock",
        key: "lastClock",
        width: 140,
      },
      {
        title: "ItemID",
        dataIndex: "itemid",
        key: "itemid",
        width: 150,
      },
    ],
    []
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
      {(loading || hostsLoading) && (
        <div className="loading-overlay">
          <Spin size="large" />
        </div>
      )}

      <Space
        direction="vertical"
        size="middle"
        style={{ display: "flex", padding: 12 }}
      >
        <Card
          title={
            <Text strong style={{ fontSize: 16 }}>
              Полная history по всем item&apos;ам хоста
            </Text>
          }
          size="small"
          variant="outlined"
          styles={{ body: { paddingTop: 12, paddingBottom: 12 } }}
        >
          <Space wrap>
            <Select
              showSearch
              style={{ minWidth: 260 }}
              placeholder="Выберите хост"
              value={selectedHostId}
              optionFilterProp="label"
              onChange={(value, option) => {
                setSelectedHostId(value);
                setSelectedHostName(option?.label || null);
              }}
              loading={hostsLoading}
              filterOption={(input, option) =>
                (option?.label || "")
                  .toLowerCase()
                  .includes(input.toLowerCase())
              }
            >
              {hostOptions.map((h) => (
                <Option key={h.value} value={h.value} label={h.label}>
                  {h.label}
                </Option>
              ))}
            </Select>

            <RangePicker
              showTime
              format="YYYY-MM-DD HH:mm:ss"
              value={range}
              onChange={(vals) => setRange(vals || [])}
            />

            <Button type="primary" onClick={handleLoadHistory}>
              Загрузить данные
            </Button>
          </Space>
        </Card>

        <Card size="small" variant="outlined">
          <Space
            split={
              <Divider type="vertical" style={{ borderColor: "#334155" }} />
            }
          >
            <Text>
              Всего хостов: <Text strong>{hosts?.length ?? 0}</Text>
            </Text>
            <Text>
              Item&apos;ов на хосте: <Text strong>{rows?.length ?? 0}</Text>
            </Text>
          </Space>
        </Card>

        <Card
          size="small"
          variant="outlined"
          styles={{ body: { paddingTop: 10, paddingBottom: 10 } }}
        >
          <Space>
            <Button
              onClick={handleDownloadJson}
              disabled={!rawResult}
              icon={<DownloadForOfflineIcon />}
            >
              Скачать JSON (вся history по item&apos;ам)
            </Button>

            <Button
              onClick={handleExportExcel}
              disabled={!rawResult}
              icon={<DownloadForOfflineIcon />}
            >
              Экспорт в Excel (лист на метрику)
            </Button>
          </Space>
        </Card>

        <main className="main">
          <div className="table">
            <Table
              size="small"
              columns={columns}
              dataSource={rows}
              pagination={{ pageSize: 20 }}
            />
          </div>
        </main>
      </Space>
    </ConfigProvider>
  );
};

export default ReportTrends;
