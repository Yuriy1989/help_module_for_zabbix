// C:\Server\data\htdocs\modulewebreactforzabbix\src\pages\reportTemplatesCheck.jsx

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
  Select,
  Table,
  Tag,
  message,
  Input,
  Radio,
} from "antd";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";

import { api } from "../utils/Api";
import { TOKEN, ZABBIX_SERVER } from "../utils/constants";
import "./reportError.css"; // тёмная тема

const { Text } = Typography;
const { Option } = Select;
const { Search } = Input;

const REQUIRED_TEMPLATES_BY_GROUP = {
  "Linux servers": [
    "Linux by Zabbix agent",
    "Linux by Zabbix agent active",
  ],
  "Windows servers": [
    "Windows by Zabbix agent",
    "Windows by Zabbix agent active",
  ],
  "DB MySQL": ["Linux by Zabbix agent", "MySQL by Zabbix"],
  "DB PostgreSQL": ["Linux by Zabbix agent", "PostgreSQL by Zabbix"],
};

const ReportTemplatesCheck = () => {
  const [templates, setTemplates] = useState([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);

  const [selectedTemplateIds, setSelectedTemplateIds] = useState([]);

  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState([]);

  const [allHosts, setAllHosts] = useState([]);
  const [allHostsLoaded, setAllHostsLoaded] = useState(false);

  const [coverageStats, setCoverageStats] = useState(null);

  // === режимы: manual | byGroup | coverage ===
  const [mode, setMode] = useState("manual");
  const [onlyWithProblems, setOnlyWithProblems] = useState(false);

  // === фильтры/поиск/пагинация ===
  const [searchText, setSearchText] = useState("");
  const [templateCountFilter, setTemplateCountFilter] = useState("all"); // all | 0 | 1 | 2 | 3 | "4+"
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 20,
  });

  // При изменении фильтров/поиска/самих rows сбрасываем страницу на 1
  useEffect(() => {
    setPagination((prev) => ({ ...prev, current: 1 }));
  }, [searchText, templateCountFilter, rows]);

  // === Загрузка списка шаблонов (один раз при заходе) ===
  useEffect(() => {
    const loadTemplates = async () => {
      setTemplatesLoading(true);
      try {
        const data = await api.getTemplates(TOKEN, ZABBIX_SERVER);
        const list = data?.result || data || [];
        setTemplates(list);
      } catch (e) {
        console.error("Ошибка загрузки шаблонов", e);
        message.error("Не удалось загрузить список шаблонов");
      } finally {
        setTemplatesLoading(false);
      }
    };

    loadTemplates();
  }, []);

  const templateOptions = useMemo(
    () =>
      (templates || []).map((t) => ({
        value: t.templateid,
        label: t.name,
      })),
    [templates]
  );

  // === Универсальная загрузка всех хостов (host.get) — вызывается только по кнопкам ===
  const fetchAllHosts = async () => {
    if (allHostsLoaded && allHosts.length) {
      return allHosts;
    }

    setLoading(true);
    try {
      const hosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name"],
          // здесь добавили type, чтобы отличать Agent/SNMP
          selectInterfaces: ["interfaceid", "ip", "type"],
          selectGroups: ["groupid", "name"],
          selectParentTemplates: ["templateid", "name"],
        },
        id: 6001,
        timeoutMs: 20000,
      });

      const list = hosts || [];
      setAllHosts(list);
      setAllHostsLoaded(true);
      return list;
    } catch (e) {
      console.error("Ошибка host.get", e);
      message.error(e?.message || "Не удалось загрузить список хостов");
      throw e;
    } finally {
      setLoading(false);
    }
  };

  // === Помощник для построения строки host → row ===
  const buildRowFromHost = (h, extra = {}) => {
    const hostTemplates = h.parentTemplates || [];
    const hostInterfaces = h.interfaces || [];
    const groups = h.groups || [];

    const ipList = hostInterfaces.map((i) => i.ip).filter(Boolean);
    const groupNames = groups.map((g) => g.name).filter(Boolean);

    return {
      key: h.hostid,
      hostid: h.hostid,
      host: h.host,
      name: h.name || h.host,
      ips: ipList.join(", "),
      ipCount: ipList.length,
      groupNames,
      groupsText: groupNames.join(", "),
      templatesOnHost: hostTemplates,
      templatesCount: hostTemplates.length,
      ...extra,
    };
  };

  // === Проверка по выбранным ВРУЧНУЮ шаблонам (селект) ===
  const handleCheckTemplates = async () => {
    if (!selectedTemplateIds || selectedTemplateIds.length === 0) {
      message.warning("Выберите хотя бы один шаблон для проверки");
      return;
    }

    let hosts;
    try {
      hosts = await fetchAllHosts();
    } catch {
      return;
    }

    const selectedTemplatesMap = new Map(
      templates
        .filter((t) => selectedTemplateIds.includes(t.templateid))
        .map((t) => [t.templateid, t.name])
    );

    const processed = (hosts || []).map((h) => {
      const hostTemplates = h.parentTemplates || [];
      const tplIdsOnHost = new Set(
        hostTemplates.map((t) => String(t.templateid))
      );

      const missingTemplateIds = selectedTemplateIds.filter(
        (tplId) => !tplIdsOnHost.has(String(tplId))
      );

      const missingTemplateNames = missingTemplateIds.map(
        (id) => selectedTemplatesMap.get(id) || id
      );

      const base = buildRowFromHost(h, {
        missingTemplateNames,
        hasAllRequired: missingTemplateIds.length === 0,
      });

      return base;
    });

    const finalRows =
      mode === "manual" && onlyWithProblems
        ? processed.filter((r) => !r.hasAllRequired)
        : processed;

    setRows(finalRows);
    setCoverageStats(null); // чтобы не путать с режимом ARM-покрытия
  };

  // === Проверка обязательных шаблонов по группам ===
  const handleCheckRequiredTemplatesByGroup = async () => {
    let hosts;
    try {
      hosts = await fetchAllHosts();
    } catch {
      return;
    }

    const rowsForTable = [];

    (hosts || []).forEach((h) => {
      const hostTemplates = h.parentTemplates || [];
      const hostTemplateNames = new Set(
        hostTemplates.map((t) => t.name).filter(Boolean)
      );
      const groups = h.groups || [];
      const groupNames = groups.map((g) => g.name).filter(Boolean);

      // Собираем все обязательные шаблоны по всем группам, в которых состоит хост
      const requiredSet = new Set();
      groupNames.forEach((gName) => {
        const requiredForGroup = REQUIRED_TEMPLATES_BY_GROUP[gName];
        if (requiredForGroup && requiredForGroup.length) {
          requiredForGroup.forEach((tplName) => requiredSet.add(tplName));
        }
      });

      // Если ни одна группа хоста не описана в конфиге — пропускаем
      if (!requiredSet.size) return;

      const missingTemplateNames = Array.from(requiredSet).filter(
        (tplName) => !hostTemplateNames.has(tplName)
      );

      const row = buildRowFromHost(h, {
        missingTemplateNames,
        hasAllRequired: missingTemplateNames.length === 0,
      });

      if (mode === "byGroup" && onlyWithProblems && row.hasAllRequired) {
        return;
      }

      rowsForTable.push(row);
    });

    if (!rowsForTable.length) {
      message.info(
        "Не найдено хостов, подпадающих под конфиг REQUIRED_TEMPLATES_BY_GROUP или все в порядке."
      );
    }

    setRows(rowsForTable);
    setCoverageStats(null);
  };

  // === Выгрузка всех хостов + групп в Excel ===
  const handleExportHostsExcel = async () => {
    let hosts;
    try {
      hosts = await fetchAllHosts();
    } catch {
      return;
    }

    if (!hosts || !hosts.length) {
      message.warning("Список хостов пуст, нечего выгружать");
      return;
    }

    const rowsAoA = [
      [
        "HostID",
        "Host technical",
        "Name",
        "IPs",
        "Groups",
        "Templates count",
        "Templates",
      ],
    ];

    hosts.forEach((h) => {
      const hostTemplates = h.parentTemplates || [];
      const hostInterfaces = h.interfaces || [];
      const groups = h.groups || [];

      const ipList = hostInterfaces.map((i) => i.ip).filter(Boolean);
      const groupList = groups.map((g) => g.name).filter(Boolean);
      const templatesNames = hostTemplates.map((t) => t.name).filter(Boolean);

      rowsAoA.push([
        h.hostid,
        h.host,
        h.name || h.host,
        ipList.join(", "),
        groupList.join(", "),
        hostTemplates.length,
        templatesNames.join(", "),
      ]);
    });

    const ws = XLSX.utils.aoa_to_sheet(rowsAoA);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Hosts_Groups");

    const wbout = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    const blob = new Blob([wbout], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8",
    });

    const fileName = `zabbix_hosts_groups_${Date.now()}.xlsx`;
    saveAs(blob, fileName);
  };

  // === Проверка покрытия шаблонами по ARM/хостам с IP (0/1/2/3 шаблона) ===
  const handleCheckCoverage = async () => {
    let hosts;
    try {
      hosts = await fetchAllHosts();
    } catch {
      return;
    }

    const processed = (hosts || []).map((h) => buildRowFromHost(h));

    // Хосты с IP (ARM / реальные узлы)
    const withIp = processed.filter((h) => h.ipCount > 0);

    const hostsByCount = {
      0: withIp.filter((h) => h.templatesCount === 0),
      1: withIp.filter((h) => h.templatesCount === 1),
      2: withIp.filter((h) => h.templatesCount === 2),
      3: withIp.filter((h) => h.templatesCount === 3),
    };

    const coverage = {
      total: processed.length,
      withIp: withIp.length,
      byCount: {
        0: {
          count: hostsByCount[0].length,
          hosts: hostsByCount[0].map((h) => h.name || h.host),
        },
        1: {
          count: hostsByCount[1].length,
          hosts: hostsByCount[1].map((h) => h.name || h.host),
        },
        2: {
          count: hostsByCount[2].length,
          hosts: hostsByCount[2].map((h) => h.name || h.host),
        },
        3: {
          count: hostsByCount[3].length,
          hosts: hostsByCount[3].map((h) => h.name || h.host),
        },
      },
    };

    setCoverageStats(coverage);

    // В таблицу: только хосты с IP и количеством шаблонов от 0 до 3
    const rowsForTable = withIp.filter((h) => h.templatesCount <= 3);
    setRows(rowsForTable);
  };

  // === НОВОЕ: Agent/SNMP интерфейс есть, шаблонов нет ===
  const handleCheckAgentSnmpNoTemplates = async () => {
    let hosts;
    try {
      hosts = await fetchAllHosts();
    } catch {
      return;
    }

    const result = [];

    (hosts || []).forEach((h) => {
      const ifaces = h.interfaces || [];
      // Zabbix: type 1 = Agent, 2 = SNMP
      const hasAgentOrSnmp = ifaces.some((i) => {
        const t = Number(i.type);
        return t === 1 || t === 2;
      });

      const templatesCount = (h.parentTemplates || []).length;

      if (hasAgentOrSnmp && templatesCount === 0) {
        result.push(
          buildRowFromHost(h, {
            missingTemplateNames: ["любой OS/Service шаблон"],
            hasAllRequired: false,
          })
        );
      }
    });

    if (!result.length) {
      message.success(
        "Не найдено хостов с Agent/SNMP интерфейсом и без шаблонов."
      );
    }

    setRows(result);
    setCoverageStats(null);
  };

  // === "Большая кнопка": выполнить текущий режим ===
  const handleRunMode = () => {
    if (mode === "manual") return handleCheckTemplates();
    if (mode === "byGroup") return handleCheckRequiredTemplatesByGroup();
    if (mode === "coverage") return handleCheckCoverage();
  };

  // === Глобальный поиск + фильтр по количеству шаблонов ===
  const filteredRows = useMemo(() => {
    let data = Array.isArray(rows) ? [...rows] : [];

    // Фильтр по количеству шаблонов
    if (templateCountFilter !== "all") {
      if (templateCountFilter === "4+") {
        data = data.filter((r) => (r.templatesCount || 0) >= 4);
      } else {
        const n = Number(templateCountFilter);
        data = data.filter((r) => (r.templatesCount || 0) === n);
      }
    }

    // Глобальный поиск
    const q = searchText.trim().toLowerCase();
    if (q) {
      data = data.filter((r) => {
        const fields = [
          r.name,
          r.host,
          r.ips,
          r.groupsText,
          (r.templatesOnHost || [])
            .map((t) => t.name)
            .join(", "),
          (r.missingTemplateNames || []).join(", "),
        ];
        return fields
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(q));
      });
    }

    return data;
  }, [rows, templateCountFilter, searchText]);

  // === Фильтры для колонки "Группы" ===
  const groupFilterOptions = useMemo(() => {
    const set = new Set();
    (rows || []).forEach((r) => {
      (r.groupNames || []).forEach((g) => set.add(g));
    });
    return Array.from(set)
      .sort((a, b) => a.localeCompare(b))
      .map((g) => ({ text: g, value: g }));
  }, [rows]);

  const columns = useMemo(
    () => [
      {
        title: "Хост",
        dataIndex: "name",
        key: "name",
        width: 250,
        sorter: (a, b) =>
          (a.name || a.host || "").localeCompare(b.name || b.host || ""),
        render: (text, record) => (
          <span>
            {text}{" "}
            <Text type="secondary" style={{ fontSize: 11 }}>
              ({record.host})
            </Text>
          </span>
        ),
      },
      {
        title: "IP",
        dataIndex: "ips",
        key: "ips",
        width: 180,
        sorter: (a, b) => (a.ips || "").localeCompare(b.ips || ""),
      },
      {
        title: "Кол-во шаблонов",
        dataIndex: "templatesCount",
        key: "templatesCount",
        width: 140,
        sorter: (a, b) => (a.templatesCount || 0) - (b.templatesCount || 0),
      },
      {
        title: "Привязанные шаблоны",
        dataIndex: "templatesOnHost",
        key: "templatesOnHost",
        render: (tpls) =>
          (tpls || []).length ? (
            (tpls || []).map((t) => (
              <Tag key={t.templateid} style={{ marginBottom: 2 }}>
                {t.name}
              </Tag>
            ))
          ) : (
            <Text type="secondary">нет шаблонов</Text>
          ),
      },
    ],
    [groupFilterOptions]
  );

  // === Сводка по текущему набору (после фильтрации) ===
  const summary = useMemo(() => {
    const total = filteredRows.length;
    const byCount = { 0: 0, 1: 0, 2: 0, 3: 0, "4+": 0 };
    let withIp = 0;
    const groupsMap = new Map();

    (filteredRows || []).forEach((r) => {
      const cnt = r.templatesCount || 0;
      if (cnt === 0) byCount[0]++;
      else if (cnt === 1) byCount[1]++;
      else if (cnt === 2) byCount[2]++;
      else if (cnt === 3) byCount[3]++;
      else if (cnt >= 4) byCount["4+"]++;

      if (r.ipCount > 0) withIp++;

      (r.groupNames || []).forEach((g) =>
        groupsMap.set(g, (groupsMap.get(g) || 0) + 1)
      );
    });

    const topGroups = Array.from(groupsMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    return {
      total,
      byCount,
      withIp,
      groupsCount: groupsMap.size,
      topGroups,
    };
  }, [filteredRows]);

  const formatHostsList = (hosts) => {
    if (!hosts || !hosts.length) return "—";
    const max = 50; // чтобы не ронять браузер, если их очень много
    const visible = hosts.slice(0, max).join(", ");
    const extra =
      hosts.length > max ? ` и ещё ${hosts.length - max} хостов` : "";
    return visible + extra;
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
      {(loading || templatesLoading) && (
        <div className="loading-overlay">
          <Spin size="large" />
        </div>
      )}

      <Space
        direction="vertical"
        size="middle"
        style={{ display: "flex", padding: 12 }}
      >
        {/* ШАГ 1. Выбор режима и запуск проверки */}
        <Card
          title={
            <Text strong style={{ fontSize: 16 }}>
              Шаг 1. Выбор режима проверки и запуск
            </Text>
          }
          size="small"
          variant="outlined"
          styles={{ body: { paddingTop: 12, paddingBottom: 12 } }}
        >
          <Space
            direction="vertical"
            size="small"
            style={{ width: "100%" }}
          >
            <Space
              wrap
              align="center"
              style={{ justifyContent: "space-between" }}
            >
              <Space wrap>
                <Text style={{ fontSize: 13 }}>Режим проверки:</Text>
                <Radio.Group
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  buttonStyle="solid"
                >
                  <Radio.Button value="manual">
                    По выбранным шаблонам
                  </Radio.Button>
                  <Radio.Button value="byGroup">
                    По группам (обязательные)
                  </Radio.Button>
                  <Radio.Button value="coverage">
                    ARM / IP покрытие (0-3 шаблона)
                  </Radio.Button>
                </Radio.Group>
              </Space>

              <Space wrap>
                {(mode === "manual" || mode === "byGroup") && (
                  <Button
                    type={onlyWithProblems ? "default" : "dashed"}
                    onClick={() => setOnlyWithProblems((v) => !v)}
                  >
                    {onlyWithProblems
                      ? "Показывать все хосты"
                      : "Только с проблемами"}
                  </Button>
                )}

                <Button type="primary" onClick={handleRunMode}>
                  Выполнить проверку
                </Button>
              </Space>
            </Space>

            {/* Контекстная подсказка по режиму */}
            <Text type="secondary" style={{ fontSize: 12 }}>
              {mode === "manual" &&
                "Ручной режим: выберите шаблоны ниже и проверьте, на каких хостах они отсутствуют."}
              {mode === "byGroup" &&
                "По группам: для выбранных в конфиге групп проверяется наличие обязательных шаблонов (например, Linux by Zabbix для Linux servers)."}
              {mode === "coverage" &&
                "Покрытие ARM / IP: проверяются только хосты с IP, строится разбивка по количеству шаблонов (0–3)."}
            </Text>

            {/* Параметры режима: шаблоны и экспорт */}
            <Divider style={{ margin: "10px 0" }} />

            <Space
              wrap
              align="center"
              style={{ width: "100%", justifyContent: "space-between" }}
            >
              <Space wrap align="center">
                {mode === "manual" && (
                  <Select
                    mode="multiple"
                    style={{ minWidth: 360 }}
                    placeholder="Выберите обязательные шаблоны (ручной режим)"
                    value={selectedTemplateIds}
                    onChange={setSelectedTemplateIds}
                    loading={templatesLoading}
                    optionFilterProp="label"
                    showSearch
                    maxTagCount="responsive"
                    filterOption={(input, option) =>
                      (option?.label || "")
                        .toLowerCase()
                        .includes(input.toLowerCase())
                    }
                  >
                    {templateOptions.map((tpl) => (
                      <Option
                        key={tpl.value}
                        value={tpl.value}
                        label={tpl.label}
                      >
                        {tpl.label}
                      </Option>
                    ))}
                  </Select>
                )}

                {mode === "byGroup" && (
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    Набор обязательных шаблонов задаётся в
                    <Text code> REQUIRED_TEMPLATES_BY_GROUP </Text>
                    (см. код страницы).
                  </Text>
                )}
              </Space>

              <Space wrap>
                <Button onClick={handleExportHostsExcel}>
                  Экспорт: все хосты в Excel
                </Button>

                <Button onClick={handleCheckAgentSnmpNoTemplates}>
                  Agent/SNMP есть, шаблонов нет
                </Button>
              </Space>
            </Space>
          </Space>
        </Card>

        {/* ШАГ 2. Поиск / фильтрация */}
        <Card
          size="small"
          variant="outlined"
          title={
            <Text strong style={{ fontSize: 14 }}>
              Шаг 2. Поиск и фильтрация по результатам проверки
            </Text>
          }
        >
          <Space
            direction="vertical"
            size="small"
            style={{ width: "100%" }}
          >
            <Space
              wrap
              style={{ width: "100%", justifyContent: "space-between" }}
            >
              <Search
                allowClear
                placeholder="Поиск по хосту, IP, группам, шаблонам..."
                style={{ minWidth: 260, maxWidth: 420 }}
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />

              <Space wrap align="center">
                <Text>Фильтр по кол-ву шаблонов:</Text>
                <Select
                  value={templateCountFilter}
                  onChange={setTemplateCountFilter}
                  style={{ width: 200 }}
                >
                  <Option value="all">Все</Option>
                  <Option value="0">0 (без шаблонов)</Option>
                  <Option value="1">1 шаблон</Option>
                  <Option value="2">2 шаблона</Option>
                  <Option value="3">3 шаблона</Option>
                  <Option value="4+">4 и более</Option>
                </Select>
              </Space>
            </Space>

            <Text type="secondary" style={{ fontSize: 12 }}>
              Фильтр “0 / 1 / 2 / 3 / 4+” работает ко всем режимам. Дополнительно
              по группам можно фильтровать прямо в заголовке столбца “Группы”.
            </Text>
          </Space>
        </Card>

        {/* Сводка по текущему набору (после фильтрации) */}
        <Card size="small" variant="outlined">
          <Space
            direction="vertical"
            size="small"
            style={{ width: "100%" }}
          >
            <Space
              wrap
              split={
                <Divider
                  type="vertical"
                  style={{ borderColor: "#334155" }}
                />
              }
            >
              <Text>
                Всего строк (до фильтров/поиска):{" "}
                <Text strong>{rows?.length ?? 0}</Text>
              </Text>
              <Text>
                Отображается после фильтрации:{" "}
                <Text strong>{filteredRows?.length ?? 0}</Text>
              </Text>
              <Text>
                Хостов с IP (в текущей выборке):{" "}
                <Text strong>{summary.withIp}</Text>
              </Text>
              <Text>
                Хостов без шаблонов (0):{" "}
                <Text strong type="danger">
                  {summary.byCount[0]}
                </Text>
              </Text>
              <Text>
                1 шаблон: <Text strong>{summary.byCount[1]}</Text>
              </Text>
              <Text>
                2 шаблона: <Text strong>{summary.byCount[2]}</Text>
              </Text>
              <Text>
                3 шаблона: <Text strong>{summary.byCount[3]}</Text>
              </Text>
              <Text>
                4+ шаблонов: <Text strong>{summary.byCount["4+"]}</Text>
              </Text>
            </Space>

            {summary.topGroups?.length > 0 && (
              <>
                <Divider style={{ borderColor: "#334155", margin: "6px 0" }} />
                <Text strong>Топ групп по количеству хостов:</Text>
                <Space wrap>
                  {summary.topGroups.map(([g, cnt]) => (
                    <Tag key={g}>
                      {g}: {cnt}
                    </Tag>
                  ))}
                </Space>
              </>
            )}
          </Space>
        </Card>

        {/* Сводка по ARM / IP (если запускался режим coverage) */}
        {coverageStats && (
          <Card
            size="small"
            variant="outlined"
            title={
              <Text strong style={{ fontSize: 14 }}>
                Дополнительно: покрытие шаблонами для хостов с IP (ARM / IP
                режим)
              </Text>
            }
          >
            <Space
              direction="vertical"
              size="small"
              style={{ width: "100%" }}
            >
              <Space
                wrap
                split={
                  <Divider
                    type="vertical"
                    style={{ borderColor: "#334155" }}
                  />
                }
              >
                <Text>
                  Всего хостов (в выборке):{" "}
                  <Text strong>{coverageStats.total}</Text>
                </Text>
                <Text>
                  Хостов с IP:{" "}
                  <Text strong>{coverageStats.withIp}</Text>
                </Text>
                <Text>
                  ARM/хосты с IP и 0 шаблонов (не мониторятся):{" "}
                  <Text strong type="danger">
                    {coverageStats.byCount[0].count}
                  </Text>
                </Text>
                <Text>
                  1 шаблон:{" "}
                  <Text strong>
                    {coverageStats.byCount[1].count}
                  </Text>
                </Text>
                <Text>
                  2 шаблона:{" "}
                  <Text strong>
                    {coverageStats.byCount[2].count}
                  </Text>
                </Text>
                <Text>
                  3 шаблона:{" "}
                  <Text strong>
                    {coverageStats.byCount[3].count}
                  </Text>
                </Text>
              </Space>

              <Divider style={{ borderColor: "#334155" }} />

              <Text>
                <Text strong>ARM/хосты с IP и 0 шаблонов:</Text>{" "}
                {formatHostsList(coverageStats.byCount[0].hosts)}
              </Text>

              <Text>
                <Text strong>Хосты с 1 шаблоном:</Text>{" "}
                {formatHostsList(coverageStats.byCount[1].hosts)}
              </Text>

              <Text>
                <Text strong>Хосты с 2 шаблонами:</Text>{" "}
                {formatHostsList(coverageStats.byCount[2].hosts)}
              </Text>

              <Text>
                <Text strong>Хосты с 3 шаблонами:</Text>{" "}
                {formatHostsList(coverageStats.byCount[3].hosts)}
              </Text>
            </Space>
          </Card>
        )}

        {/* ШАГ 3. Таблица результатов */}
        <Card
          size="small"
          variant="outlined"
          title={
            <Text strong style={{ fontSize: 14 }}>
              Шаг 3. Результаты проверки (фильтруются и ищутся по таблице)
            </Text>
          }
        >
          <main className="main">
            <div className="table">
              <Table
                size="small"
                columns={columns}
                dataSource={filteredRows}
                pagination={{
                  current: pagination.current,
                  pageSize: pagination.pageSize,
                  showSizeChanger: true,
                  pageSizeOptions: ["20", "50", "100", "200"],
                  onChange: (page, pageSize) =>
                    setPagination({ current: page, pageSize }),
                  showTotal: (total, range) =>
                    `${range[0]}–${range[1]} из ${total}`,
                }}
                rowClassName={(_, index) =>
                  index % 2 === 0 ? "row-even" : "row-odd"
                }
              />
            </div>
          </main>
        </Card>
      </Space>
    </ConfigProvider>
  );
};

export default ReportTemplatesCheck;
