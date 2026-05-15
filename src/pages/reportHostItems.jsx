import { useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  ConfigProvider,
  Input,
  Space,
  Spin,
  Table,
  Typography,
  theme,
} from "antd";
import DownloadForOfflineIcon from "@mui/icons-material/DownloadForOffline";
import { api } from "../utils/Api";
import { TOKEN, ZABBIX_SERVER } from "../utils/constants";
import exportItemsByHostToExcel from "../utils/exportItemsByHostToExcel";
import "./reportHostItems.css";

const { Text } = Typography;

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
    .join("\n");
};

const ReportHostItems = () => {
  const [hostName, setHostName] = useState("");
  const [items, setItems] = useState([]);
  const [hosts, setHosts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorText, setErrorText] = useState("");

  const columns = useMemo(
    () => [
      {
        title: "#",
        dataIndex: "number",
        key: "number",
        width: 60,
        align: "center",
        render: (_, __, index) => index + 1,
      },
      {
        title: "Host",
        key: "host",
        width: 220,
        render: (_, record) =>
          record?.hosts?.[0]?.name || record?.hosts?.[0]?.host || "-",
      },
      {
        title: "Name",
        dataIndex: "name",
        key: "name",
        width: 320,
      },
      {
        title: "Key",
        dataIndex: "key_",
        key: "key_",
        width: 320,
      },
      {
        title: "URL",
        dataIndex: "url",
        key: "url",
        width: 360,
        render: (value) => value || "-",
      },
      {
        title: "Query fields",
        dataIndex: "query_fields",
        key: "query_fields",
        width: 360,
        render: (value) => (
          <pre className="report-host-items-pre">{formatQueryFields(value)}</pre>
        ),
      },
    ],
    [],
  );

  const handleLoadItems = async () => {
    const name = hostName.trim();

    if (!name) {
      setErrorText("Введите название хоста");
      return;
    }

    setLoading(true);
    setErrorText("");
    setItems([]);
    setHosts([]);

    try {
      const hostsResponse = await api.getHostsByName(TOKEN, ZABBIX_SERVER, name);
      const foundHosts = hostsResponse?.result || [];

      if (foundHosts.length === 0) {
        setErrorText("Хосты не найдены");
        return;
      }

      const itemsResponse = await api.getItemsByHosts(
        TOKEN,
        ZABBIX_SERVER,
        foundHosts.map((host) => host.hostid),
      );

      setHosts(foundHosts);
      setItems(itemsResponse?.result || []);
    } catch (error) {
      console.error("Ошибка запроса item по хосту:", error);
      setErrorText(error?.message || "Ошибка запроса к Zabbix");
    } finally {
      setLoading(false);
    }
  };

  const handleExport = () => {
    if (items.length > 0) {
      exportItemsByHostToExcel(items);
    }
  };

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
          borderRadius: 8,
          fontSize: 13,
        },
        components: {
          Card: { headerBg: "#0f172a", colorBorderSecondary: "#1e293b" },
          Table: {
            headerBg: "#0f172a",
            headerSplitColor: "#1e293b",
            borderColor: "#1e293b",
          },
        },
      }}
    >
      {loading && (
        <div className="loading-overlay">
          <Spin size="large" />
        </div>
      )}

      <Space
        className="report-host-items-page"
        direction="vertical"
        size="middle"
        style={{ display: "flex" }}
      >
        <Card
          title={<Text strong>Выгрузка item по названию хоста</Text>}
          size="small"
          variant="outlined"
        >
          <Space wrap>
            <Input
              allowClear
              placeholder="Введите название хоста"
              value={hostName}
              onChange={(event) => setHostName(event.target.value)}
              onPressEnter={handleLoadItems}
              style={{ width: 360 }}
            />
            <Button type="primary" onClick={handleLoadItems}>
              Загрузить item
            </Button>
            <Button
              onClick={handleExport}
              disabled={items.length === 0}
              icon={<DownloadForOfflineIcon />}
            >
              Export in Excel
            </Button>
          </Space>
        </Card>

        {errorText && <Alert type="warning" showIcon message={errorText} />}

        <Card size="small" variant="outlined">
          <Space wrap>
            <Text>
              Найдено хостов: <Text strong>{hosts.length}</Text>
            </Text>
            <Text>
              Найдено item: <Text strong>{items.length}</Text>
            </Text>
          </Space>
        </Card>

        <Table
          className="report-host-items-table"
          rowKey="itemid"
          columns={columns}
          dataSource={items}
          bordered
          size="small"
          scroll={{ x: 1640, y: 620 }}
          pagination={{ pageSize: 50, showSizeChanger: true }}
        />
      </Space>
    </ConfigProvider>
  );
};

export default ReportHostItems;
