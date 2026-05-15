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
const EXCLUDED_VM_LOCATIONS = ["ngcloud", "itglobal", "o2-cloud"];
const PROD_VM_CLUSTERS = [
  "DC1-Cluster01",
  "DC2-Cluster01",
  "DC3-Cluster01",
];
const PROD_PHYSICAL_CLUSTERS = [
  "DC1-Cluster01",
  "DC2-Cluster01",
  "DC2-Cluster02",
  "DC3-Cluster01",
  "DC3-Cluster02",
  "dc1-esxi212.vseinstrumenti.ru",
  "dc3-esxi125.vseinstrumenti.ru",
];
const PROD_PHYSICAL_WITHOUT_VIRTUALIZATION_CLUSTERS = [
  "DC1-Cluster01",
  "DC2-Cluster01",
  "DC3-Cluster01",
  "DC3-Cluster02",
  "DC2-Cluster02",
  "DC1-Cluster02-vcenter03",
  "DC2-Cluster02-vcenter03",
  "DC3-Cluster02-vcenter03",
  "dc1-esxi212.vseinstrumenti.ru",
  "dc3-esxi125.vseinstrumenti.ru",
];
const PROD_HVHOST_CLUSTERS = [
  "DC2-Cluster01",
  "DC1-Cluster01",
  "DC3-Cluster01",
  "DC3-Cluster02",
  "DC2-Cluster02",
  "dc1-esxi212.vseinstrumenti.ru",
  "dc3-esxi125.vseinstrumenti.ru",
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
const OFFICE_PHYSICAL_HOSTS = ["dmd-zabbix-host01"];
const DEV_TEST_HV_NAMES = [
  "dc1-esxi003",
  "dc2-esxi003",
  "dc3-esxi003",
  "dc1-esxi004",
  "dc2-esxi004",
  "dc3-esxi004",
];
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
  {
    const normalizedTagName = String(tagName ?? "").toLowerCase();
    return (host?.tags || [])
      .filter((tag) => String(tag.tag ?? "").toLowerCase() === normalizedTagName)
      .map((tag) => String(tag.value ?? ""));
  };

const hasTagValue = (host, tagName, value) =>
  getTagValues(host, tagName).some((tagValue) => tagValue === value);

const hasTagValueCi = (host, tagName, value) => {
  const expected = String(value ?? "").toLowerCase();
  return getTagValues(host, tagName).some(
    (tagValue) => String(tagValue ?? "").toLowerCase() === expected,
  );
};

const hasAnyTagValue = (host, tagName, values) =>
  getTagValues(host, tagName).some((tagValue) => values.includes(tagValue));

const hasTag = (host, tagName) =>
  (host?.tags || []).some(
    (tag) => String(tag.tag ?? "").toLowerCase() === String(tagName ?? "").toLowerCase(),
  );

const hasInfraName = (host, names) => {
  const aliases = new Set(
    [...buildInfraNameAliases(host?.host), ...buildInfraNameAliases(host?.name)],
  );

  return names.some((name) => aliases.has(normalizeInfraName(name)));
};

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

const buildOfficeVmQueryTags = () => [
  ...clusterTags(OFFICE_VM_CLUSTERS),
  {
    tag: "type",
    value: "virtual",
    operator: 1,
  },
  {
    tag: "Organization_Service",
    value: "infra-bckp",
    operator: 3,
  },
  {
    tag: "Organization_Service",
    operator: 5,
  },
];

const buildDevVmQueryTags = () => [
  ...clusterTags(["ClusterOX1-02", "ClusterOX1-03", "DC4-Cluster01"]),
  {
    tag: "type",
    value: "virtual",
    operator: 1,
  },
  {
    tag: "Organization_Service",
    value: "infra-bckp",
    operator: 3,
  },
  {
    tag: "Organization_Service",
    operator: 5,
  },
];

const buildManagementVmClusterQueryTags = () => [
  ...clusterTags(MGMT_CLUSTERS),
  {
    tag: "type",
    value: "virtual",
    operator: 1,
  },
];

const buildManagementVmBackupQueryTags = () => [
  { tag: "Organization_Service", value: "infra-bckp", operator: 1 },
  { tag: "VMNAME", operator: 4 },
];

const buildProdVmClusterQueryTags = () => [
  ...clusterTags(PROD_VM_CLUSTERS),
  {
    tag: "type",
    value: "virtual",
    operator: 1,
  },
  {
    tag: "service",
    value: "infra-bckp",
    operator: 3,
  },
  {
    tag: "service",
    operator: 5,
  },
  {
    tag: "location",
    value: "o2-cloud",
    operator: 3,
  },
  {
    tag: "location",
    operator: 5,
  },
];

const buildProdVmZoneQueryTags = () => [
  {
    tag: "zone",
    value: "3dc",
    operator: 1,
  },
  {
    tag: "type",
    value: "virtual",
    operator: 1,
  },
  {
    tag: "service",
    value: "infra-bckp",
    operator: 3,
  },
  {
    tag: "service",
    operator: 5,
  },
  {
    tag: "location",
    value: "o2-cloud",
    operator: 3,
  },
  {
    tag: "location",
    operator: 5,
  },
];

const buildPhysicalSections = (hosts, officeHosts) => {
  const officeIds = new Set((officeHosts || []).map((host) => String(host.hostid)));
  const assignedIds = new Set();

  const takeHosts = (predicate) => {
    const selected = (hosts || []).filter((host) => {
      const hostId = String(host?.hostid || "");
      return hostId && !assignedIds.has(hostId) && predicate(host);
    });

    selected.forEach((host) => assignedIds.add(String(host.hostid)));
    return selected;
  };

  const management = takeHosts(
    (host) =>
      hasTagValue(host, "Organization_Service", "infra-bckp") ||
      hasAnyTagValue(host, "HVCLUSTER", MGMT_CLUSTERS),
  );

  const devTest = takeHosts((host) => hasTagValue(host, "dctest", "DEV-test"));

  const dev = takeHosts(
    (host) =>
      (
        hasAnyTagValue(host, "HVCLUSTER", DEV_CLUSTERS) ||
        hasTagValueCi(host, "zone", "dev")
      ) &&
      !hasTag(host, "VMNAME"),
  );

  const offices = takeHosts(
    (host) => officeIds.has(String(host.hostid)) || hasInfraName(host, OFFICE_PHYSICAL_HOSTS),
  );

  const prod = takeHosts(
    (host) =>
      hasTagValue(host, "service", "active-mon") ||
      hasTagValue(host, "service", "passive-mon") ||
      hasTagValueCi(host, "ZONE", "3DC") ||
      (hasAnyTagValue(host, "HVCLUSTER", PROD_PHYSICAL_CLUSTERS) && !hasTag(host, "VMNAME")),
  );

  return [
    { key: "total", title: "Всего", hosts },
    { key: "prod", title: "3DC-Prod", hosts: prod },
    { key: "dev", title: "DEV", hosts: dev },
    { key: "dev-test", title: "DEV-test", hosts: devTest },
    { key: "offices", title: "Офисы + склады", hosts: offices },
    { key: "management", title: "Management + РК", hosts: management },
  ];
};

const buildVirtualSections = (hosts, officeHosts, devHosts, managementHosts, prodHosts) => {
  const officeIds = new Set((officeHosts || []).map((host) => String(host.hostid)));
  const devIds = new Set((devHosts || []).map((host) => String(host.hostid)));
  const managementIds = new Set((managementHosts || []).map((host) => String(host.hostid)));
  const prodIds = new Set((prodHosts || []).map((host) => String(host.hostid)));

  return [
    { key: "total", title: "Всего", hosts },
    {
      key: "prod",
      title: "3DC-Prod",
      hosts: hosts.filter((host) => prodIds.has(String(host.hostid))),
    },
    {
      key: "dev",
      title: "DEV",
      hosts: hosts.filter((host) => devIds.has(String(host.hostid))),
    },
    {
      key: "dev-test",
      title: "DEV-test",
      hosts: hosts.filter((host) => hasAnyTagValue(host, "HVNAME", DEV_TEST_HV_NAMES)),
    },
    {
      key: "offices",
      title: "Офисы + склады",
      hosts: hosts.filter((host) => officeIds.has(String(host.hostid))),
    },
    {
      key: "management",
      title: "Management + РК",
      hosts: hosts.filter((host) => managementIds.has(String(host.hostid))),
    },
  ];
};

const DEV_HVHOST_CLUSTERS = ["ClusterOX1-02", "ClusterOX1-03", "DC4-Cluster01", "DC4-Cluster02"];
const HYPERVISOR_TEMPLATE_ID = "25527";

const buildPhysicalWithoutVirtualizationSections = (hosts) => {
  const management = (hosts || []).filter(
    (host) =>
      hasTagValue(host, "type", "physical") &&
      !hasTag(host, "VMNAME") &&
      !hasTag(host, "HVNAME") &&
      (
        hasTagValue(host, "Organization_Service", "infra-bckp") ||
        hasAnyTagValue(host, "HVCLUSTER", MGMT_CLUSTERS)
      ),
  );

  const devTest = (hosts || []).filter(
    (host) =>
      hasTagValue(host, "dctest", "DEV-test") &&
      !hasTag(host, "HVNAME"),
  );

  const dev = (hosts || []).filter(
    (host) =>
      hasTagValue(host, "type", "physical") &&
      (
        (
          hasAnyTagValue(host, "HVCLUSTER", DEV_CLUSTERS) &&
          !hasTag(host, "VMNAME") &&
          !hasTag(host, "HVNAME")
        ) ||
        hasTagValueCi(host, "zone", "dev")
      ),
  );

  const offices = (hosts || []).filter(
    (host) =>
      (
        hasAnyTagValue(host, "HVCLUSTER", OFFICE_VM_CLUSTERS) &&
        !hasTag(host, "VMNAME") &&
        !hasTag(host, "HVNAME")
      ) ||
      (
        hasTagValue(host, "type", "physical") &&
        hasTagValue(host, "service", "active-mon") &&
        hasInfraName(host, OFFICE_PHYSICAL_HOSTS)
      ),
  );

  const prod = (hosts || []).filter(
    (host) =>
      (
        hasTagValue(host, "type", "physical") &&
        hasTagValue(host, "service", "active-mon") &&
        !hasInfraName(host, OFFICE_PHYSICAL_HOSTS)
      ) ||
      (
        hasTagValue(host, "type", "physical") &&
        hasTagValue(host, "service", "passive-mon")
      ) ||
      (
        hasAnyTagValue(host, "HVCLUSTER", PROD_PHYSICAL_WITHOUT_VIRTUALIZATION_CLUSTERS) &&
        !hasTag(host, "VMNAME") &&
        !hasTag(host, "dctest") &&
        !hasTag(host, "HVNAME")
      ) ||
      (
        hasTagValue(host, "type", "physical") &&
        hasTagValueCi(host, "zone", "3dc") &&
        !hasInfraName(host, ["dc2-tape-loader"])
      ),
  );

  const totalHosts = [
    ...prod,
    ...dev,
    ...devTest,
    ...offices,
    ...management,
  ];

  return [
    { key: "total", title: "Всего", hosts: totalHosts },
    { key: "prod", title: "3DC-Prod", hosts: prod },
    { key: "dev", title: "DEV", hosts: dev },
    { key: "dev-test", title: "DEV-test", hosts: devTest },
    { key: "offices", title: "Офисы + склады", hosts: offices },
    { key: "management", title: "Management + РК", hosts: management },
  ];
};

const buildVirtualizationSections = (hosts) => {
  const assignedIds = new Set();

  const takeHosts = (predicate) => {
    const selected = (hosts || []).filter((host) => {
      const hostId = String(host?.hostid || "");
      return hostId && !assignedIds.has(hostId) && predicate(host);
    });

    selected.forEach((host) => assignedIds.add(String(host.hostid)));
    return selected;
  };

  const management = takeHosts(
    (host) =>
      hasTagValue(host, "Organization_Service", "infra-bckp") ||
      hasAnyTagValue(host, "HVCLUSTER", MGMT_CLUSTERS),
  );

  const devTest = takeHosts((host) => hasTagValue(host, "dctest", "DEV-test"));

  const dev = takeHosts((host) => hasAnyTagValue(host, "HVCLUSTER", DEV_HVHOST_CLUSTERS));

  const offices = takeHosts((host) => hasAnyTagValue(host, "HVCLUSTER", OFFICE_VM_CLUSTERS));

  const prod = takeHosts((host) => hasAnyTagValue(host, "HVCLUSTER", PROD_HVHOST_CLUSTERS));

  return [
    { key: "total", title: "Всего", hosts },
    { key: "prod", title: "3DC-Prod", hosts: prod },
    { key: "dev", title: "DEV", hosts: dev },
    { key: "dev-test", title: "DEV-test", hosts: devTest },
    { key: "offices", title: "Офисы + склады", hosts: offices },
    { key: "management", title: "Management + РК", hosts: management },
  ];
};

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
    hvname: host.hvname || "",
    virtualizationGroup: host.virtualizationGroup || "",
    virtualizationHosts: host.virtualizationHosts || "",
    virtualizationHostNames: host.virtualizationHostNames || "",
    virtualizationHvClusters: host.virtualizationHvClusters || host.hvcluster || "",
    redirectedTo: host.redirectedTo || "",
    categories: host.categories || "",
    status: (typeof host.enabled === "boolean" ? host.enabled : isHostEnabled(host)) ? "Включен" : "Выключен",
    hasAgent: (typeof host.hasAgent === "boolean" ? host.hasAgent : hasAgentInterface(host)) ? "Да" : "Нет",
    inMaintenance:
      (typeof host.inMaintenance === "boolean" ? host.inMaintenance : isInMaintenance(host)) ? "Да" : "Нет",
    tags: host.tagsText || formatTags(host),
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
  { key: "cloud", title: "Хосты в облаке", hosts: Array(counts.cloud || 0), exportHosts: hostLists.cloud || [] },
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

const filterEnabledHosts = (hosts) => (hosts || []).filter((host) => isHostEnabled(host));
const filterCloudVmHosts = (hosts) =>
  (hosts || []).filter(
    (host) =>
      hasTagValue(host, "type", "virtual") &&
      hasAnyTagValue(host, "location", EXCLUDED_VM_LOCATIONS),
  );
const filterExcludedVmLocations = (hosts) =>
  (hosts || []).filter((host) => !hasAnyTagValue(host, "location", EXCLUDED_VM_LOCATIONS));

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

const buildHvClusterCategoryRows = (sections) => {
  const groups = new Map();

  (sections || [])
    .filter((section) => section.key !== "total")
    .forEach((section) => {
      (section.hosts || []).forEach((host) => {
        const clusterValues = getTagValues(host, "HVCLUSTER");
        if (!clusterValues.length) return;

        clusterValues.forEach((clusterValue) => {
          const key = String(clusterValue || "—");
          if (!groups.has(key)) {
            groups.set(key, {
              key,
              hvcluster: key,
              categories: new Set(),
              hostIds: new Set(),
              hostNames: [],
              technicalHosts: [],
            });
          }

          const current = groups.get(key);
          current.categories.add(section.title);

          const hostId = String(host.hostid || "");
          if (!current.hostIds.has(hostId)) {
            current.hostIds.add(hostId);
            current.hostNames.push(host.name || host.host || "");
            current.technicalHosts.push(host.host || host.name || "");
          }
        });
      });
    });

  return [...groups.values()]
    .map((group) => ({
      key: group.key,
      hvcluster: group.hvcluster,
      categoryCount: group.categories.size,
      categories: [...group.categories].sort().join(", "),
      hostCount: group.hostIds.size,
      hostNames: group.hostNames.join(", "),
      technicalHosts: group.technicalHosts.join(", "),
      isIntersecting: group.categories.size > 1,
    }))
    .sort((a, b) => Number(b.isIntersecting) - Number(a.isIntersecting) || b.hostCount - a.hostCount || a.hvcluster.localeCompare(b.hvcluster));
};

const buildPhysicalRuleRows = (hosts, officeHosts, sections) => {
  const officeIds = new Set((officeHosts || []).map((host) => String(host.hostid)));
  const sectionMap = new Map(
    (sections || [])
      .filter((section) => section.key !== "total")
      .map((section) => [section.key, section]),
  );

  const buildRow = (key, group, rule, predicate, sectionKey) => {
    const matchedHosts = (hosts || []).filter(predicate);
    const finalHosts = matchedHosts.filter((host) =>
      (sectionMap.get(sectionKey)?.hosts || []).some((sectionHost) => String(sectionHost.hostid) === String(host.hostid)),
    );

    return {
      key,
      group,
      rule,
      matchedCount: matchedHosts.length,
      finalCount: finalHosts.length,
      excludedByPriorityCount: matchedHosts.length - finalHosts.length,
    };
  };

  const rows = [
    buildRow(
      "management-backup",
      "Management + РК",
      "Organization_Service = infra-bckp",
      (host) => hasTagValue(host, "Organization_Service", "infra-bckp"),
      "management",
    ),
    buildRow(
      "management-cluster",
      "Management + РК",
      "HVCLUSTER in DC1/2/3-mgmt-Cluster01",
      (host) => hasAnyTagValue(host, "HVCLUSTER", MGMT_CLUSTERS),
      "management",
    ),
    buildRow(
      "dev-test-dctest",
      "DEV-test",
      "dctest = DEV-test",
      (host) => hasTagValue(host, "dctest", "DEV-test"),
      "dev-test",
    ),
    buildRow(
      "dev-cluster",
      "DEV",
      "HVCLUSTER in ClusterOX1-02 / ClusterOX1-03 / DC4-Cluster01 / DC4-Cluster02 and no VMNAME",
      (host) => hasAnyTagValue(host, "HVCLUSTER", DEV_CLUSTERS) && !hasTag(host, "VMNAME"),
      "dev",
    ),
    buildRow(
      "dev-zone",
      "DEV",
      "zone = dev and no VMNAME",
      (host) => hasTagValueCi(host, "zone", "dev") && !hasTag(host, "VMNAME"),
      "dev",
    ),
    buildRow(
      "offices-cluster",
      "Офисы + склады",
      "HVCLUSTER in office clusters and no VMNAME, or host in explicit office host list",
      (host) => officeIds.has(String(host.hostid)) || hasInfraName(host, OFFICE_PHYSICAL_HOSTS),
      "offices",
    ),
    buildRow(
      "prod-active-mon",
      "3DC-Prod",
      "service = active-mon",
      (host) => hasTagValue(host, "service", "active-mon"),
      "prod",
    ),
    buildRow(
      "prod-passive-mon",
      "3DC-Prod",
      "service = passive-mon",
      (host) => hasTagValue(host, "service", "passive-mon"),
      "prod",
    ),
    buildRow(
      "prod-zone-3dc",
      "3DC-Prod",
      "ZONE = 3DC",
      (host) => hasTagValueCi(host, "zone", "3dc"),
      "prod",
    ),
    buildRow(
      "prod-cluster",
      "3DC-Prod",
      "HVCLUSTER in DC1/2/3-Cluster01, DC2/3-Cluster02, dc1-esxi212.vseinstrumenti.ru, dc3-esxi125.vseinstrumenti.ru and no VMNAME",
      (host) =>
        hasAnyTagValue(host, "HVCLUSTER", PROD_PHYSICAL_CLUSTERS) && !hasTag(host, "VMNAME"),
      "prod",
    ),
  ];

  Object.entries({
    management: "Management + РК",
    "dev-test": "DEV-test",
    dev: "DEV",
    offices: "Офисы + склады",
    prod: "3DC-Prod",
  }).forEach(([sectionKey, group]) => {
    rows.push({
      key: `${sectionKey}-total`,
      group,
      rule: "Итог в группе после приоритета",
      matchedCount: null,
      finalCount: (sectionMap.get(sectionKey)?.hosts || []).length,
      excludedByPriorityCount: null,
    });
  });

  return rows;
};

const buildPhysicalProdExcludedRows = (hosts, sections) => {
  const sectionMap = new Map(
    (sections || [])
      .filter((section) => section.key !== "total")
      .map((section) => [section.key, section]),
  );
  const prodHostIds = new Set((sectionMap.get("prod")?.hosts || []).map((host) => String(host.hostid)));
  const higherPrioritySections = [
    sectionMap.get("management"),
    sectionMap.get("dev-test"),
    sectionMap.get("dev"),
    sectionMap.get("offices"),
  ].filter(Boolean);

  return (hosts || [])
    .filter(
      (host) =>
        hasAnyTagValue(host, "HVCLUSTER", PROD_PHYSICAL_CLUSTERS) &&
        !hasTag(host, "VMNAME") &&
        !prodHostIds.has(String(host.hostid)),
    )
    .map((host) => {
      const actualSection = higherPrioritySections.find((section) =>
        (section.hosts || []).some((sectionHost) => String(sectionHost.hostid) === String(host.hostid)),
      );

      return {
        key: host.hostid,
        hostid: host.hostid,
        host: host.host,
        name: host.name,
        hvcluster: getTagValues(host, "HVCLUSTER").join(", "),
        redirectedTo: actualSection?.title || "—",
        tagsText: formatTags(host),
      };
    })
    .sort((a, b) => a.redirectedTo.localeCompare(b.redirectedTo) || a.host.localeCompare(b.host));
};

const buildVirtualizationRuleRows = (hosts, sections) => {
  const sectionMap = new Map(
    (sections || [])
      .filter((section) => section.key !== "total")
      .map((section) => [section.key, section]),
  );

  const buildRow = (key, group, rule, predicate, sectionKey) => {
    const matchedHosts = (hosts || []).filter(predicate);
    const finalHosts = matchedHosts.filter((host) =>
      (sectionMap.get(sectionKey)?.hosts || []).some((sectionHost) => String(sectionHost.hostid) === String(host.hostid)),
    );

    return {
      key,
      group,
      rule,
      matchedCount: matchedHosts.length,
      finalCount: finalHosts.length,
      excludedByPriorityCount: matchedHosts.length - finalHosts.length,
    };
  };

  const rows = [
    buildRow(
      "virt-management-backup",
      "Management + РК",
      "Organization_Service = infra-bckp",
      (host) => hasTagValue(host, "Organization_Service", "infra-bckp"),
      "management",
    ),
    buildRow(
      "virt-management-cluster",
      "Management + РК",
      "HVCLUSTER in DC1/2/3-mgmt-Cluster01",
      (host) => hasAnyTagValue(host, "HVCLUSTER", MGMT_CLUSTERS),
      "management",
    ),
    buildRow(
      "virt-dev-test",
      "DEV-test",
      "dctest = DEV-test",
      (host) => hasTagValue(host, "dctest", "DEV-test"),
      "dev-test",
    ),
    buildRow(
      "virt-dev",
      "DEV",
      "HVCLUSTER in ClusterOX1-02 / ClusterOX1-03 / DC4-Cluster01 / DC4-Cluster02",
      (host) => hasAnyTagValue(host, "HVCLUSTER", DEV_HVHOST_CLUSTERS),
      "dev",
    ),
    buildRow(
      "virt-offices",
      "Офисы + склады",
      "HVCLUSTER in office clusters",
      (host) => hasAnyTagValue(host, "HVCLUSTER", OFFICE_VM_CLUSTERS),
      "offices",
    ),
    buildRow(
      "virt-prod",
      "3DC-Prod",
      "HVCLUSTER in explicit 3DC-Prod cluster list",
      (host) => hasAnyTagValue(host, "HVCLUSTER", PROD_HVHOST_CLUSTERS),
      "prod",
    ),
  ];

  Object.entries({
    management: "Management + РК",
    "dev-test": "DEV-test",
    dev: "DEV",
    offices: "Офисы + склады",
    prod: "3DC-Prod",
  }).forEach(([sectionKey, group]) => {
    rows.push({
      key: `virt-${sectionKey}-total`,
      group,
      rule: "Итог в группе после приоритета",
      matchedCount: null,
      finalCount: (sectionMap.get(sectionKey)?.hosts || []).length,
      excludedByPriorityCount: null,
    });
  });

  return rows;
};

const buildVirtualizationProdExcludedRows = (hosts, sections) => {
  const sectionMap = new Map(
    (sections || [])
      .filter((section) => section.key !== "total")
      .map((section) => [section.key, section]),
  );
  const prodHostIds = new Set((sectionMap.get("prod")?.hosts || []).map((host) => String(host.hostid)));
  const higherPrioritySections = [
    sectionMap.get("management"),
    sectionMap.get("dev-test"),
    sectionMap.get("dev"),
    sectionMap.get("offices"),
  ].filter(Boolean);

  return (hosts || [])
    .filter(
      (host) =>
        hasAnyTagValue(host, "HVCLUSTER", PROD_HVHOST_CLUSTERS) &&
        !prodHostIds.has(String(host.hostid)),
    )
    .map((host) => {
      const actualSection = higherPrioritySections.find((section) =>
        (section.hosts || []).some((sectionHost) => String(sectionHost.hostid) === String(host.hostid)),
      );

      return {
        key: host.hostid,
        hostid: host.hostid,
        host: host.host,
        name: host.name,
        hvcluster: getTagValues(host, "HVCLUSTER").join(", "),
        redirectedTo: actualSection?.title || "—",
        tagsText: formatTags(host),
      };
    })
    .sort((a, b) => a.redirectedTo.localeCompare(b.redirectedTo) || a.host.localeCompare(b.host));
};

const normalizeInfraName = (value) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

const buildInfraNameAliases = (value) => {
  const normalized = normalizeInfraName(value);
  if (!normalized) return [];

  const aliases = new Set([normalized]);
  const shortName = normalized.split(".")[0];
  if (shortName) aliases.add(shortName);

  return [...aliases];
};

const buildVirtualVmByVirtualizationAnalysis = (virtualHosts, virtualizationSections) => {
  const categorySections = (virtualizationSections || []).filter((section) => section.key !== "total");
  const lookup = new Map();

  categorySections.forEach((section) => {
    (section.hosts || []).forEach((host) => {
      [...buildInfraNameAliases(host.host), ...buildInfraNameAliases(host.name)].forEach((alias) => {
        if (!lookup.has(alias)) lookup.set(alias, []);
        lookup.get(alias).push({
          sectionKey: section.key,
          sectionTitle: section.title,
          hostid: String(host.hostid || ""),
          host: host.host || "",
          name: host.name || "",
          hvcluster: getTagValues(host, "HVCLUSTER").join(", "),
        });
      });
    });
  });

  const sectionHostsMap = new Map(
    categorySections.map((section) => [section.key, []]),
  );
  const matchedRows = [];
  const missingHvNameRows = [];
  const unresolvedHvNameRows = [];

  (virtualHosts || []).forEach((host) => {
    const hvNames = getTagValues(host, "HVNAME").filter(Boolean);
    const matchedRefs = new Map();

    hvNames.forEach((hvName) => {
      buildInfraNameAliases(hvName).forEach((alias) => {
        (lookup.get(alias) || []).forEach((ref) => {
          matchedRefs.set(`${ref.sectionKey}:${ref.hostid}`, ref);
        });
      });
    });

    const refs = [...matchedRefs.values()];
    const sections = [...new Set(refs.map((ref) => ref.sectionTitle))];
    const virtualizationHosts = [...new Set(refs.map((ref) => ref.host).filter(Boolean))];
    const virtualizationHostNames = [...new Set(refs.map((ref) => ref.name).filter(Boolean))];
    const virtualizationHvClusters = [...new Set(refs.map((ref) => ref.hvcluster).filter(Boolean))];

    sections.forEach((sectionTitle) => {
      const section = categorySections.find((item) => item.title === sectionTitle);
      if (section) {
        sectionHostsMap.get(section.key)?.push(host);
      }
    });

    const row = {
      key: host.hostid,
      hostid: host.hostid,
      host: host.host,
      name: host.name,
      hvname: hvNames.join(", ") || "—",
      virtualizationGroup: sections.join(", ") || "—",
      virtualizationHosts: virtualizationHosts.join(", ") || "—",
      virtualizationHostNames: virtualizationHostNames.join(", ") || "—",
      virtualizationHvClusters: virtualizationHvClusters.join(", ") || "—",
      enabled: isHostEnabled(host),
      hasAgent: hasAgentInterface(host),
      inMaintenance: isInMaintenance(host),
      tagsText: formatTags(host),
    };

    if (!hvNames.length) {
      missingHvNameRows.push(row);
      return;
    }

    if (!refs.length) {
      unresolvedHvNameRows.push(row);
      return;
    }

    matchedRows.push(row);
  });

  const sections = [
    { key: "total", title: "Всего", hosts: virtualHosts || [] },
    ...categorySections.map((section) => ({
      key: section.key,
      title: section.title,
      hosts: uniqHostsById(sectionHostsMap.get(section.key) || []),
    })),
  ];

  return {
    sections,
    matchedRows: matchedRows.sort(
      (a, b) =>
        a.virtualizationGroup.localeCompare(b.virtualizationGroup) ||
        a.virtualizationHosts.localeCompare(b.virtualizationHosts) ||
        a.host.localeCompare(b.host),
    ),
    missingHvNameRows: missingHvNameRows.sort((a, b) => a.host.localeCompare(b.host)),
    unresolvedHvNameRows: unresolvedHvNameRows.sort((a, b) => a.hvname.localeCompare(b.hvname) || a.host.localeCompare(b.host)),
  };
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
      zabbixCondition:
        "Включенные ВМ: HVCLUSTER in DC1/2/3-mgmt-Cluster01, плюс backup VM по Organization_Service=infra-bckp и наличию VMNAME.",
      vropsCondition:
        "Vrops item total_vms_management_all, затем добавляется отдельный host.get по backup VM.",
    },
    {
      key: "dev",
      title: "DEV",
      token: "total_vms_dev_all",
      zabbixCondition:
        "Включенные ВМ из отдельного host.get: HVCLUSTER in ClusterOX1-02 / ClusterOX1-03 / DC4-Cluster01, type=virtual, Organization_Service!=infra-bckp или тег отсутствует.",
      vropsCondition: "Vrops item total_vms_dev_all.",
    },
    {
      key: "dev-test",
      title: "DEV-test",
      token: null,
      zabbixCondition:
        "Включенные ВМ из отдельного host.get: HVNAME=dc1/2/3-esxi003/004 и type!=physical.",
      vropsCondition: "Отдельный host.get, без Vrops item.",
    },
    {
      key: "prod",
      title: "3DC-Prod",
      token: "total_vms_3dc_all",
      zabbixCondition:
        "Включенные ВМ как сумма двух host.get: 1) HVCLUSTER in DC1/2/3-Cluster01, type=virtual, service!=infra-bckp или тег отсутствует, location!=o2-cloud или тег отсутствует; 2) zone=3dc, type=virtual, service!=infra-bckp или тег отсутствует, location!=o2-cloud или тег отсутствует.",
      vropsCondition: "Vrops item total_vms_3dc_all.",
    },
    {
      key: "offices",
      title: "Офисы + склады",
      token: "total_vms_office_all",
      zabbixCondition:
        "Включенные ВМ из отдельного host.get: HVCLUSTER in office list, type=virtual, Organization_Service!=infra-bckp или тег отсутствует.",
      vropsCondition: "Vrops item total_vms_office_all.",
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
      note: `Zabbix: ${config.zabbixCondition} Vrops: ${config.vropsCondition}`,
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
    note: "Zabbix: все включенные ВМ с тегом type=virtual. Vrops: сумма по всем item total_number_vms-* для host infra-dcservices vrops metrics.",
  });

  return rows;
};

const buildDevTestDiagnosticRows = (hosts) =>
  (hosts || [])
    .filter((host) => {
      const hvNames = getTagValues(host, "HVNAME");
      return (
        hvNames.length > 0 ||
        String(host?.host || "").toLowerCase().includes("hcibench") ||
        String(host?.name || "").toLowerCase().includes("hcibench")
      );
    })
    .map((host) => {
      const hvNames = getTagValues(host, "HVNAME").filter(Boolean);
      const matchedHvNames = hvNames.filter((hvName) => DEV_TEST_HV_NAMES.includes(hvName));
      const enabled = isHostEnabled(host);
      const inMaintenance = isInMaintenance(host);
      const hasAgent = hasAgentInterface(host);
      const isVirtualByTag = hasTagValue(host, "type", "virtual");
      const isPhysicalByTag = hasTagValue(host, "type", "physical");
      const shouldBeInDevTest = matchedHvNames.length > 0 && !isPhysicalByTag && enabled;

      const reasons = [];
      if (matchedHvNames.length > 0) reasons.push(`HVNAME match: ${matchedHvNames.join(", ")}`);
      else reasons.push("HVNAME не входит в DEV-test список");
      if (!enabled) reasons.push("host disabled");
      if (inMaintenance) reasons.push("в ММ");
      if (isPhysicalByTag) reasons.push("type=physical");
      if (isVirtualByTag) reasons.push("type=virtual");
      if (!hasAgent) reasons.push("без Zabbix agent");

      return {
        key: host.hostid,
        hostid: host.hostid,
        host: host.host,
        name: host.name,
        hvname: hvNames.join(", ") || "—",
        matchedHvName: matchedHvNames.join(", ") || "—",
        enabled,
        inMaintenance,
        hasAgent,
        shouldBeInDevTest,
        devTestStatus: shouldBeInDevTest ? "Да" : "Нет",
        reason: reasons.join("; "),
        tagsText: formatTags(host),
      };
    })
    .sort(
      (a, b) =>
        Number(b.shouldBeInDevTest) - Number(a.shouldBeInDevTest) ||
        a.host.localeCompare(b.host),
    );

const mergeHostTags = (existingTags, tagName, tagValue) => {
  const normalizedName = String(tagName ?? "").trim();
  const normalizedValue = String(tagValue ?? "").trim();
  const merged = [];
  const seen = new Set();

  [...(existingTags || []), { tag: normalizedName, value: normalizedValue }].forEach((tag) => {
    const currentTag = String(tag?.tag ?? "").trim();
    const currentValue = String(tag?.value ?? "").trim();
    if (!currentTag) return;

    const key = `${currentTag}\u0000${currentValue}`;
    if (seen.has(key)) return;
    seen.add(key);
    merged.push({ tag: currentTag, value: currentValue });
  });

  return merged;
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
        Сводная: <Text strong>{summary.uniqueCategorized}</Text> из{" "}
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
            Сумма по категориям: <b>{summary.sumOfCategories}</b>. Уникально распределено:{" "}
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
  renderBulkActions,
}) => {
  const [searchValue, setSearchValue] = useState("");
  const [agentFilter, setAgentFilter] = useState("all");
  const [mmFilter, setMmFilter] = useState("all");
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);

  const filteredRows = useMemo(() => {
    const query = searchValue.trim().toLowerCase();

    return (rows || []).filter((row) => {
      const matchesSearch =
        !query ||
        [
          row.hostid,
          row.host,
          row.name,
          row.hvname,
          row.virtualizationGroup,
          row.virtualizationHosts,
          row.virtualizationHostNames,
          row.virtualizationHvClusters,
          row.hvcluster,
          row.redirectedTo,
          row.tagsText,
          row.categories,
        ]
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

  const selectedRows = useMemo(() => {
    const selectedIds = new Set(selectedRowKeys.map((value) => String(value)));
    return filteredRows.filter((row) => selectedIds.has(String(row.key)));
  }, [filteredRows, selectedRowKeys]);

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
            placeholder="Фильтр по hostid / host / name / HVNAME / группе"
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
          {renderBulkActions
            ? renderBulkActions({
              filteredRows,
              selectedRows,
              selectedRowKeys,
              clearSelection: () => setSelectedRowKeys([]),
            })
            : null}
        </Space>

        <Table
          size="small"
          rowKey="key"
          dataSource={filteredRows}
          columns={columns}
          rowSelection={
            renderBulkActions
              ? {
                selectedRowKeys,
                onChange: (keys) => setSelectedRowKeys(keys),
              }
              : undefined
          }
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

const HvClusterCategoryTable = ({ title, rows, exportFileName }) => {
  const [searchValue, setSearchValue] = useState("");

  const filteredRows = useMemo(() => {
    const query = searchValue.trim().toLowerCase();
    if (!query) return rows;

    return (rows || []).filter((row) =>
      [row.hvcluster, row.categories, row.hostNames, row.technicalHosts]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query)),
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
            placeholder="Фильтр по HVCLUSTER / категории / server"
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
            { title: "HVCLUSTER", dataIndex: "hvcluster", key: "hvcluster", width: 220 },
            {
              title: "Статус",
              dataIndex: "isIntersecting",
              key: "isIntersecting",
              width: 170,
              render: (value) =>
                value ? <Tag color="red">Есть пересечение</Tag> : <Tag color="green">Без пересечений</Tag>,
            },
            { title: "Категории", dataIndex: "categories", key: "categories", width: 260 },
            { title: "Серверов", dataIndex: "hostCount", key: "hostCount", width: 110 },
            { title: "Technical hosts", dataIndex: "technicalHosts", key: "technicalHosts" },
          ]}
          pagination={{ pageSize: 20, hideOnSinglePage: true }}
          locale={{ emptyText: "Нет данных по HVCLUSTER" }}
        />
      </Space>
    </Card>
  );
};

const MacrosInfraCheck = () => {
  const [loading, setLoading] = useState(false);
  const [physicalHosts, setPhysicalHosts] = useState([]);
  const [officeHosts, setOfficeHosts] = useState([]);
  const [officeQueryCount, setOfficeQueryCount] = useState(0);
  const [physicalWithoutVirtualizationHostsData, setPhysicalWithoutVirtualizationHostsData] = useState([]);
  const [virtualizationHosts, setVirtualizationHosts] = useState([]);
  const [virtualHosts, setVirtualHosts] = useState([]);
  const [virtualVropsItems, setVirtualVropsItems] = useState([]);
  const [virtualDevTestQueryCount, setVirtualDevTestQueryCount] = useState(0);
  const [virtualManagementBackupQueryCount, setVirtualManagementBackupQueryCount] = useState(0);
  const [virtualZabbixCounts, setVirtualZabbixCounts] = useState({
    total: 0,
    cloud: 0,
    management: 0,
    dev: 0,
    "dev-test": 0,
    prod: 0,
    offices: 0,
  });
  const [virtualZabbixHostLists, setVirtualZabbixHostLists] = useState({
    total: [],
    cloud: [],
    management: [],
    dev: [],
    "dev-test": [],
    prod: [],
    offices: [],
  });
  const [physicalError, setPhysicalError] = useState("");
  const [physicalWithoutVirtualizationError, setPhysicalWithoutVirtualizationError] = useState("");
  const [virtualizationError, setVirtualizationError] = useState("");
  const [virtualError, setVirtualError] = useState("");
  const [virtualUnmatchedTagName, setVirtualUnmatchedTagName] = useState("");
  const [virtualUnmatchedTagValue, setVirtualUnmatchedTagValue] = useState("");

  const physicalServerHosts = useMemo(
    () =>
      physicalHosts.filter(
        (host) =>
          getTagValues(host, "HVCLUSTER").length > 0 ||
          hasTagValue(host, "Organization_Service", "infra-bckp") ||
          hasTagValue(host, "service", "active-mon") ||
          hasTagValue(host, "service", "passive-mon") ||
          hasTagValueCi(host, "ZONE", "3DC") ||
          hasTagValueCi(host, "ZONE", "DEV"),
      ),
    [physicalHosts],
  );
  const physicalSections = useMemo(
    () => buildPhysicalSections(physicalServerHosts, officeHosts),
    [officeHosts, physicalServerHosts],
  );
  const physicalAssignedIds = useMemo(
    () =>
      new Set(
        physicalSections
          .filter((section) => section.key !== "total")
          .flatMap((section) => (section.hosts || []).map((host) => String(host.hostid))),
      ),
    [physicalSections],
  );
  const physicalEquipmentHosts = useMemo(
    () =>
      physicalHosts
        .filter(
          (host) =>
            getTagValues(host, "HVCLUSTER").length === 0 &&
            !physicalAssignedIds.has(String(host.hostid)),
        )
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
    [physicalAssignedIds, physicalHosts],
  );

  const physicalSummary = useMemo(
    () => buildCoverageSummary(physicalServerHosts, physicalSections),
    [physicalSections, physicalServerHosts],
  );
  const physicalGroupedByHvCluster = useMemo(
    () => buildGroupedTagRows(physicalServerHosts, "HVCLUSTER"),
    [physicalServerHosts],
  );
  const physicalHvClusterRows = useMemo(
    () => buildHvClusterCategoryRows(physicalSections),
    [physicalSections],
  );
  const physicalHvClusterIntersections = useMemo(
    () => physicalHvClusterRows.filter((row) => row.isIntersecting),
    [physicalHvClusterRows],
  );
  const physicalRuleRows = useMemo(
    () => buildPhysicalRuleRows(physicalServerHosts, officeHosts, physicalSections),
    [officeHosts, physicalSections, physicalServerHosts],
  );
  const physicalProdExcludedRows = useMemo(
    () => buildPhysicalProdExcludedRows(physicalServerHosts, physicalSections),
    [physicalSections, physicalServerHosts],
  );
  const physicalWithoutVirtualizationSections = useMemo(
    () => buildPhysicalWithoutVirtualizationSections(physicalWithoutVirtualizationHostsData),
    [physicalWithoutVirtualizationHostsData],
  );
  const physicalWithoutVirtualizationSummary = useMemo(
    () =>
      buildCoverageSummary(
        physicalWithoutVirtualizationHostsData,
        physicalWithoutVirtualizationSections,
      ),
    [physicalWithoutVirtualizationHostsData, physicalWithoutVirtualizationSections],
  );
  const enabledVirtualHosts = useMemo(
    () => filterExcludedVmLocations(filterEnabledHosts(virtualHosts)),
    [virtualHosts],
  );
  const enabledCloudVirtualHosts = useMemo(
    () => filterEnabledHosts(filterCloudVmHosts(virtualHosts)),
    [virtualHosts],
  );
  const enabledVirtualOfficeHosts = useMemo(
    () => filterExcludedVmLocations(filterEnabledHosts(virtualZabbixHostLists.offices || [])),
    [virtualZabbixHostLists.offices],
  );
  const enabledVirtualDevHosts = useMemo(
    () => filterExcludedVmLocations(filterEnabledHosts(virtualZabbixHostLists.dev || [])),
    [virtualZabbixHostLists.dev],
  );
  const enabledVirtualManagementHosts = useMemo(
    () => filterExcludedVmLocations(filterEnabledHosts(virtualZabbixHostLists.management || [])),
    [virtualZabbixHostLists.management],
  );
  const enabledVirtualProdHosts = useMemo(
    () => filterExcludedVmLocations(filterEnabledHosts(virtualZabbixHostLists.prod || [])),
    [virtualZabbixHostLists.prod],
  );
  const virtualSections = useMemo(
    () =>
      buildVirtualSections(
        enabledVirtualHosts,
        enabledVirtualOfficeHosts,
        enabledVirtualDevHosts,
        enabledVirtualManagementHosts,
        enabledVirtualProdHosts,
      ),
    [
      enabledVirtualDevHosts,
      enabledVirtualHosts,
      enabledVirtualManagementHosts,
      enabledVirtualOfficeHosts,
      enabledVirtualProdHosts,
    ],
  );
  const virtualizationSections = useMemo(
    () => buildVirtualizationSections(virtualizationHosts),
    [virtualizationHosts],
  );
  const virtualizationSummary = useMemo(
    () => buildCoverageSummary(virtualizationHosts, virtualizationSections),
    [virtualizationHosts, virtualizationSections],
  );
  const virtualizationGroupedByHvCluster = useMemo(
    () => buildGroupedTagRows(virtualizationHosts, "HVCLUSTER"),
    [virtualizationHosts],
  );
  const virtualizationRuleRows = useMemo(
    () => buildVirtualizationRuleRows(virtualizationHosts, virtualizationSections),
    [virtualizationHosts, virtualizationSections],
  );
  const virtualizationProdExcludedRows = useMemo(
    () => buildVirtualizationProdExcludedRows(virtualizationHosts, virtualizationSections),
    [virtualizationHosts, virtualizationSections],
  );
  const virtualSummary = useMemo(
    () => buildCoverageSummary(enabledVirtualHosts, virtualSections),
    [enabledVirtualHosts, virtualSections],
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
    () => buildGroupedTagRows(enabledVirtualHosts, "HVNAME"),
    [enabledVirtualHosts],
  );
  const virtualGroupedByHvCluster = useMemo(
    () => buildGroupedTagRows(enabledVirtualHosts, "HVCLUSTER"),
    [enabledVirtualHosts],
  );
  const devTestDiagnosticRows = useMemo(
    () => buildDevTestDiagnosticRows(virtualHosts),
    [virtualHosts],
  );
  const virtualByVirtualizationAnalysis = useMemo(
    () => buildVirtualVmByVirtualizationAnalysis(enabledVirtualHosts, virtualizationSections),
    [enabledVirtualHosts, virtualizationSections],
  );
  const virtualByVirtualizationSummary = useMemo(
    () => buildCoverageSummary(enabledVirtualHosts, virtualByVirtualizationAnalysis.sections),
    [enabledVirtualHosts, virtualByVirtualizationAnalysis.sections],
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
            ...clusterTags(OFFICE_VM_CLUSTERS),
            { tag: "VMNAME", operator: 5 },
          ],
          selectTags: ["tag", "value"],
        },
        timeoutMs: 20000,
      });

      setPhysicalHosts(Array.isArray(hosts) ? hosts : []);
      setOfficeQueryCount(Array.isArray(officeHostsRaw) ? officeHostsRaw.length : 0);
      setOfficeHosts(Array.isArray(officeHostsRaw) ? officeHostsRaw : []);
      message.success(`Загружено физических серверов: ${Array.isArray(hosts) ? hosts.length : 0}`);
    } catch (e) {
      console.error(e);
      setPhysicalError(e?.message || "Не удалось получить данные по физическим серверам");
      setPhysicalHosts([]);
      setOfficeHosts([]);
      setOfficeQueryCount(0);
    } finally {
      setLoading(false);
    }
  };

  const handleCheckPhysicalWithoutVirtualization = async () => {
    setPhysicalWithoutVirtualizationError("");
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

      const rawPhysicalHosts = Array.isArray(hosts) ? hosts : [];
      const sections = buildPhysicalWithoutVirtualizationSections(rawPhysicalHosts);
      const withoutVirtualizationHosts = uniqHostsById(
        sections
          .filter((section) => section.key !== "total")
          .flatMap((section) => section.hosts || []),
      );

      setPhysicalWithoutVirtualizationHostsData(withoutVirtualizationHosts);
      message.success(
        `Найдено физических серверов без хостов виртуализации: ${withoutVirtualizationHosts.length}`,
      );
    } catch (e) {
      console.error(e);
      setPhysicalWithoutVirtualizationError(
        e?.message || "Не удалось получить данные по физическим серверам без хостов виртуализации",
      );
      setPhysicalWithoutVirtualizationHostsData([]);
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
          filter: { status: 0 },
          evaltype: 0,
          tags: buildManagementVmClusterQueryTags(),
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
          filter: { status: 0 },
          evaltype: 0,
          tags: buildDevVmQueryTags(),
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
          filter: { status: 0 },
          evaltype: 0,
          tags: buildManagementVmBackupQueryTags(),
        },
        timeoutMs: 20000,
      });

      const prodClusterHosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          selectTags: ["tag", "value"],
          filter: { status: 0 },
          evaltype: 0,
          tags: buildProdVmClusterQueryTags(),
        },
        timeoutMs: 20000,
      });

      const prodZoneHosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          selectTags: ["tag", "value"],
          filter: { status: 0 },
          evaltype: 0,
          tags: buildProdVmZoneQueryTags(),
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
          filter: { status: 0 },
          evaltype: 0,
          tags: buildOfficeVmQueryTags(),
        },
        timeoutMs: 20000,
      });

      const managementHostsCombined = uniqHostsById([
        ...(Array.isArray(managementClusterHosts) ? managementClusterHosts : []),
        ...(Array.isArray(managementBackupHosts) ? managementBackupHosts : []),
      ]);
      const prodHosts = uniqHostsById([
        ...(Array.isArray(prodClusterHosts) ? prodClusterHosts : []),
        ...(Array.isArray(prodZoneHosts) ? prodZoneHosts : []),
      ]);
      const enabledHosts = filterExcludedVmLocations(filterEnabledHosts(Array.isArray(hosts) ? hosts : []));
      const enabledCloudHosts = filterEnabledHosts(filterCloudVmHosts(Array.isArray(hosts) ? hosts : []));
      const enabledManagementHosts = filterExcludedVmLocations(filterEnabledHosts(managementHostsCombined));
      const enabledDevHosts = filterExcludedVmLocations(
        filterEnabledHosts(Array.isArray(devHosts) ? devHosts : []),
      );
      const enabledDevTestHosts = filterExcludedVmLocations(
        filterEnabledHosts(Array.isArray(devTestHosts) ? devTestHosts : []),
      );
      const enabledManagementBackupHosts = filterExcludedVmLocations(
        filterEnabledHosts(Array.isArray(managementBackupHosts) ? managementBackupHosts : []),
      );
      const enabledProdHosts = filterExcludedVmLocations(
        filterEnabledHosts(prodHosts),
      );
      const enabledOfficeHosts = filterExcludedVmLocations(
        filterEnabledHosts(Array.isArray(officeHosts) ? officeHosts : []),
      );

      setVirtualHosts(Array.isArray(hosts) ? hosts : []);
      setVirtualVropsItems(
        Array.isArray(items) ? items : [],
      );
      setVirtualDevTestQueryCount(enabledDevTestHosts.length);
      setVirtualManagementBackupQueryCount(
        enabledManagementBackupHosts.length,
      );
      setVirtualZabbixCounts({
        total: enabledHosts.length,
        cloud: enabledCloudHosts.length,
        management: enabledManagementHosts.length,
        dev: enabledDevHosts.length,
        "dev-test": enabledDevTestHosts.length,
        prod: enabledProdHosts.length,
        offices: enabledOfficeHosts.length,
      });
      setVirtualZabbixHostLists({
        total: enabledHosts,
        cloud: enabledCloudHosts,
        management: enabledManagementHosts,
        dev: enabledDevHosts,
        "dev-test": enabledDevTestHosts,
        prod: enabledProdHosts,
        offices: enabledOfficeHosts,
      });

      message.success(
        `Загружено ВМ: ${Array.isArray(hosts) ? hosts.length : 0}, включено: ${enabledHosts.length}, Vrops item: ${Array.isArray(items) ? items.length : 0}, DEV-test query: ${enabledDevTestHosts.length}, backup query: ${enabledManagementBackupHosts.length}`,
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
        cloud: 0,
        management: 0,
        dev: 0,
        "dev-test": 0,
        prod: 0,
        offices: 0,
      });
      setVirtualZabbixHostLists({
        total: [],
        cloud: [],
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

  const handleAddTagToVirtualHosts = async (targetRows, applyLabel) => {
    const tagName = String(virtualUnmatchedTagName || "").trim();
    const tagValue = String(virtualUnmatchedTagValue || "").trim();
    const hostIds = [...new Set((targetRows || []).map((row) => String(row.hostid || "")).filter(Boolean))];

    if (!tagName) {
      message.error("Укажи имя тега");
      return false;
    }

    if (!hostIds.length) {
      message.error("Нет хостов для обновления");
      return false;
    }

    setLoading(true);

    try {
      const hostsWithTags = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name"],
          hostids: hostIds,
          selectTags: ["tag", "value"],
        },
        timeoutMs: 20000,
      });

      let changedCount = 0;

      for (const host of hostsWithTags || []) {
        const mergedTags = mergeHostTags(host?.tags || [], tagName, tagValue);
        const alreadyHasTag = (host?.tags || []).some(
          (tag) =>
            String(tag?.tag ?? "").trim() === tagName &&
            String(tag?.value ?? "").trim() === tagValue,
        );

        if (alreadyHasTag) continue;

        await api.rpc({
          server: ZABBIX_SERVER,
          auth: TOKEN,
          method: "host.update",
          params: {
            hostid: host.hostid,
            tags: mergedTags,
          },
          timeoutMs: 20000,
        });

        changedCount += 1;
      }

      message.success(
        changedCount > 0
          ? `Тег ${tagName}${tagValue ? `=${tagValue}` : ""} добавлен: ${changedCount} хостов (${applyLabel})`
          : `У всех выбранных хостов уже есть тег ${tagName}${tagValue ? `=${tagValue}` : ""}`,
      );

      await handleCheckVirtual();
      return true;
    } catch (error) {
      console.error(error);
      message.error(error?.message || "Не удалось обновить теги хостов");
      return false;
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVirtualization = async () => {
    setVirtualizationError("");
    setLoading(true);

    try {
      const hosts = await api.rpc({
        server: ZABBIX_SERVER,
        auth: TOKEN,
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "maintenance_status", "status"],
          selectInterfaces: ["interfaceid", "type", "ip"],
          selectTags: ["tag", "value"],
          templateids: HYPERVISOR_TEMPLATE_ID,
          filter: { status: 0 },
        },
        timeoutMs: 20000,
      });

      setVirtualizationHosts(Array.isArray(hosts) ? hosts : []);
      message.success(`Загружено хостов виртуализации: ${Array.isArray(hosts) ? hosts.length : 0}`);
    } catch (e) {
      console.error(e);
      setVirtualizationError(e?.message || "Не удалось получить данные по хостам виртуализации");
      setVirtualizationHosts([]);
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
  const virtualizationCoveragePercent =
    virtualizationSummary.total > 0
      ? Math.round((virtualizationSummary.uniqueCategorized / virtualizationSummary.total) * 100)
      : 0;
  const virtualByVirtualizationCoveragePercent =
    virtualByVirtualizationSummary.total > 0
      ? Math.round(
        (virtualByVirtualizationSummary.uniqueCategorized / virtualByVirtualizationSummary.total) * 100,
      )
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
  const physicalRuleColumns = [
    { title: "Группа", dataIndex: "group", key: "group", width: 180 },
    { title: "Правило", dataIndex: "rule", key: "rule" },
    {
      title: "Найдено по правилу",
      dataIndex: "matchedCount",
      key: "matchedCount",
      width: 140,
      render: (value) => (value === null ? "—" : value),
    },
    {
      title: "Не вошло из-за приоритета",
      dataIndex: "excludedByPriorityCount",
      key: "excludedByPriorityCount",
      width: 170,
      render: (value) => (value === null ? "—" : value),
    },
    {
      title: "Осталось в группе",
      dataIndex: "finalCount",
      key: "finalCount",
      width: 170,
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
              Инвентаризация физических серверов
            </Text>
            <Space>
              <Button type="primary" onClick={handleCheckPhysical}>
                Проверить физические серверы
              </Button>
              <Button
                onClick={() => {
                  setPhysicalHosts([]);
                  setOfficeHosts([]);
                  setOfficeQueryCount(0);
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

            />

            <Card
              size="small"
              title={<Text strong>Расшифровка цифр по физическим группам</Text>}
              extra={<Tag color="geekblue">{physicalRuleRows.length}</Tag>}
            >
              <Table
                size="small"
                rowKey="key"
                dataSource={physicalRuleRows}
                columns={physicalRuleColumns}
                pagination={false}
              />
            </Card>

            <FilterableHostsTable
              title={<Text strong>3DC-Prod по HVCLUSTER, но ушли в более приоритетные группы</Text>}
              extra={<Tag color="orange">{physicalProdExcludedRows.length}</Tag>}
              rows={physicalProdExcludedRows}
              columns={[
                { title: "Host ID", dataIndex: "hostid", key: "hostid", width: 110 },
                { title: "Technical name", dataIndex: "host", key: "host", width: 240 },
                { title: "Имя", dataIndex: "name", key: "name", width: 280 },
                { title: "HVCLUSTER", dataIndex: "hvcluster", key: "hvcluster", width: 260 },
                { title: "Ушёл в группу", dataIndex: "redirectedTo", key: "redirectedTo", width: 180 },
                { title: "Теги", dataIndex: "tagsText", key: "tagsText" },
              ]}
              emptyText="Таких хостов не найдено."
              exportFileName="physical_prod_hvcluster_redirected.csv"
            />

            <HvClusterCategoryTable
              title={<Text strong>Сверка физических серверов по HVCLUSTER</Text>}
              rows={physicalHvClusterRows}
              exportFileName="physical_hvcluster_category_check.csv"
            />

            <GroupedTagTable
              title={<Text strong>Группировка физических серверов по HVCLUSTER</Text>}
              rows={physicalGroupedByHvCluster}
              tagLabel="HVCLUSTER"
              exportFileName="physical_grouped_by_hvcluster.csv"
            />

            <FilterableHostsTable
              title={<Text strong>Физическое оборудование без HVCLUSTER</Text>}
              extra={<Tag color="gold">{physicalEquipmentHosts.length}</Tag>}
              rows={physicalEquipmentHosts}
              columns={unmatchedColumns}
              emptyText="Такое оборудование не найдено."
              exportFileName="physical_equipment_without_hvcluster.csv"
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
          title={<Text strong style={{ fontSize: 16 }}>Проверка инфраструктуры: физические серверы без хостов виртуализации</Text>}
          size="small"
        >
          <Space direction="vertical" size="middle" style={{ display: "flex" }}>
            <Text style={{ color: "#cbd5e1" }}>
              Отдельная выборка по точным правилам `host.get` для физических серверов без хостов виртуализации
            </Text>
            <Space>
              <Button type="primary" onClick={handleCheckPhysicalWithoutVirtualization}>
                Проверить физические серверы без хостов виртуализации
              </Button>
              <Button
                onClick={() => {
                  setPhysicalWithoutVirtualizationHostsData([]);
                  setPhysicalWithoutVirtualizationError("");
                }}
              >
                Сбросить
              </Button>
            </Space>
          </Space>
        </Card>

        {physicalWithoutVirtualizationError ? (
          <Alert type="error" showIcon message={physicalWithoutVirtualizationError} />
        ) : null}

        {physicalWithoutVirtualizationSummary.total > 0 ? (
          <>
            <Card size="small">
              <Space direction="vertical" size="middle" style={{ display: "flex" }}>
                <Title level={5} style={{ margin: 0, color: "#f8fafc" }}>
                  Физические серверы без хостов виртуализации
                </Title>
                <SummaryCards
                  sections={physicalWithoutVirtualizationSections}
                  onExportSection={(section) => {
                    try {
                      downloadCsv(
                        buildHostExportRows(section.hosts || []),
                        `physical_without_virtualization_${section.key}.csv`,
                      );
                    } catch (error) {
                      message.error(error?.message || "Не удалось выгрузить CSV");
                    }
                  }}
                />
              </Space>
            </Card>

            <FilterableHostsTable
              title={<Text strong>Физические серверы без хостов виртуализации</Text>}
              extra={<Tag color="volcano">{physicalWithoutVirtualizationHostsData.length}</Tag>}
              rows={physicalWithoutVirtualizationHostsData.map((host) => ({
                key: host.hostid,
                hostid: host.hostid,
                host: host.host,
                name: host.name,
                hvcluster: getTagValues(host, "HVCLUSTER").join(", ") || "—",
                enabled: isHostEnabled(host),
                hasAgent: hasAgentInterface(host),
                inMaintenance: isInMaintenance(host),
                tagsText: formatTags(host),
              }))}
              columns={[
                { title: "Host ID", dataIndex: "hostid", key: "hostid", width: 110 },
                { title: "Technical name", dataIndex: "host", key: "host", width: 240 },
                { title: "Имя", dataIndex: "name", key: "name", width: 280 },
                { title: "HVCLUSTER", dataIndex: "hvcluster", key: "hvcluster", width: 240 },
                { title: "Теги", dataIndex: "tagsText", key: "tagsText" },
              ]}
              emptyText="Таких физических серверов не найдено."
              exportFileName="physical_without_virtualization_hosts.csv"
            />
          </>
        ) : null}

        <Card
          title={<Text strong style={{ fontSize: 16 }}>Проверка инфраструктуры: хосты виртуализации</Text>}
          size="small"
        >
          <Space direction="vertical" size="middle" style={{ display: "flex" }}>
            <Space>
              <Button type="primary" onClick={handleCheckVirtualization}>
                Проверить хосты виртуализации
              </Button>
              <Button
                onClick={() => {
                  setVirtualizationHosts([]);
                  setVirtualizationError("");
                }}
              >
                Сбросить
              </Button>
            </Space>
          </Space>
        </Card>

        {virtualizationError ? <Alert type="error" showIcon message={virtualizationError} /> : null}

        {virtualizationSummary.total > 0 ? (
          <>
            <Card size="small">
              <Space direction="vertical" size="middle" style={{ display: "flex" }}>
                <Title level={5} style={{ margin: 0, color: "#f8fafc" }}>
                  Хосты виртуализации
                </Title>
                <SummaryCards sections={virtualizationSections} />
              </Space>
            </Card>

            <CoverageSummaryCard
              title="Хосты виртуализации"
              summary={virtualizationSummary}
              coveragePercent={virtualizationCoveragePercent}
            />

            <Card
              size="small"
              title={<Text strong>Расшифровка цифр по хостам виртуализации</Text>}
              extra={<Tag color="geekblue">{virtualizationRuleRows.length}</Tag>}
            >
              <Table
                size="small"
                rowKey="key"
                dataSource={virtualizationRuleRows}
                columns={physicalRuleColumns}
                pagination={false}
              />
            </Card>

            <FilterableHostsTable
              title={<Text strong>3DC-Prod по HVCLUSTER, но ушли в более приоритетные группы</Text>}
              extra={<Tag color="orange">{virtualizationProdExcludedRows.length}</Tag>}
              rows={virtualizationProdExcludedRows}
              columns={[
                { title: "Host ID", dataIndex: "hostid", key: "hostid", width: 110 },
                { title: "Technical name", dataIndex: "host", key: "host", width: 240 },
                { title: "Имя", dataIndex: "name", key: "name", width: 280 },
                { title: "HVCLUSTER", dataIndex: "hvcluster", key: "hvcluster", width: 260 },
                { title: "Ушёл в группу", dataIndex: "redirectedTo", key: "redirectedTo", width: 180 },
                { title: "Теги", dataIndex: "tagsText", key: "tagsText" },
              ]}
              emptyText="Таких хостов не найдено."
              exportFileName="virtualization_prod_hvcluster_redirected.csv"
            />

            <GroupedTagTable
              title={<Text strong>Группировка хостов виртуализации по HVCLUSTER</Text>}
              rows={virtualizationGroupedByHvCluster}
              tagLabel="HVCLUSTER"
              exportFileName="virtualization_grouped_by_hvcluster.csv"
            />

            <FilterableHostsTable
              title={<Text strong>Хосты виртуализации, которые не попали ни в одну категорию</Text>}
              extra={<Tag color="orange">{virtualizationSummary.unmatched.length}</Tag>}
              rows={virtualizationSummary.unmatched}
              columns={unmatchedColumns}
              emptyText="Все хосты виртуализации распределены."
              exportFileName="virtualization_unmatched.csv"
            />

            {virtualizationSummary.overlaps.length > 0 ? (
              <FilterableHostsTable
                title={<Text strong>Хосты виртуализации, попавшие сразу в несколько категорий</Text>}
                extra={<Tag color="blue">{virtualizationSummary.overlaps.length}</Tag>}
                rows={virtualizationSummary.overlaps}
                columns={overlapColumns}
                emptyText="Пересечений не найдено."
                exportFileName="virtualization_overlaps.csv"
              />
            ) : null}
          </>
        ) : null}

        <Card
          title={<Text strong style={{ fontSize: 16 }}>Проверка инфраструктуры: виртуальные машины</Text>}
          size="small"
        >
          <Space direction="vertical" size="middle" style={{ display: "flex" }}>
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
                    cloud: 0,
                    management: 0,
                    dev: 0,
                    "dev-test": 0,
                    prod: 0,
                    offices: 0,
                  });
                  setVirtualZabbixHostLists({
                    total: [],
                    cloud: [],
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

        {virtualHosts.length > 0 ? (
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
           />

            <FilterableHostsTable
              title={<Text strong>Хосты в облаке</Text>}
              extra={<Tag color="cyan">{enabledCloudVirtualHosts.length}</Tag>}
              rows={enabledCloudVirtualHosts.map((host) => ({
                key: host.hostid,
                hostid: host.hostid,
                host: host.host,
                name: host.name,
                enabled: isHostEnabled(host),
                hasAgent: hasAgentInterface(host),
                inMaintenance: isInMaintenance(host),
                tagsText: formatTags(host),
              }))}
              columns={unmatchedColumns}
              emptyText="Таких виртуальных машин не найдено."
              exportFileName="virtual_cloud_hosts.csv"
            />

            <Card
              size="small"
              title={<Text strong>Сверка Vrops с Zabbix по виртуальным машинам</Text>}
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
              renderBulkActions={({ filteredRows, selectedRows, clearSelection }) => (
                <>
                  {/* <Input
                    placeholder="Имя тега"
                    value={virtualUnmatchedTagName}
                    onChange={(event) => setVirtualUnmatchedTagName(event.target.value)}
                    style={{ width: 180 }}
                  />
                  <Input
                    placeholder="Значение тега"
                    value={virtualUnmatchedTagValue}
                    onChange={(event) => setVirtualUnmatchedTagValue(event.target.value)}
                    style={{ width: 220 }}
                  />
                  <Button
                    onClick={async () => {
                      const success = await handleAddTagToVirtualHosts(selectedRows, "выбранные");
                      if (success) clearSelection();
                    }}
                    disabled={!selectedRows.length || loading}
                  >
                    Добавить тег к выбранным
                  </Button>
                  <Button
                    onClick={async () => {
                      const success = await handleAddTagToVirtualHosts(filteredRows, "все отфильтрованные");
                      if (success) clearSelection();
                    }}
                    disabled={!filteredRows.length || loading}
                  >
                    Добавить тег ко всем
                  </Button> */}
                </>
              )}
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
