import { useState, useEffect } from "react";
import dayjs from "dayjs";
import * as XLSX from "xlsx";
import "dayjs/locale/ru";
import {
  ConfigProvider,
  theme,
  Select,
  Space,
  Card,
  Button,
  Spin,
  Table,
  Tag,
  DatePicker,
  Typography,
} from "antd";
import { DownloadOutlined } from "@ant-design/icons";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { api } from "../../utils/Api";
import "./analysis.css";
import {
  ALERTS_FOR_ZABBIX,
  SEVERITY_COLORS,
  SEVERITY_LABELS,
  URL_ZABBIX,
  ZABBIX_SERVER,
  TOKEN,
} from "../../utils/constants";

const { Text } = Typography;

const Analysis = () => {
  dayjs.locale("ru");

  const defaultSelectedValues = ALERTS_FOR_ZABBIX.map(
    (item) => Object.values(item)[0]
  );

  const { Option } = Select;
  const { RangePicker } = DatePicker;

  const [services, setServices] = useState([]);
  const [dateDefaultForDatePicker, setDateDefaultForDatePicker] = useState();
  const [alertsDataAll, setAlertsDataAll] = useState([]);
  const [hostsByServices, setHostsByServices] = useState([]);
  const [selectedValues, setSelectedValues] = useState(defaultSelectedValues);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selectedServices, setSelectedServices] = useState([]);

  const [pagination, setPagination] = useState({ pageSize: 15, current: 1 });

  const severityFilters = Object.keys(SEVERITY_LABELS).map((key) => ({
    text: SEVERITY_LABELS[key],
    value: key,
  }));

  const serviceFilters = [
    ...new Set(alertsDataAll.map((alert) => alert.serviceName).filter(Boolean)),
  ].map((service) => ({
    text: service,
    value: service,
  }));

  const hostsFilters = [
    ...new Set(alertsDataAll.map((alert) => alert.hostName).filter(Boolean)),
  ].map((host) => ({
    text: host,
    value: host,
  }));

  const hostDescriptionFilters = [
    ...new Set(
      alertsDataAll.map((alert) => alert.hostDescription).filter(Boolean)
    ),
  ].map((description) => ({
    text: description,
    value: description,
  }));

  const triggerDescriptionFilters = [
    ...new Set(
      alertsDataAll.map((alert) => alert.triggerDescription).filter(Boolean)
    ),
  ].map((description) => ({
    text: description,
    value: description,
  }));

  const columns = [
    {
      title: "Дата",
      dataIndex: "clock",
      key: "clock",
      sorter: (a, b) => a.clock - b.clock,
      render: (timestamp) => new Date(timestamp * 1000).toLocaleString(),
    },
    {
      title: "Сервис",
      dataIndex: "serviceName",
      key: "serviceName",
      filters: serviceFilters,
      onFilter: (value, record) => record.serviceName === value,
    },
    {
      title: "Host",
      dataIndex: "hostName",
      key: "hostName",
      filters: hostsFilters,
      onFilter: (value, record) => record.hostName === value,
      render: (hostName) => hostName || "-",
    },
    {
      title: "Host description",
      dataIndex: "hostDescription",
      key: "hostDescription",
      filters: hostDescriptionFilters,
      onFilter: (value, record) => record.hostDescription === value,
      render: (value) => value || "-",
    },
    {
      title: "Trigger description",
      dataIndex: "triggerDescription",
      key: "triggerDescription",
      filters: triggerDescriptionFilters,
      onFilter: (value, record) => record.triggerDescription === value,
      render: (value) => value || "-",
    },
    {
      title: "Уровень важности",
      dataIndex: "severity",
      key: "severity",
      filters: severityFilters,
      onFilter: (value, record) => String(record.severity) === String(value),
      sorter: (a, b) => a.severity - b.severity,
      render: (severity) => {
        const label = SEVERITY_LABELS[severity];
        const color = SEVERITY_COLORS[label] || "default";
        return (
          <Tag color={color} style={{ fontSize: "12px" }}>
            {label}
          </Tag>
        );
      },
    },
    {
      title: "Название алерта",
      dataIndex: "name",
      key: "name",
      sorter: (a, b) => a.name.localeCompare(b.name),
    },
    {
      title: "Ссылка на Zabbix",
      dataIndex: "eventid",
      key: "eventid",
      render: (_, record) => (
        <a
          href={`${URL_ZABBIX}/tr_events.php?triggerid=${record.objectid}&eventid=${record.eventid}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          Открыть
        </a>
      ),
    },
  ];

  const columns_2 = [
    {
      title: "Сервис",
      dataIndex: "serviceName",
      key: "serviceName",
    },
    {
      title: "Количество хостов",
      dataIndex: "count",
      key: "count",
    },
    {
      title: "Average",
      dataIndex: "Average",
      key: "Average",
      render: (value) => (
        <div
          style={{
            backgroundColor: SEVERITY_COLORS.Average,
            color: "white",
            textAlign: "center",
            borderRadius: 4,
          }}
        >
          {value}
        </div>
      ),
    },
    {
      title: "High",
      dataIndex: "High",
      key: "High",
      render: (value) => (
        <div
          style={{
            backgroundColor: SEVERITY_COLORS.High,
            color: "white",
            textAlign: "center",
            borderRadius: 4,
          }}
        >
          {value}
        </div>
      ),
    },
    {
      title: "Disaster",
      dataIndex: "Disaster",
      key: "Disaster",
      render: (value) => (
        <div
          style={{
            backgroundColor: SEVERITY_COLORS.Disaster,
            color: "white",
            textAlign: "center",
            borderRadius: 4,
          }}
        >
          {value}
        </div>
      ),
    },
  ];

  const HandleGetServices = async () => {
    setLoading(true);

    try {
      const services = await api.getTagsWithService(TOKEN, ZABBIX_SERVER);
      const uniqueTags = [...new Set(services)];

      const options = uniqueTags.map((tag) => ({
        label: tag,
        value: tag.toLowerCase().replace(/\s+/g, "_"),
        desc: `${tag}`,
      }));

      setServices(options);
    } catch (error) {
      console.log("Ошибка в запросе", error);
    } finally {
      setLoading(false);
    }
  };

  const convertTimestampToDate = (timestamp) => {
    return dayjs.unix(timestamp).format("YYYY-MM-DD HH:mm:ss");
  };

  const exportToExcelAlerts = () => {
    const modifiedData = alertsDataAll.map((alert) => ({
      Дата: convertTimestampToDate(alert.clock),
      Сервис: alert.serviceName || "-",
      Host: alert.hostName || "-",
      "Host description": alert.hostDescription || "-",
      "Trigger description": alert.triggerDescription || "-",
      "Trigger comments": alert.triggerComments || "-",
      "Уровень важности": SEVERITY_LABELS[alert.severity] || alert.severity,
      "Название алерта": alert.name || "-",
      EventID: alert.eventid || "-",
      TriggerID: alert.triggerId || alert.objectid || "-",
      "Ссылка на Zabbix": `${URL_ZABBIX}/tr_events.php?triggerid=${alert.objectid}&eventid=${alert.eventid}`,
    }));

    const ws = XLSX.utils.json_to_sheet(modifiedData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Alert Details");

    XLSX.writeFile(wb, "alert_details.xlsx");
  };

  const exportToExcelSummary = () => {
    const ws = XLSX.utils.json_to_sheet(tableData_3);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Alerts Summary");

    XLSX.writeFile(wb, "alerts_summary.xlsx");
  };

  const handleAlertMonth = async () => {
    if (selectedServices.length === 0) {
      alert("Пожалуйста, выберите сервис!");
      return;
    }

    setLoading(true);

    try {
      let allHostIds = [];
      let allAlertsData = [];
      let allHostsByServices = [];

      const selectedDatesUnixFormat = dateDefaultForDatePicker.map((date) =>
        Math.floor(new Date(date).getTime() / 1000)
      );

      for (const service of selectedServices) {
        const hosts = await api.getAllHostsByService(
          TOKEN,
          ZABBIX_SERVER,
          "service",
          service
        );

        console.log(`Хосты для сервиса ${service}:`, hosts);

        allHostsByServices = [
          ...allHostsByServices,
          { [`${service}`]: hosts.result.length },
        ];
        setHostsByServices(allHostsByServices);

        if (hosts?.result) {
          const hostIds = hosts.result.map((host) => host.hostid);

          const alertsData = await api.getEventTag(
            TOKEN,
            ZABBIX_SERVER,
            hostIds,
            selectedDatesUnixFormat[0],
            selectedDatesUnixFormat[1],
            selectedValues
          );

          allHostIds = [...allHostIds, ...hostIds];

          const alertsWithService = alertsData.result.map((alert) => {
            const firstHost = alert.hosts?.[0];
            const relatedObject = alert.relatedObject || {};

            return {
              ...alert,
              serviceName: service,
              hostName: firstHost?.name || "-",
              hostDescription: firstHost?.description || "-",
              triggerDescription: relatedObject?.description || "-",
              triggerComments: relatedObject?.comments || "-",
              triggerId: relatedObject?.triggerid || alert.objectid || "-",
            };
          });

          allAlertsData = [...allAlertsData, ...alertsWithService];
        }
      }

      allHostIds = [...new Set(allHostIds)];

      console.log("alertsDataAll", allAlertsData);
      setAlertsDataAll(allAlertsData);
      setError(null);
    } catch (error) {
      console.error("Ошибка при запросе данных:", error);
      setError("Ошибка при запросе данных.");
    } finally {
      setLoading(false);
    }
  };

  const groupServicesBySeverity = (data) => {
    const result = {};

    data.forEach((alert) => {
      const service = alert.serviceName || "unknown";
      const severityLabel = SEVERITY_LABELS[alert.severity];

      if (!severityLabel) return;

      if (!result[service]) {
        result[service] = { Average: 0, High: 0, Disaster: 0 };
      }

      result[service][severityLabel]++;
    });

    return result;
  };

  const grouped = groupServicesBySeverity(alertsDataAll);

  const hostsObject = hostsByServices.reduce((acc, item) => {
    const [key, value] = Object.entries(item)[0];
    acc[key] = value;
    return acc;
  }, {});

  const tableData = Object.entries(grouped).map(
    ([serviceName, severities]) => ({
      key: serviceName,
      serviceName,
      ...severities,
      count: hostsObject[serviceName],
    })
  );

  const processAlertsData = (alertsDataAll) => {
    if (!alertsDataAll.length) {
      return { chartData: [], nameServices: [] };
    }

    const nameServices = [
      ...new Set(alertsDataAll.map((alert) => alert.serviceName)),
    ];

    const severityMap = {
      3: "Average",
      4: "High",
      5: "Disaster",
    };

    const alertsByServiceDateSeverity = {};

    alertsDataAll.forEach((alert) => {
      const date = new Date(parseInt(alert.clock, 10) * 1000)
        .toISOString()
        .split("T")[0];
      const service = alert.serviceName;
      const severity = severityMap[alert.severity];

      if (!severity) return;

      if (!alertsByServiceDateSeverity[date]) {
        alertsByServiceDateSeverity[date] = {};
      }

      if (!alertsByServiceDateSeverity[date][service]) {
        alertsByServiceDateSeverity[date][service] = {
          Average: 0,
          High: 0,
          Disaster: 0,
        };
      }

      alertsByServiceDateSeverity[date][service][severity] += 1;
    });

    const chartData = Object.keys(alertsByServiceDateSeverity).map((date) => {
      const entry = { date };

      nameServices.forEach((service) => {
        const serviceData = alertsByServiceDateSeverity[date][service] || {};
        ["Average", "High", "Disaster"].forEach((severity) => {
          entry[`${service}_${severity}`] = serviceData[severity] || 0;
        });
      });

      return entry;
    });

    return { chartData, nameServices };
  };

  const { chartData, nameServices } = processAlertsData(alertsDataAll);

  const columns_3 = [
    {
      title: "Название сработки",
      dataIndex: "name",
      key: "name",
      sorter: (a, b) => a.name.localeCompare(b.name),
    },
    {
      title: "Уровень важности",
      dataIndex: "severity",
      key: "severity",
      filters: severityFilters,
      onFilter: (value, record) => String(record.severity) === String(value),
      sorter: (a, b) => a.severity - b.severity,
      render: (severity) => {
        const label = SEVERITY_LABELS[severity];
        const color = SEVERITY_COLORS[label] || "default";
        return (
          <Tag color={color} style={{ fontSize: "12px" }}>
            {label}
          </Tag>
        );
      },
    },
    {
      title: "Количество сработок",
      dataIndex: "count",
      key: "count",
      sorter: (a, b) => a.count - b.count,
    },
  ];

  const groupAlertsByName = (alertsData) => {
    const groupedAlerts = {};

    alertsData.forEach((alert) => {
      const alertName = alert.name;

      if (groupedAlerts[alertName]) {
        groupedAlerts[alertName].count += 1;
      } else {
        groupedAlerts[alertName] = {
          name: alertName,
          count: 1,
          severity: alert.severity,
        };
      }
    });

    return Object.values(groupedAlerts);
  };

  const groupedAlertData = groupAlertsByName(alertsDataAll);
  const tableData_3 = groupedAlertData;

  useEffect(() => {
    const timeTill = Math.floor(Date.now() / 1000);
    const timeFrom = timeTill - 30 * 24 * 60 * 60;
    const tempDate = [dayjs.unix(timeFrom), dayjs.unix(timeTill)];
    setDateDefaultForDatePicker(tempDate);
  }, []);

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
      {loading && (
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
              Нажмите Загрузить, чтобы подгрузить сервисы из zabbix
            </Text>
          }
          size="small"
          style={{ margin: "10px" }}
        >
          <Select
            size="small"
            placeholder="Выберите сервис"
            showSearch
            mode="multiple"
            filterOption={(input, option) =>
              String(option?.children || "")
                .toLowerCase()
                .includes(input.toLowerCase())
            }
            allowClear
            style={{
              width: "300px",
              marginRight: "10px",
            }}
            onChange={(value) => setSelectedServices(value)}
          >
            {services &&
              services.map((item, index) => (
                <Option key={index} value={`${item.value}`}>
                  {item.value}
                </Option>
              ))}
          </Select>

          <Button size="small" type="primary" onClick={HandleGetServices}>
            Загрузить
          </Button>

          <RangePicker
            size="small"
            style={{
              width: "300px",
              marginLeft: "10px",
            }}
            value={dateDefaultForDatePicker}
            onChange={(value) => {
              setDateDefaultForDatePicker(value);
            }}
          />

          <Select
            size="small"
            placeholder="Выберите уровень сработки"
            mode="multiple"
            style={{
              width: "300px",
              marginLeft: "10px",
            }}
            value={selectedValues}
            onChange={setSelectedValues}
          >
            {ALERTS_FOR_ZABBIX.map((item, index) => {
              const key = Object.keys(item)[0];
              const value = item[key];
              return (
                <Option key={index} value={value}>
                  {key}
                </Option>
              );
            })}
          </Select>

          <div style={{ marginTop: "10px" }}>
            <Button
              type="primary"
              icon={<DownloadOutlined />}
              onClick={handleAlertMonth}
              size="small"
              disabled={(selectedServices?.length ?? 0) === 0}
            >
              Выполнить запрос
            </Button>
            {error && <p style={{ color: "red" }}>{error}</p>}
          </div>
        </Card>

        <main className="main">
          {alertsDataAll.length !== 0 && (
            <>
              <Space
                direction="vertical"
                size="middle"
                style={{
                  display: "flex",
                  margin: "10px",
                }}
              >
                <Card
                  title={
                    <Text strong style={{ fontSize: 16 }}>
                      Аналитика по алертам за период
                    </Text>
                  }
                  size="small"
                >
                  <Table
                    columns={columns_2}
                    dataSource={tableData}
                    pagination={false}
                    size="small"
                    style={{ fontSize: "12px" }}
                  />
                </Card>
              </Space>

              <Space
                direction="vertical"
                size="middle"
                style={{
                  display: "flex",
                  margin: "10px",
                }}
              >
                <Card
                  title={
                    <Text strong style={{ fontSize: 16 }}>
                      Сводная информация по алертам
                    </Text>
                  }
                  size="small"
                >
                  <Table
                    columns={columns_3}
                    dataSource={tableData_3}
                    pagination={false}
                    rowKey="name"
                    size="small"
                    style={{ fontSize: "12px" }}
                  />
                  <Button
                    type="primary"
                    icon={<DownloadOutlined />}
                    onClick={exportToExcelSummary}
                    style={{ marginTop: "10px" }}
                  >
                    Выгрузить в Excel
                  </Button>
                </Card>
              </Space>

              <Space
                direction="vertical"
                size="middle"
                style={{ display: "flex", margin: "10px" }}
              >
                <Card
                  title={
                    <Text strong style={{ fontSize: 16 }}>
                      Гистограмма количества алертов по сервисам
                    </Text>
                  }
                  size="small"
                >
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      {nameServices?.map((service) =>
                        ["Average", "High", "Disaster"].map((severity) => (
                          <Bar
                            key={`${service}_${severity}`}
                            dataKey={`${service}_${severity}`}
                            stackId={service}
                            fill={SEVERITY_COLORS[severity]}
                            name={`${service} (${severity})`}
                          />
                        ))
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </Card>

                <Card
                  title={
                    <Text strong style={{ fontSize: 16 }}>
                      Детализация сработок
                    </Text>
                  }
                  size="small"
                  styles={{ body: { paddingTop: 10, paddingBottom: 10 } }}
                >
                  <div className="table">
                    <Table
                      columns={columns}
                      dataSource={alertsDataAll}
                      rowKey="eventid"
                      pagination={{
                        pageSize: pagination.pageSize,
                        current: pagination.current,
                        showSizeChanger: true,
                        pageSizeOptions: ["10", "15", "20", "50"],
                        onChange: (page, pageSize) =>
                          setPagination({ current: page, pageSize }),
                      }}
                      size="small"
                      style={{ fontSize: "12px" }}
                    />
                  </div>

                  <Button
                    type="primary"
                    icon={<DownloadOutlined />}
                    onClick={exportToExcelAlerts}
                    style={{ marginTop: "10px" }}
                  >
                    Выгрузить в Excel (Сводная информация)
                  </Button>
                </Card>
              </Space>
            </>
          )}
        </main>
      </Space>
    </ConfigProvider>
  );
};

export default Analysis;