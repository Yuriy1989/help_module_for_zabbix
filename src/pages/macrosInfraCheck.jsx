import { useMemo, useState } from "react";
import { DownloadOutlined } from "@ant-design/icons";
import {
  Alert,
  Button,
  Card,
  ConfigProvider,
  Input,
  Progress,
  Select,
  Space,
  Spin,
  Statistic,
  Table,
  Tag,
  Typography,
  message,
  theme,
} from "antd";
import { api } from "../utils/Api";
import { TOKEN, ZABBIX_SERVER } from "../utils/constants";

const { Text, Title } = Typography;
const { Search } = Input;

const MGMT_CLUSTERS = [
  "DC1-mgmt-Cluster01",
  "DC2-mgmt-Cluster01",
  "DC3-mgmt-Cluster01",
];

const DEV_CLUSTERS = ["ClusterOX1-02", "ClusterOX1-03", "DC4-Cluster01", "DC4-Cluster02"];
const DEV_VM_CLUSTERS = ["ClusterOX1-02", "ClusterOX1-03"];
const PROD_VM_CLUSTERS = [
  "DC1-Cluster01",
  "DC1-Cluster02-vcenter03",
  "DC2-Cluster01",
  "DC2-Cluster02-vcenter03",
  "DC3-Cluster01",
  "DC3-Cluster02-vcenter03",
];
const OFFICE_VM_CLUSTERS = [
  "ClusterKVR-01",
  "ClusterKVR-02",
  "ClusterSPB-01",
  "ClusterCHASH-01",
  "ClusterMSK-01",
  "ClusterDMD-01",
  "ClusterKVR-03",
  "ClusterVLAD-02",
  "ClusterNNOV-02",
];
const DEV_TEST_HV_NAMES = [
  "dc1-esxi003",
  "dc2-esxi003",
  "dc3-esxi003",
  "dc1-esxi004",
  "dc2-esxi004",
  "dc3-esxi004",
];
const OFFICES_HOST_RE = /^(chash|dmd|kvr|msk|nnov|nnv|spb|vlad|vld).*$/i;
const PROD_HOST_RE = /^(dc1|ox1|dc2|ox2|dc3|u8).*$/i;
const VROPS_METRICS_HOST = "infra-dcservices vrops metrics";

const statGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
  gap: 12,
};

const summaryGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
  gap: 12,
  marginBottom: 16,
};

const getTagValues = (host, tagName) =>
  (host?.tags || [])
    .filter((tag) => tag.tag === tagName)
    .map((tag) => String(tag.value ?? ""));

const hasTagValue = (host, tagName, value) =>
  getTagValues(host, tagName).some((tagValue) => tagValue === value);

const hasAnyTagValue = (host, tagName, values) =>
  getTagValues(host, tagName).some((tagValue) => values.includes(tagValue));

const hasTag = (host, tagName) =>
  (host?.tags || []).some((tag) => tag.tag === tagName);

const formatTags = (host) => {
  const tags = host?.tags || [];
  if (!tags.length) return "—";

  return tags
    .slice(0, 6)
    .map((tag) => `${tag.tag}: ${tag.value}`)
    .join(", ");
};

const hasAgentInterface = (host) =>
  Array.isArray(host?.interfaces) &&
  host.interfaces.some((iface) => String(iface?.type) === "1");

const isInMaintenance = (host) => String(host?.maintenance_status ?? "0") === "1";
const isHostEnabled = (host) => String(host?.status ?? "0") === "0";

const toNumber = (value) => {
  const normalized = Number(String(value ?? "").replace(",", "."));
  return Number.isFinite(normalized) ? normalized : 0;
};

const findMetricItemByToken = (items, token) => {
  const normalizedToken = String(token || "").toLowerCase();

  return (items || []).find((item) => {
    const key = String(item?.key_ || "").toLowerCase();
    const name = String(item?.name || "").toLowerCase();
    return key === normalizedToken || name === normalizedToken || key.includes(normalizedToken) || name.includes(normalizedToken);
  });
};

const clusterTags = (clusters) =>
  clusters.map((cluster) => ({
    tag: "HVCLUSTER",
    value: cluster,
    operator: 1,
  }));

const buildPhysicalSections = (hosts) => {
  const management = hosts.filter(
    (host) =>
      hasTagValue(host, "Organization_Service", "infra-bckp") ||
      hasAnyTagValue(host, "HVCLUSTER", MGMT_CLUSTERS),
  );

  const devTest = hosts.filter((host) => hasTagValue(host, "dctest", "DEV-test"));

  const dev = hosts.filter(
    (host) =>
      hasAnyTagValue(host, "HVCLUSTER", DEV_CLUSTERS) && !hasTag(host, "VMNAME"),
  );

  const prod = hosts.filter(
    (host) =>
      PROD_HOST_RE.test(host.host || "") &&
      !hasTagValue(host, "Organization_Service", "infra-bckp") &&
      !hasAnyTagValue(host, "HVCLUSTER", [...MGMT_CLUSTERS, ...DEV_CLUSTERS]) &&
      !hasTagValue(host, "dctest", "DEV-test"),
  );

  return [
    { key: "total", title: "Всего", hosts },
    { key: "prod", title: "3DC-Prod", hosts: prod },
    { key: "dev", title: "DEV", hosts: dev },
    { key: "dev-test", title: "DEV-test", hosts: devTest },
    { key: "management", title: "Management + РК", hosts: management },
  ];
};

const buildVirtualSections = (hosts) => [
  { key: "total", title: "Всего", hosts },
  {
    key: "prod",
    title: "3DC-Prod",
    hosts: hosts.filter((host) => hasAnyTagValue(host, "HVCLUSTER", PROD_VM_CLUSTERS)),
  },
  {
    key: "dev",
    title: "DEV",
    hosts: hosts.filter((host) => hasAnyTagValue(host, "HVCLUSTER", DEV_VM_CLUSTERS)),
  },
  {
    key: "dev-test",
    title: "DEV-test",
    hosts: hosts.filter((host) => hasAnyTagValue(host, "HVNAME", DEV_TEST_HV_NAMES)),
  },
  {
    key: "offices",
    title: "Офисы + склады",
    hosts: hosts.filter((host) => hasAnyTagValue(host, "HVCLUSTER", OFFICE_VM_CLUSTERS)),
  },
  {
    key: "management",
    title: "Management + РК",
    hosts: hosts.filter(
      (host) =>
        hasAnyTagValue(host, "HVCLUSTER", MGMT_CLUSTERS) ||
        (hasTagValue(host, "Organization_Service", "infra-bckp") && hasTag(host, "VMNAME")),
    ),
  },
];

const buildCoverageSummary = (allHosts, sections) => {
  const categorySections = sections.filter((section) => section.key !== "total");
  const categoryMap = new Map();

  categorySections.forEach((section) => {
    section.hosts.forEach((host) => {
      const current = categoryMap.get(host.hostid) || [];
      current.push(section.title);
      categoryMap.set(host.hostid, current);
    });
  });

  const total = sections.find((section) => section.key === "total")?.hosts.length || 0;
  const sumOfCategories = categorySections.reduce((acc, section) => acc + section.hosts.length, 0);
  const uniqueCategorizedIds = new Set(categoryMap.keys());
  const unmatched = allHosts
    .filter((host) => !uniqueCategorizedIds.has(host.hostid))
    .map((host) => ({
      key: host.hostid,
      hostid: host.hostid,
      host: host.host,
      name: host.name,
      enabled: isHostEnabled(host),
      hasAgent: hasAgentInterface(host),
      inMaintenance: isInMaintenance(host),
      tagsText: formatTags(host),
    }));
  const overlaps = allHosts
    .filter((host) => (categoryMap.get(host.hostid) || []).length > 1)
    .map((host) => ({
      key: host.hostid,
      hostid: host.hostid,
      host: host.host,
      name: host.name,
      enabled: isHostEnabled(host),
      hasAgent: hasAgentInterface(host),
      inMaintenance: isInMaintenance(host),
      categories: (categoryMap.get(host.hostid) || []).join(", "),
    }));

  return {
    total,
    sumOfCategories,
    uniqueCategorized: uniqueCategorizedIds.size,
    unmatched,
    overlaps,
  };
};

const uniqHostsById = (hosts) => {
  const map = new Map();
  (hosts || []).forEach((host) => {
    if (host?.hostid) {
      map.set(String(host.hostid), host);
    }
  });
  return [...map.values()];
};

const buildHostExportRows = (hosts) =>
  (hosts || []).map((host) => ({
    hostid: host.hostid || "",
    host: host.host || "",
    name: host.name || "",
    status: isHostEnabled(host) ? "Включен" : "Выключен",
    hasAgent: hasAgentInterface(host) ? "Да" : "Нет",
    inMaintenance: isInMaintenance(host) ? "Да" : "Нет",
    tags: formatTags(host),
  }));

const downloadCsv = (rows, fileName) => {
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("Нет данных для выгрузки");
  }

  const headers = Object.keys(rows[0]);
  const escape = (value) => `"${String(value ?? "").replace(/"/g, '""')}"`;
  const lines = [
    headers.map(escape).join(";"),
    ...rows.map((row) => headers.map((header) => escape(row[header])).join(";")),
  ];

  const blob = new Blob([`\uFEFF${lines.join("\n")}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.URL.revokeObjectURL(url);
};

const buildCountSections = (counts, hostLists = {}) => [
  { key: "total", title: "Всего", hosts: Array(counts.total || 0), exportHosts: hostLists.total || [] },
  { key: "prod", title: "3DC-Prod", hosts: Array(counts.prod || 0), exportHosts: hostLists.prod || [] },
  { key: "dev", title: "DEV", hosts: Array(counts.dev || 0), exportHosts: hostLists.dev || [] },
  {
    key: "dev-test",
    title: "DEV-test",
    hosts: Array(counts["dev-test"] || 0),
    exportHosts: hostLists["dev-test"] || [],
  },
  {
    key: "offices",
    title: "Офисы + склады",
    hosts: Array(counts.offices || 0),
    exportHosts: hostLists.offices || [],
  },
  {
    key: "management",
    title: "Management + РК",
    hosts: Array(counts.management || 0),
    exportHosts: hostLists.management || [],
  },
];

const buildGroupedTagRows = (hosts, tagName) => {
  const groups = new Map();

  (hosts || []).forEach((host) => {
    const values = getTagValues(host, tagName);
    const normalizedValues = values.length ? values : ["—"];

    normalizedValues.forEach((value) => {
      const key = String(value || "—");
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          tagValue: key,
          count: 0,
          enabledCount: 0,
          disabledCount: 0,
          inMaintenanceCount: 0,
          withoutAgentCount: 0,
          hostNames: [],
          technicalHosts: [],
        });
      }

      const current = groups.get(key);
      current.count += 1;
      if (isHostEnabled(host)) current.enabledCount += 1;
      else current.disabledCount += 1;
      if (isInMaintenance(host)) current.inMaintenanceCount += 1;
      if (!hasAgentInterface(host)) current.withoutAgentCount += 1;
      current.hostNames.push(host.name || host.host || "");
      current.technicalHosts.push(host.host || host.name || "");
    });
  });

  return [...groups.values()]
    .map((group) => ({
      ...group,
      hostNames: group.hostNames.join(", "),
      technicalHosts: group.technicalHosts.join(", "),
    }))
    .sort((a, b) => b.count - a.count || a.tagValue.localeCompare(b.tagValue));
};

const buildVirtualMetricRows = (
  zabbixCounts,
  items,
  devTestQueryCount,
  managementBackupQueryCount,
) => {
  const metricConfigs = [
    {
      key: "management",
      title: "Management + РК",
      token: "total_vms_management_all",
      note: "Vrops `total_vms_management_all` + отдельный `host.get` по backup VM.",
    },
    {
      key: "dev",
      title: "DEV",
      token: "total_vms_dev_all",
      note: "Vrops item `total_vms_dev_all`.",
    },
    {
      key: "dev-test",
      title: "DEV-test",
      token: null,
      note: "Отдельный `host.get` по `HVNAME=dc1/2/3-esxi003/004` и `type not physical`.",
    },
    {
      key: "prod",
      title: "3DC-Prod",
      token: "total_vms_3dc_all",
      note: "Vrops item `total_vms_3dc_all`.",
    },
    {
      key: "offices",
      title: "Офисы + склады",
      token: "total_vms_office_all",
      note: "Vrops item `total_vms_office_all`.",
    },
  ];

  const rows = metricConfigs.map((config) => {
    const actual = zabbixCounts[config.key] || 0;
    const aggregateItem = config.token ? findMetricItemByToken(items, config.token) : null;

    let expected = null;
    if (config.key === "dev-test") {
      expected = devTestQueryCount;
    } else if (config.key === "management") {
      expected = toNumber(aggregateItem?.lastvalue) + managementBackupQueryCount;
    } else if (config.token) {
      expected = toNumber(aggregateItem?.lastvalue);
    }

    return {
      key: config.key,
      category: config.title,
      actual,
      expected,
      diff: expected === null ? null : actual - expected,
      missingClusters: aggregateItem || config.key === "dev-test" ? [] : [config.token],
      source:
        config.key === "dev-test"
          ? "Отдельный host.get по HVNAME"
          : config.key === "management"
            ? "Vrops total_vms_management_all + host.get backup"
            : config.token || "host.get only",
      note: config.note,
    };
  });

  const actualTotal = zabbixCounts.total || 0;
  const expectedTotal = (items || [])
    .filter((item) =>
      `${item?.key_ || ""} ${item?.name || ""}`.toLowerCase().includes("total_number_vms-"),
    )
    .reduce((acc, item) => acc + toNumber(item?.lastvalue), 0);

  rows.unshift({
    key: "total",
    category: "Всего",
    actual: actualTotal,
    expected: expectedTotal,
    diff: actualTotal - expectedTotal,
    missingClusters: [],
    source: "Все найденные `total_number_vms-*`",
    note: "Сумма по всем Vrops item для host `infra-dcservices vrops metrics`.",
  });

  return rows;
};

const unmatchedColumns = [
  { title: "Host ID", dataIndex: "hostid", key: "hostid", width: 110 },
  { title: "Technical name", dataIndex: "host", key: "host", width: 240 },
  { title: "Имя", dataIndex: "name", key: "name", width: 280 },
  {
    title: "Статус",
    dataIndex: "enabled",
    key: "enabled",
    width: 110,
    render: (value) => (value ? <Tag color="green">Включен</Tag> : <Tag color="default">Выключен</Tag>),
  },
  {
    title: "Zabbix agent",
    dataIndex: "hasAgent",
    key: "hasAgent",
    width: 130,
    render: (value) => (value ? <Tag color="green">Есть</Tag> : <Tag color="red">Нет</Tag>),
  },
  {
    title: "В ММ",
    dataIndex: "inMaintenance",
    key: "inMaintenance",
    width: 100,
    render: (value) => (value ? <Tag color="magenta">Да</Tag> : <Tag>Нет</Tag>),
  },
  { title: "Теги", dataIndex: "tagsText", key: "tagsText" },
];

const overlapColumns = [
  { title: "Host ID", dataIndex: "hostid", key: "hostid", width: 110 },
  { title: "Technical name", dataIndex: "host", key: "host", width: 240 },
  { title: "Имя", dataIndex: "name", key: "name", width: 280 },
  {
    title: "Статус",
    dataIndex: "enabled",
    key: "enabled",
    width: 110,
    render: (value) => (value ? <Tag color="green">Включен</Tag> : <Tag color="default">Выключен</Tag>),
  },
  {
    title: "Zabbix agent",
    dataIndex: "hasAgent",
    key: "hasAgent",
    width: 130,
    render: (value) => (value ? <Tag color="green">Есть</Tag> : <Tag color="red">Нет</Tag>),
  },
  {
    title: "В ММ",
    dataIndex: "inMaintenance",
    key: "inMaintenance",
    width: 100,
    render: (value) => (value ? <Tag color="magenta">Да</Tag> : <Tag>Нет</Tag>),
  },
  { title: "Категории", dataIndex: "categories", key: "categories" },
];

const SummaryCards = ({ sections, accentKey = "total", onExportSection }) => (
  <div style={statGridStyle}>
    {sections.map((section) => (
      <Card key={section.key} size="small" style={{ background: "#0f172a" }}>
        <Space direction="vertical" size={6} style={{ display: "flex" }}>
          <Text type="secondary">{section.title}</Text>
          <Space align="center" size={8}>
            <Text
              strong
              style={{
                fontSize: 34,
                lineHeight: 1,
                color: section.key === accentKey ? "#a78bfa" : "#f8fafc",
              }}
            >
              {section.hosts.length}
            </Text>
            {onExportSection ? (
              <Button
                type="text"
                size="small"
                icon={<DownloadOutlined />}
                aria-label={`Выгрузить ${section.title}`}
                onClick={() => onExportSection(section)}
              />
            ) : null}
          </Space>
        </Space>
      </Card>
    ))}
  </div>
);

const CoverageSummaryCard = ({ title, summary, coveragePercent, diagnosticText }) => (
  <Card size="small">
    <div style={summaryGridStyle}>
      <Card size="small" style={{ background: "#0f172a" }}>
        <Statistic title="Сумма по категориям" value={summary.sumOfCategories} />
      </Card>
      <Card size="small" style={{ background: "#0f172a" }}>
        <Statistic title="Уникально распределено" value={summary.uniqueCategorized} />
      </Card>
      <Card size="small" style={{ background: "#0f172a" }}>
        <Statistic
          title="Не попало никуда"
          value={summary.unmatched.length}
          valueStyle={{ color: "#f97316" }}
        />
      </Card>
      <Card size="small" style={{ background: "#0f172a" }}>
        <Statistic
          title="Пересечения категорий"
          value={summary.overlaps.length}
          valueStyle={{ color: "#38bdf8" }}
        />
      </Card>
    </div>

    <Space direction="vertical" size="small" style={{ display: "flex" }}>
      <Text style={{ color: "#cbd5e1" }}>
        Покрытие категоризацией: <Text strong>{summary.uniqueCategorized}</Text> из{" "}
        <Text strong>{summary.total}</Text>
      </Text>
      <Progress percent={coveragePercent} />
    </Space>

    <div style={{ marginTop: 16 }}>
      <Alert
        type={summary.unmatched.length > 0 || summary.overlaps.length > 0 ? "warning" : "success"}
        showIcon
        message={
          summary.unmatched.length > 0 || summary.overlaps.length > 0
            ? `${title}: не распределено ${summary.unmatched.length}, пересечений ${summary.overlaps.length}.`
            : `${title}: все объекты распределены по категориям без пересечений.`
        }
        description={
          <span>
            Сумма карточек: <b>{summary.sumOfCategories}</b>. Уникально распределено:{" "}
            <b>{summary.uniqueCategorized}</b>. Всего: <b>{summary.total}</b>.
          </span>
        }
      />
    </div>

    {diagnosticText ? (
      <div style={{ marginTop: 12 }}>
        <Text type="secondary">{diagnosticText}</Text>
      </div>
    ) : null}
  </Card>
);

const FilterableHostsTable = ({
  title,
  rows,
  columns,
  extra,
  emptyText,
  exportFileName,
}) => {
  const [searchValue, setSearchValue] = useState("");
  const [agentFilter, setAgentFilter] = useState("all");
  const [mmFilter, setMmFilter] = useState("all");

  const filteredRows = useMemo(() => {
    const query = searchValue.trim().toLowerCase();

    return (rows || []).filter((row) => {
      const matchesSearch =
        !query ||
        [row.hostid, row.host, row.name, row.tagsText, row.categories]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query));

      const matchesAgent =
        agentFilter === "all" ||
        (agentFilter === "yes" ? row.hasAgent : !row.hasAgent);

      const matchesMm =
        mmFilter === "all" ||
        (mmFilter === "yes" ? row.inMaintenance : !row.inMaintenance);

      return matchesSearch && matchesAgent && matchesMm;
    });
  }, [agentFilter, mmFilter, rows, searchValue]);

  const handleExport = () => {
    downloadCsv(buildHostExportRows(filteredRows), exportFileName);
  };

  return (
    <Card
      size="small"
      title={title}
      extra={extra}
    >
      <Space direction="vertical" size="middle" style={{ display: "flex" }}>
        <Space wrap>
          <Search
            allowClear
            placeholder="Фильтр по hostid / host / name / tags"
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            style={{ width: 320 }}
          />
          <Select
            value={agentFilter}
            onChange={setAgentFilter}
            style={{ width: 170 }}
            options={[
              { value: "all", label: "Agent: все" },
              { value: "yes", label: "Agent: есть" },
              { value: "no", label: "Agent: нет" },
            ]}
          />
          <Select
            value={mmFilter}
            onChange={setMmFilter}
            style={{ width: 150 }}
            options={[
              { value: "all", label: "ММ: все" },
              { value: "yes", label: "ММ: да" },
              { value: "no", label: "ММ: нет" },
            ]}
          />
          <Button onClick={handleExport} disabled={!filteredRows.length}>
            Выгрузить CSV
          </Button>
        </Space>

        <Table
          size="small"
          rowKey="key"
          dataSource={filteredRows}
          columns={columns}
          pagination={{ pageSize: 20, hideOnSinglePage: true }}
          locale={{ emptyText }}
        />
      </Space>
    </Card>
  );
};

const GroupedTagTable = ({ title, rows, tagLabel, exportFileName }) => {
  const [searchValue, setSearchValue] = useState("");

  const filteredRows = useMemo(() => {
    const query = searchValue.trim().toLowerCase();
    if (!query) return rows;

    return (rows || []).filter((row) =>
      String(row.tagValue || "").toLowerCase().includes(query),
    );
  }, [rows, searchValue]);

  const handleExport = () => {
    downloadCsv(filteredRows, exportFileName);
  };

  return (
    <Card size="small" title={title} extra={<Tag color="cyan">{rows.length}</Tag>}>
      <Space direction="vertical" size="middle" style={{ display: "flex" }}>
        <Space wrap>
          <Search
            allowClear
            placeholder={`Фильтр по ${tagLabel}`}
            value={searchValue}
            onChange={(event) => setSearchValue(event.target.value)}
            style={{ width: 320 }}
          />
          <Button onClick={handleExport} disabled={!filteredRows.length}>
            Выгрузить CSV
          </Button>
        </Space>

        <Table
          size="small"
          rowKey="key"
          dataSource={filteredRows}
          columns={[
            { title: tagLabel, dataIndex: "tagValue", key: "tagValue" },
            { title: "Хостов", dataIndex: "count", key: "count", width: 110 },
            { title: "Включено", dataIndex: "enabledCount", key: "enabledCount", width: 110 },
            { title: "Выключено", dataIndex: "disabledCount", key: "disabledCount", width: 110 },
            { title: "В ММ", dataIndex: "inMaintenanceCount", key: "inMaintenanceCount", width: 110 },
            { title: "Без agent", dataIndex: "withoutAgentCount", key: "withoutAgentCount", width: 110 },
          ]}
          pagination={{ pageSize: 20, hideOnSinglePage: true }}
          locale={{ emptyText: `Нет данных по ${tagLabel}` }}
        />
      </Space>
    </Card>
  );
};

const MacrosInfraCheck = () => {
  const [loading, setLoading] = useState(false);
  const [physicalHosts, setPhysicalHosts] = useState([]);
  const [officeHosts, setOfficeHosts] = useState([]);
  const [officePreRegexCount, setOfficePreRegexCount] = useState(0);
  const [virtualHosts, setVirtualHosts] = useState([]);
  const [virtualVropsItems, setVirtualVropsItems] = useState([]);
  const [virtualDevTestQueryCount, setVirtualDevTestQueryCount] = useState(0);
  const [virtualManagementBackupQueryCount, setVirtualManagementBackupQueryCount] = useState(0);
  const [virtualZabbixCounts, setVirtualZabbixCounts] = useState({
    total: 0,
    management: 0,
    dev: 0,
    "dev-test": 0,
    prod: 0,
    offices: 0,
  });
  const [virtualZabbixHostLists, setVirtualZabbixHostLists] = useState({
    total: [],
    management: [],
    dev: [],
    "dev-test": [],
    prod: [],
    offices: [],
  });
  const [physicalError, setPhysicalError] = useState("");
  const [virtualError, setVirtualError] = useState("");

  const physicalSections = useMemo(() => {
    const baseSections = buildPhysicalSections(physicalHosts);

    return [
      baseSections[0],
      baseSections[1],
      baseSections[2],
      baseSections[3],
      { key: "offices", title: "Офисы + склады", hosts: officeHosts },
      baseSections[4],
    ];
  }, [officeHosts, physicalHosts]);

  const physicalSummary = useMemo(
    () => buildCoverageSummary(physicalHosts, physicalSections),
    [physicalHosts, physicalSections],
  );

  const virtualSections = useMemo(() => buildVirtualSections(virtualHosts), [virtualHosts]);
  const virtualSummary = useMemo(
    () => buildCoverageSummary(virtualHosts, virtualSections),
    [virtualHosts, virtualSections],
  );
  const virtualMetricRows = useMemo(
    () =>
      buildVirtualMetricRows(
        virtualZabbixCounts,
        virtualVropsItems,
        virtualDevTestQueryCount,
        virtualManagementBackupQueryCount,
      ),
    [
      virtualZabbixCounts,
      virtualVropsItems,
      virtualDevTestQueryCount,
      virtualManagementBackupQueryCount,
    ],
  );
  const virtualCountSections = useMemo(
    () => buildCountSections(virtualZabbixCounts, virtualZabbixHostLists),
    [virtualZabbixCounts, virtualZabbixHostLists],
  );
  const virtualMmAgentProblemHosts = useMemo(
    () =>
      virtualHosts
        .filter((host) => isInMaintenance(host) && !hasAgentInterface(host))
        .map((host) => ({
          key: host.hostid,
          hostid: host.hostid,
          host: host.host,
          name: host.name,
          enabled: isHostEnabled(host),
          hasAgent: hasAgentInterface(host),
          inMaintenance: isInMaintenance(host),
          tagsText: formatTags(host),
        })),
    [virtualHosts],
  );
  const virtualGroupedByHvName = useMemo(
    () => buildGroupedTagRows(virtualHosts, "HVNAME"),
    [virtualHosts],
  );
  const virtualGroupedByHvCluster = useMemo(
    () => buildGroupedTagRows(virtualHosts, "HVCLUSTER"),
    [virtualHosts],
  );

  const handleCheckPhysical = async () => {
    setPhysicalError("");
    setLoading(true);

    try {
      const hosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          filter: { status: 0 },
          tags: [{ tag: "type", value: "physical", operator: 1 }],
          selectTags: ["tag", "value"],
        },
        timeoutMs: 20000,
      });

      const officeHostsRaw = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          filter: { status: 0 },
          evaltype: 0,
          tags: [
            { tag: "type", value: "physical", operator: 1 },
            { tag: "Organization_Service", value: "infra-bckp", operator: 2 },
          ],
          selectTags: ["tag", "value"],
        },
        timeoutMs: 20000,
      });

      const officeHostsFiltered = (Array.isArray(officeHostsRaw) ? officeHostsRaw : []).filter(
        (host) => OFFICES_HOST_RE.test(host.host || ""),
      );

      setPhysicalHosts(Array.isArray(hosts) ? hosts : []);
      setOfficePreRegexCount(Array.isArray(officeHostsRaw) ? officeHostsRaw.length : 0);
      setOfficeHosts(officeHostsFiltered);
      message.success(`Загружено физических серверов: ${Array.isArray(hosts) ? hosts.length : 0}`);
    } catch (e) {
      console.error(e);
      setPhysicalError(e?.message || "Не удалось получить данные по физическим серверам");
      setPhysicalHosts([]);
      setOfficeHosts([]);
      setOfficePreRegexCount(0);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVirtual = async () => {
    setVirtualError("");
    setLoading(true);

    try {
      const hosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          tags: [{ tag: "type", value: "virtual", operator: 1 }],
          selectTags: ["tag", "value"],
        },
        timeoutMs: 25000,
      });

      const metricsHosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          filter: {
            host: [VROPS_METRICS_HOST],
          },
        },
        timeoutMs: 15000,
      });

      const metricsHostId = metricsHosts?.[0]?.hostid;
      if (!metricsHostId) {
        throw new Error(`Не найден host с Vrops-метриками: ${VROPS_METRICS_HOST}`);
      }

      const items = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "item.get",
        params: {
          output: ["itemid", "name", "key_", "lastvalue", "status", "state"],
          hostids: [metricsHostId],
          sortfield: "name",
        },
        timeoutMs: 20000,
      });

      const managementClusterHosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          selectTags: ["tag", "value"],
          evaltype: 2,
          tags: clusterTags(MGMT_CLUSTERS),
        },
        timeoutMs: 20000,
      });

      const devHosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          selectTags: ["tag", "value"],
          evaltype: 2,
          tags: clusterTags(DEV_VM_CLUSTERS),
        },
        timeoutMs: 20000,
      });

      const devTestHosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          selectTags: ["tag", "value"],
          evaltype: 0,
          tags: [
            ...DEV_TEST_HV_NAMES.map((hvName) => ({
              tag: "HVNAME",
              value: hvName,
              operator: 1,
            })),
            {
              tag: "type",
              value: "physical",
              operator: 2,
            },
          ],
        },
        timeoutMs: 20000,
      });

      const managementBackupHosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          selectTags: ["tag", "value"],
          evaltype: 0,
          tags: [
            { tag: "Organization_Service", value: "infra-bckp", operator: 1 },
            { tag: "VMNAME", operator: 4 },
          ],
        },
        timeoutMs: 20000,
      });

      const prodHosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          selectTags: ["tag", "value"],
          evaltype: 2,
          tags: clusterTags(PROD_VM_CLUSTERS),
        },
        timeoutMs: 20000,
      });

      const officeHosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          selectTags: ["tag", "value"],
          evaltype: 2,
          tags: clusterTags(OFFICE_VM_CLUSTERS),
        },
        timeoutMs: 20000,
      });

      const managementHostsCombined = uniqHostsById([
        ...(Array.isArray(managementClusterHosts) ? managementClusterHosts : []),
        ...(Array.isArray(managementBackupHosts) ? managementBackupHosts : []),
      ]);

      setVirtualHosts(Array.isArray(hosts) ? hosts : []);
      setVirtualVropsItems(
        Array.isArray(items) ? items : [],
      );
      setVirtualDevTestQueryCount(Array.isArray(devTestHosts) ? devTestHosts.length : 0);
      setVirtualManagementBackupQueryCount(
        Array.isArray(managementBackupHosts) ? managementBackupHosts.length : 0,
      );
      setVirtualZabbixCounts({
        total: Array.isArray(hosts) ? hosts.length : 0,
        management: managementHostsCombined.length,
        dev: Array.isArray(devHosts) ? devHosts.length : 0,
        "dev-test": Array.isArray(devTestHosts) ? devTestHosts.length : 0,
        prod: Array.isArray(prodHosts) ? prodHosts.length : 0,
        offices: Array.isArray(officeHosts) ? officeHosts.length : 0,
      });
      setVirtualZabbixHostLists({
        total: Array.isArray(hosts) ? hosts : [],
        management: managementHostsCombined,
        dev: Array.isArray(devHosts) ? devHosts : [],
        "dev-test": Array.isArray(devTestHosts) ? devTestHosts : [],
        prod: Array.isArray(prodHosts) ? prodHosts : [],
        offices: Array.isArray(officeHosts) ? officeHosts : [],
      });

      message.success(
        `Загружено ВМ: ${Array.isArray(hosts) ? hosts.length : 0}, Vrops item: ${Array.isArray(items) ? items.length : 0}, DEV-test query: ${Array.isArray(devTestHosts) ? devTestHosts.length : 0}, backup query: ${Array.isArray(managementBackupHosts) ? managementBackupHosts.length : 0}`,
      );
    } catch (e) {
      console.error(e);
      setVirtualError(e?.message || "Не удалось получить данные по виртуальным машинам");
      setVirtualHosts([]);
      setVirtualVropsItems([]);
      setVirtualDevTestQueryCount(0);
      setVirtualManagementBackupQueryCount(0);
      setVirtualZabbixCounts({
        total: 0,
        management: 0,
        dev: 0,
        "dev-test": 0,
        prod: 0,
        offices: 0,
      });
      setVirtualZabbixHostLists({
        total: [],
        management: [],
        dev: [],
        "dev-test": [],
        prod: [],
        offices: [],
      });
    } finally {
      setLoading(false);
    }
  };

  const physicalCoveragePercent =
    physicalSummary.total > 0
      ? Math.round((physicalSummary.uniqueCategorized / physicalSummary.total) * 100)
      : 0;

  const virtualCoveragePercent =
    virtualSummary.total > 0
      ? Math.round((virtualSummary.uniqueCategorized / virtualSummary.total) * 100)
      : 0;

  const virtualMetricColumns = [
    { title: "Категория", dataIndex: "category", key: "category", width: 180 },
    {
      title: "Vrops",
      dataIndex: "expected",
      key: "expected",
      width: 110,
      render: (value) => (value === null ? "—" : value),
    },
    {
      title: "Zabbix host.get",
      dataIndex: "actual",
      key: "actual",
      width: 130,
    },
    {
      title: "Разница",
      dataIndex: "diff",
      key: "diff",
      width: 110,
      render: (value) => {
        if (value === null) return "—";
        const color = value === 0 ? "green" : value > 0 ? "orange" : "red";
        const sign = value > 0 ? "+" : "";
        return <Tag color={color}>{`${sign}${value}`}</Tag>;
      },
    },
    {
      title: "Источник",
      dataIndex: "source",
      key: "source",
      render: (_, record) => (
        <Space direction="vertical" size={0}>
          <Text>{record.source}</Text>
          <Text type="secondary">{record.note}</Text>
          {record.missingClusters?.length ? (
            <Text type="warning">Не найдены item: {record.missingClusters.join(", ")}</Text>
          ) : null}
        </Space>
      ),
    },
  ];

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
          Table: { headerBg: "#0f172a", headerSplitColor: "#1e293b", borderColor: "#1e293b" },
          Tag: { defaultColor: "#1f2937" },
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
          title={<Text strong style={{ fontSize: 16 }}>Проверка инфраструктуры: физические серверы</Text>}
          size="small"
        >
          <Space direction="vertical" size="middle" style={{ display: "flex" }}>
            <Text style={{ color: "#cbd5e1" }}>
              Страница сверяет физические серверы по вашим правилам категорий и показывает,
              какие хосты не попали ни в один блок.
            </Text>
            <Text type="secondary">
              Источник данных: <Text code>{ZABBIX_SERVER}</Text>
            </Text>
            <Space>
              <Button type="primary" onClick={handleCheckPhysical}>
                Проверить физические серверы
              </Button>
              <Button
                onClick={() => {
                  setPhysicalHosts([]);
                  setOfficeHosts([]);
                  setOfficePreRegexCount(0);
                  setPhysicalError("");
                }}
              >
                Сбросить
              </Button>
            </Space>
          </Space>
        </Card>

        {physicalError ? <Alert type="error" showIcon message={physicalError} /> : null}

        {physicalSummary.total > 0 ? (
          <>
            <Card size="small">
              <Space direction="vertical" size="middle" style={{ display: "flex" }}>
                <Title level={5} style={{ margin: 0, color: "#f8fafc" }}>
                  Физические серверы
                </Title>
                <SummaryCards sections={physicalSections} />
              </Space>
            </Card>

            <CoverageSummaryCard
              title="Физические серверы"
              summary={physicalSummary}
              coveragePercent={physicalCoveragePercent}
              diagnosticText={
                <>
                  Диагностика `Офисы + склады`: после `host.get` с `Organization_Service not contains infra-bckp`
                  получено <Text strong>{officePreRegexCount}</Text>, после regex по `host` осталось{" "}
                  <Text strong>{officeHosts.length}</Text>.
                </>
              }
            />

            <Card
              size="small"
              title={<Text strong>Серверы, которые не попали ни в одну категорию</Text>}
              extra={<Tag color="orange">{physicalSummary.unmatched.length}</Tag>}
            >
              <Table
                size="small"
                rowKey="key"
                dataSource={physicalSummary.unmatched}
                columns={unmatchedColumns}
                pagination={{ pageSize: 20, hideOnSinglePage: true }}
                locale={{ emptyText: "Все физические серверы распределены." }}
              />
            </Card>

            {physicalSummary.overlaps.length > 0 ? (
              <Card
                size="small"
                title={<Text strong>Серверы, попавшие сразу в несколько категорий</Text>}
                extra={<Tag color="blue">{physicalSummary.overlaps.length}</Tag>}
              >
                <Table
                  size="small"
                  rowKey="key"
                  dataSource={physicalSummary.overlaps}
                  columns={overlapColumns}
                  pagination={{ pageSize: 20, hideOnSinglePage: true }}
                />
              </Card>
            ) : null}
          </>
        ) : null}

        <Card
          title={<Text strong style={{ fontSize: 16 }}>Проверка инфраструктуры: виртуальные машины</Text>}
          size="small"
        >
          <Space direction="vertical" size="middle" style={{ display: "flex" }}>
            <Text style={{ color: "#cbd5e1" }}>
              Для ВМ страница считает все `type=virtual`, раскладывает их по вашим категориям и
              показывает сверку между `host.get` в Zabbix и агрегатами Vrops.
            </Text>
            <Text type="secondary">
              Vrops host: <Text code>{VROPS_METRICS_HOST}</Text>
            </Text>
            <Space>
              <Button type="primary" onClick={handleCheckVirtual}>
                Проверить виртуальные машины
              </Button>
              <Button
                onClick={() => {
                  setVirtualHosts([]);
                  setVirtualVropsItems([]);
                  setVirtualDevTestQueryCount(0);
                  setVirtualManagementBackupQueryCount(0);
                  setVirtualZabbixCounts({
                    total: 0,
                    management: 0,
                    dev: 0,
                    "dev-test": 0,
                    prod: 0,
                    offices: 0,
                  });
                  setVirtualZabbixHostLists({
                    total: [],
                    management: [],
                    dev: [],
                    "dev-test": [],
                    prod: [],
                    offices: [],
                  });
                  setVirtualError("");
                }}
              >
                Сбросить
              </Button>
            </Space>
          </Space>
        </Card>

        {virtualError ? <Alert type="error" showIcon message={virtualError} /> : null}

        {virtualSummary.total > 0 ? (
          <>
            <Card size="small">
              <Space direction="vertical" size="middle" style={{ display: "flex" }}>
                <Title level={5} style={{ margin: 0, color: "#f8fafc" }}>
                  Виртуальные машины
                </Title>
                <SummaryCards
                  sections={virtualCountSections}
                  onExportSection={(section) => {
                    try {
                      downloadCsv(
                        buildHostExportRows(section.exportHosts || []),
                        `virtual_machines_${section.key}.csv`,
                      );
                    } catch (error) {
                      message.error(error?.message || "Не удалось выгрузить CSV");
                    }
                  }}
                />
              </Space>
            </Card>

            <CoverageSummaryCard
              title="Категоризация виртуальных машин"
              summary={virtualSummary}
              coveragePercent={virtualCoveragePercent}
              diagnosticText={`Верхние карточки и таблица Vrops ↔ Zabbix считаются по отдельным host.get запросам. Этот блок ниже показывает именно диагностику локальной категоризации страницы: найдено Vrops item с \`total_*\`: ${virtualVropsItems.length}. DEV-test отдельным запросом host.get: ${virtualDevTestQueryCount}. Management backup query: ${virtualManagementBackupQueryCount}.`}
            />

            <Card
              size="small"
              title={<Text strong>Сверка Vrops ↔ Zabbix по виртуальным машинам</Text>}
              extra={<Tag color="purple">{virtualMetricRows.length}</Tag>}
            >
              <Table
                size="small"
                rowKey="key"
                dataSource={virtualMetricRows}
                columns={virtualMetricColumns}
                pagination={false}
              />
            </Card>

            <GroupedTagTable
              title={<Text strong>Группировка ВМ по HVNAME</Text>}
              rows={virtualGroupedByHvName}
              tagLabel="HVNAME"
              exportFileName="virtual_grouped_by_hvname.csv"
            />

            <GroupedTagTable
              title={<Text strong>Группировка ВМ по HVCLUSTER</Text>}
              rows={virtualGroupedByHvCluster}
              tagLabel="HVCLUSTER"
              exportFileName="virtual_grouped_by_hvcluster.csv"
            />

            <FilterableHostsTable
              title={<Text strong>ВМ, которые не попали ни в одну категорию</Text>}
              extra={<Tag color="orange">{virtualSummary.unmatched.length}</Tag>}
              rows={virtualSummary.unmatched}
              columns={unmatchedColumns}
              emptyText="Все виртуальные машины распределены."
              exportFileName="virtual_unmatched.csv"
            />

            {virtualSummary.overlaps.length > 0 ? (
              <FilterableHostsTable
                title={<Text strong>ВМ, попавшие сразу в несколько категорий</Text>}
                extra={<Tag color="blue">{virtualSummary.overlaps.length}</Tag>}
                rows={virtualSummary.overlaps}
                columns={overlapColumns}
                emptyText="Пересечений не найдено."
                exportFileName="virtual_overlaps.csv"
              />
            ) : null}

            <FilterableHostsTable
              title={<Text strong>ВМ в ММ и без Zabbix agent</Text>}
              extra={<Tag color="magenta">{virtualMmAgentProblemHosts.length}</Tag>}
              rows={virtualMmAgentProblemHosts}
              columns={unmatchedColumns}
              emptyText="Таких виртуальных машин не найдено."
              exportFileName="virtual_mm_without_agent.csv"
            />
          </>
        ) : null}
      </Space>
    </ConfigProvider>
  );
};

export default MacrosInfraCheck;
