import { useState, useEffect } from "react";
import dayjs from "dayjs";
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
import {
  exportAnalysisAlertsToExcel,
  exportAnalysisSummaryToExcel,
} from "../../utils/exportAnalysisAlertsToExcel";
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
          <Tag color={color} className="analysis-tag">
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
        <div className="analysis-severity analysis-severity--average">
          {value}
        </div>
      ),
    },
    {
      title: "High",
      dataIndex: "High",
      key: "High",
      render: (value) => (
        <div className="analysis-severity analysis-severity--high">
          {value}
        </div>
      ),
    },
    {
      title: "Disaster",
      dataIndex: "Disaster",
      key: "Disaster",
      render: (value) => (
        <div className="analysis-severity analysis-severity--disaster">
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
          <Tag color={color} className="analysis-tag">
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
        className="analysis-page"
      >
        <Card
          title={
            <Text strong className="analysis-card-title">
              Нажмите Загрузить, чтобы подгрузить сервисы из zabbix
            </Text>
          }
          size="small"
          className="analysis-card"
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
            className="analysis-control analysis-control--spaced-right"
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
            className="analysis-control analysis-control--spaced-left"
            value={dateDefaultForDatePicker}
            onChange={(value) => {
              setDateDefaultForDatePicker(value);
            }}
          />

          <Select
            size="small"
            placeholder="Выберите уровень сработки"
            mode="multiple"
            className="analysis-control analysis-control--spaced-left"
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

          <div className="analysis-actions">
            <Button
              type="primary"
              icon={<DownloadOutlined />}
              onClick={handleAlertMonth}
              size="small"
              disabled={(selectedServices?.length ?? 0) === 0}
            >
              Выполнить запрос
            </Button>
            {error && <p className="analysis-error">{error}</p>}
          </div>
        </Card>

        <main className="main">
          {alertsDataAll.length !== 0 && (
            <>
              <Space
                direction="vertical"
                size="middle"
                className="analysis-section"
              >
                <Card
                  title={
                    <Text strong className="analysis-card-title">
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
                    className="analysis-table"
                  />
                </Card>
              </Space>

              <Space
                direction="vertical"
                size="middle"
                className="analysis-section"
              >
                <Card
                  title={
                    <Text strong className="analysis-card-title">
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
                    className="analysis-table"
                  />
                  <Button
                    type="primary"
                    icon={<DownloadOutlined />}
                    onClick={() => exportAnalysisSummaryToExcel(tableData_3)}
                    className="analysis-export-button"
                  >
                    Выгрузить в Excel
                  </Button>
                </Card>
              </Space>

              <Space
                direction="vertical"
                size="middle"
                className="analysis-section"
              >
                <Card
                  title={
                    <Text strong className="analysis-card-title">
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
                    <Text strong className="analysis-card-title">
                      Детализация сработок
                    </Text>
                  }
                  size="small"
                  className="analysis-details-card"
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
                      className="analysis-table"
                    />
                  </div>

                  <Button
                    type="primary"
                    icon={<DownloadOutlined />}
                    onClick={() =>
                      exportAnalysisAlertsToExcel(
                        alertsDataAll,
                        convertTimestampToDate,
                      )
                    }
                    className="analysis-export-button"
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
