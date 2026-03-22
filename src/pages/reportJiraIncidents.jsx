import { useCallback, useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  ConfigProvider,
  Divider,
  Input,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
  message,
  theme,
} from "antd";
import {
  JIRA_BASE_URL,
  JIRA_DEFAULT_JQL,
  JIRA_POLL_INTERVAL_MS,
  JIRA_PROXY_URL,
} from "../utils/constants";
import {
  buildJiraBasicAuthHeader,
  defaultJiraMonitorConfig,
  JIRA_MONITOR_STORAGE_KEY,
  JIRA_QUEUE_PATH,
  jiraApi,
  mapJiraIssuesToMonitorRows,
} from "../utils/ApiJira";
import "./reportJiraIncidents.css";

const { Text, Link } = Typography;

const parseDate = (value) => {
  if (!value) return "-";
  const parsed = dayjs(value);
  return parsed.isValid() ? parsed.format("DD.MM.YYYY HH:mm:ss") : String(value);
};

const expandedRowRender = (record) => {
  const columns = [
    {
      title: "Поле",
      dataIndex: "fieldName",
      key: "fieldName",
      width: 320,
    },
    {
      title: "Статус",
      dataIndex: "status",
      key: "status",
      width: 140,
      render: (status) => {
        if (status === "filled") return <Tag color="success">Заполнено</Tag>;
        if (status === "unknown") return <Tag color="gold">Не найдено</Tag>;
        return <Tag color="error">Пусто</Tag>;
      },
    },
    {
      title: "Значение",
      dataIndex: "value",
      key: "value",
      render: (value) => <Text>{value}</Text>,
    },
  ];

  return (
    <Table
      rowKey={(item) => item.fieldName}
      columns={columns}
      dataSource={record.fieldChecks}
      pagination={false}
      size="small"
    />
  );
};

const ReportJiraIncidents = () => {
  const [config, setConfig] = useState(defaultJiraMonitorConfig);
  const [loading, setLoading] = useState(false);
  const [issues, setIssues] = useState([]);
  const [lastRunAt, setLastRunAt] = useState(null);
  const [errorText, setErrorText] = useState("");
  const [configHydrated, setConfigHydrated] = useState(false);

  useEffect(() => {
    const savedConfig = window.localStorage.getItem(JIRA_MONITOR_STORAGE_KEY);
    if (savedConfig) {
      try {
        const parsedConfig = JSON.parse(savedConfig);
        setConfig((current) => ({ ...current, ...parsedConfig }));
      } catch (error) {
        console.error("Ошибка чтения настроек Jira", error);
      }
    }
    setConfigHydrated(true);
  }, []);

  const saveConfig = () => {
    window.localStorage.setItem(JIRA_MONITOR_STORAGE_KEY, JSON.stringify(config));
    message.success("Настройки Jira сохранены локально в браузере");
  };

  const loadIssues = useCallback(async (showSuccessMessage = false) => {
    if (!config.username.trim() || !config.password.trim()) {
      message.warning("Укажите логин и пароль Jira");
      return;
    }

    setLoading(true);
    setErrorText("");

    try {
      const authHeader = buildJiraBasicAuthHeader(
        config.username.trim(),
        config.password
      );

      const baseUrl = config.useProxy
        ? config.proxyUrl.trim() || JIRA_PROXY_URL
        : config.jiraUrl.trim() || JIRA_BASE_URL;

      const response = await jiraApi.getIssues({
        baseUrl,
        authHeader,
        jql: config.jql.trim() || JIRA_DEFAULT_JQL,
      });

      const jiraBrowserUrl = config.jiraUrl.trim() || JIRA_BASE_URL;
      const processedIssues = mapJiraIssuesToMonitorRows(response, jiraBrowserUrl);
      setIssues(processedIssues);
      setLastRunAt(new Date().toISOString());

      if (showSuccessMessage) {
        message.success(`Загружено инцидентов: ${processedIssues.length}`);
      }
    } catch (error) {
      console.error("Ошибка загрузки Jira инцидентов", error);
      setIssues([]);
      setErrorText(
        error?.message ||
          "Не удалось получить данные из Jira. Проверьте доступ, логин/пароль и прокси."
      );
    } finally {
      setLoading(false);
    }
  }, [config]);

  useEffect(() => {
    if (!configHydrated) return;
    if (!config.username.trim() || !config.password.trim()) return;
    if (lastRunAt) return;

    loadIssues(false);
  }, [configHydrated, config.username, config.password, lastRunAt, loadIssues]);

  useEffect(() => {
    if (!config.autoRefresh) return undefined;
    if (!config.username.trim() || !config.password.trim()) return undefined;

    const intervalId = window.setInterval(() => {
      loadIssues(false);
    }, JIRA_POLL_INTERVAL_MS);

    return () => window.clearInterval(intervalId);
  }, [
    config.autoRefresh,
    config.password,
    config.proxyUrl,
    config.jiraUrl,
    config.useProxy,
    config.username,
    config.jql,
    loadIssues,
  ]);

  const stats = useMemo(() => {
    const total = issues.length;
    const completed = issues.filter((issue) => issue.missingFields.length === 0).length;
    const incomplete = total - completed;
    const fieldsNotFound = issues.reduce(
      (count, issue) =>
        count + issue.fieldChecks.filter((item) => item.status === "unknown").length,
      0
    );

    return {
      total,
      completed,
      incomplete,
      fieldsNotFound,
    };
  }, [issues]);

  const columns = [
    {
      title: "Инцидент",
      dataIndex: "issueKey",
      key: "issueKey",
      width: 140,
      render: (issueKey, record) => (
        <Link href={record.issueUrl} target="_blank" rel="noreferrer">
          {issueKey}
        </Link>
      ),
    },
    {
      title: "Тема",
      dataIndex: "summary",
      key: "summary",
      ellipsis: true,
    },
    {
      title: "Создан",
      dataIndex: "created",
      key: "created",
      width: 180,
      render: (value) => parseDate(value),
    },
    {
      title: "Статус",
      dataIndex: "status",
      key: "status",
      width: 150,
    },
    {
      title: "Заполнено",
      dataIndex: "completion",
      key: "completion",
      width: 120,
      sorter: (left, right) => left.completion - right.completion,
      render: (completion) => {
        const color =
          completion === 100 ? "success" : completion >= 50 ? "gold" : "error";
        return <Tag color={color}>{completion}%</Tag>;
      },
    },
    {
      title: "Проблемы",
      dataIndex: "missingFields",
      key: "missingFields",
      render: (missingFields) =>
        missingFields.length === 0 ? (
          <Tag color="success">Все поля заполнены</Tag>
        ) : (
          <Space size={[4, 4]} wrap>
            {missingFields.map((field) => (
              <Tag color="error" key={field}>
                {field}
              </Tag>
            ))}
          </Space>
        ),
    },
  ];

  const queueUrl = `${config.jiraUrl.trim() || JIRA_BASE_URL}${JIRA_QUEUE_PATH}`;
  const nextRunAt = lastRunAt
    ? dayjs(lastRunAt).add(JIRA_POLL_INTERVAL_MS, "millisecond").format("DD.MM.YYYY HH:mm:ss")
    : "-";

  return (
    <ConfigProvider
      theme={{
        algorithm: theme.darkAlgorithm,
        token: {
          colorPrimary: "#2f855a",
          colorInfo: "#2f855a",
          colorBgBase: "#07131a",
          colorBgContainer: "#0f1f28",
          colorBorder: "#1d3642",
          borderRadius: 12,
          fontSize: 13,
        },
        components: {
          Card: { headerBg: "#0c1a22", colorBorderSecondary: "#1d3642" },
          Table: {
            headerBg: "#0c1a22",
            headerSplitColor: "#1d3642",
            borderColor: "#1d3642",
          },
          Tag: { defaultColor: "#203844" },
        },
      }}
    >
      {loading && (
        <div className="loading-overlay">
          <Spin size="large" />
        </div>
      )}

      <Space direction="vertical" size="middle" style={{ display: "flex", padding: 12 }}>
        <Card
          title={<Text strong style={{ fontSize: 16 }}>Мониторинг инцидентов Jira</Text>}
          size="small"
          variant="outlined"
        >
          <Space direction="vertical" style={{ display: "flex" }} size="middle">
            <Alert
              type="info"
              showIcon
              message="Экран проверяет инциденты по JQL и обновляется каждые 12 часов, пока страница открыта."
              description={
                <span>
                  Для полностью автономного фонового бота нужен отдельный backend или cron-задача.
                  Очередь Jira:{" "}
                  <Link href={queueUrl} target="_blank" rel="noreferrer">
                    {queueUrl}
                  </Link>
                </span>
              }
            />

            <div className="jira-monitor-grid">
              <Input
                value={config.jiraUrl}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    jiraUrl: event.target.value,
                  }))
                }
                placeholder="https://jira.vseinstrumenti.ru"
                addonBefore="Jira URL"
              />
              <Input
                value={config.proxyUrl}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    proxyUrl: event.target.value,
                  }))
                }
                placeholder="/jira-api"
                addonBefore="Proxy URL"
              />
              <Input
                value={config.username}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    username: event.target.value,
                  }))
                }
                placeholder="Логин Jira"
                addonBefore="Логин"
              />
              <Input.Password
                value={config.password}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    password: event.target.value,
                  }))
                }
                placeholder="Пароль Jira"
                addonBefore="Пароль"
              />
            </div>

            <Input.TextArea
              value={config.jql}
              onChange={(event) =>
                setConfig((current) => ({
                  ...current,
                  jql: event.target.value,
                }))
              }
              rows={3}
              placeholder={JIRA_DEFAULT_JQL}
            />

            <Space wrap>
              <Checkbox
                checked={config.useProxy}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    useProxy: event.target.checked,
                  }))
                }
              >
                Использовать nginx-прокси `/jira-api`
              </Checkbox>
              <Checkbox
                checked={config.autoRefresh}
                onChange={(event) =>
                  setConfig((current) => ({
                    ...current,
                    autoRefresh: event.target.checked,
                  }))
                }
              >
                Автообновление раз в 12 часов
              </Checkbox>
            </Space>

            <Space wrap>
              <Button type="primary" onClick={() => loadIssues(true)}>
                Проверить инциденты
              </Button>
              <Button onClick={saveConfig}>Сохранить настройки</Button>
            </Space>
          </Space>
        </Card>

        {errorText && (
          <Alert
            type="error"
            showIcon
            message="Ошибка получения данных Jira"
            description={errorText}
          />
        )}

        <Card size="small" variant="outlined">
          <Space split={<Divider type="vertical" style={{ borderColor: "#2a4956" }} />}>
            <Text>
              Всего инцидентов: <Text strong>{stats.total}</Text>
            </Text>
            <Text>
              Полностью заполнено: <Text strong>{stats.completed}</Text>
            </Text>
            <Text>
              Есть незаполненные поля: <Text strong>{stats.incomplete}</Text>
            </Text>
            <Text>
              Поля не найдены в Jira: <Text strong>{stats.fieldsNotFound}</Text>
            </Text>
          </Space>
        </Card>

        <Card size="small" variant="outlined">
          <Space split={<Divider type="vertical" style={{ borderColor: "#2a4956" }} />}>
            <Text>
              Последняя проверка: <Text strong>{parseDate(lastRunAt)}</Text>
            </Text>
            <Text>
              Следующее автообновление: <Text strong>{nextRunAt}</Text>
            </Text>
          </Space>
        </Card>

        <Table
          rowKey="key"
          columns={columns}
          dataSource={issues}
          expandable={{ expandedRowRender }}
          pagination={{ pageSize: 20, showSizeChanger: true }}
        />
      </Space>
    </ConfigProvider>
  );
};

export default ReportJiraIncidents;
