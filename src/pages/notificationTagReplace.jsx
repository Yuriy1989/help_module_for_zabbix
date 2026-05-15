import { useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Input,
  message,
  Popconfirm,
  Space,
  Table,
  Tag,
  Typography,
} from "antd";
import { api } from "../utils/Api";
import { TOKEN, ZABBIX_SERVER } from "../utils/constants";
import "./notificationTagReplace.css";

const { Text } = Typography;

const NOTIFICATION_TAG = "notification";

const normalizeValue = (value) => String(value ?? "").trim().toLowerCase();

const formatTagValue = (value) => {
  const prepared = String(value ?? "");
  return prepared ? prepared : "Пустое значение";
};

const hasMatchingNotificationTag = (tag, searchValue) =>
  normalizeValue(tag?.tag) === NOTIFICATION_TAG &&
  normalizeValue(tag?.value).includes(normalizeValue(searchValue));

const buildUpdatedTags = (tags, searchValue, replaceValue) => {
  let changed = false;

  const nextTags = (Array.isArray(tags) ? tags : []).map((tag) => {
    const normalizedTag = normalizeValue(tag?.tag);
    const currentValue = String(tag?.value ?? "");

    if (
      normalizedTag !== NOTIFICATION_TAG ||
      !normalizeValue(currentValue).includes(normalizeValue(searchValue))
    ) {
      return {
        tag: String(tag?.tag ?? ""),
        value: currentValue,
      };
    }

    if (currentValue !== replaceValue) {
      changed = true;
    }

    return {
      tag: String(tag?.tag ?? ""),
      value: replaceValue,
    };
  });

  return { nextTags, changed };
};

const NotificationTagReplace = () => {
  const [searchValue, setSearchValue] = useState("");
  const [replaceValue, setReplaceValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [updatingAll, setUpdatingAll] = useState(false);
  const [updatingRow, setUpdatingRow] = useState({});
  const [error, setError] = useState("");
  const [rawData, setRawData] = useState({
    hosts: [],
    templates: [],
    triggers: [],
  });

  const validated = useMemo(() => {
    if (!String(searchValue ?? "").trim()) {
      return { ok: false, reason: "Укажи значение тега notification для поиска" };
    }

    return { ok: true };
  }, [searchValue]);

  const rows = useMemo(() => {
    const buildRow = (entityType, entity) => {
      const tags = Array.isArray(entity?.tags) ? entity.tags : [];
      const matchedTags = tags.filter((tag) =>
        hasMatchingNotificationTag(tag, searchValue),
      );

      if (!matchedTags.length) {
        return null;
      }

      const { nextTags, changed } = buildUpdatedTags(tags, searchValue, replaceValue);
      const matchedValues = matchedTags.map((tag) => String(tag?.value ?? ""));

      if (entityType === "trigger") {
        const hostNames = Array.isArray(entity?.hosts)
          ? entity.hosts.map((host) => host.name).filter(Boolean)
          : [];

        return {
          key: `trigger-${entity.triggerid}`,
          entityType,
          id: entity.triggerid,
          name: entity.description || `Trigger ${entity.triggerid}`,
          scope: hostNames.length ? hostNames.join(", ") : "Шаблон / без привязки",
          status: entity.status,
          priority: entity.priority,
          matchedCount: matchedTags.length,
          matchedValues,
          replaceValue,
          changed,
          nextTags,
        };
      }

      if (entityType === "template") {
        return {
          key: `template-${entity.templateid}`,
          entityType,
          id: entity.templateid,
          name: entity.name || entity.host || `Template ${entity.templateid}`,
          scope: entity.host || "—",
          matchedCount: matchedTags.length,
          matchedValues,
          replaceValue,
          changed,
          nextTags,
        };
      }

      return {
        key: `host-${entity.hostid}`,
        entityType,
        id: entity.hostid,
        name: entity.name || entity.host || `Host ${entity.hostid}`,
        scope: entity.host || "—",
        status: entity.status,
        matchedCount: matchedTags.length,
        matchedValues,
        replaceValue,
        changed,
        nextTags,
      };
    };

    return [
      ...(rawData.hosts || [])
        .map((entity) => buildRow("host", entity))
        .filter(Boolean),
      ...(rawData.templates || [])
        .map((entity) => buildRow("template", entity))
        .filter(Boolean),
      ...(rawData.triggers || [])
        .map((entity) => buildRow("trigger", entity))
        .filter(Boolean),
    ];
  }, [rawData, replaceValue, searchValue]);

  const changedRows = useMemo(() => rows.filter((row) => row.changed), [rows]);

  const counters = useMemo(
    () => ({
      hosts: rows.filter((row) => row.entityType === "host").length,
      templates: rows.filter((row) => row.entityType === "template").length,
      triggers: rows.filter((row) => row.entityType === "trigger").length,
    }),
    [rows],
  );

  const priorityTag = (priority) => {
    const value = Number(priority);
    if (value >= 5) return <Tag color="red">Disaster</Tag>;
    if (value === 4) return <Tag color="volcano">High</Tag>;
    if (value === 3) return <Tag color="orange">Average</Tag>;
    if (value === 2) return <Tag color="gold">Warning</Tag>;
    if (value === 1) return <Tag color="blue">Info</Tag>;
    return <Tag>Not classified</Tag>;
  };

  const entityTypeTag = (entityType) => {
    if (entityType === "host") return <Tag color="green">Host</Tag>;
    if (entityType === "template") return <Tag color="purple">Template</Tag>;
    return <Tag color="geekblue">Trigger</Tag>;
  };

  const statusTag = (entityType, status) => {
    if (entityType === "template") {
      return <Tag>—</Tag>;
    }

    return String(status) === "0" ? (
      <Tag color="green">Enabled</Tag>
    ) : (
      <Tag color="red">Disabled</Tag>
    );
  };

  const loadEntities = async () => {
    const errors = [];

    const loadHosts = async () => {
      try {
        const result = await api.rpc({
          server: ZABBIX_SERVER,
          auth: TOKEN,
          method: "host.get",
          params: {
            output: ["hostid", "host", "name", "status"],
            sortfield: "name",
            selectTags: ["tag", "value"],
          },
          timeoutMs: 60000,
        });

        return Array.isArray(result) ? result : [];
      } catch (error) {
        errors.push(`hosts: ${error?.message || "unknown error"}`);
        return [];
      }
    };

    const loadTemplates = async () => {
      try {
        const result = await api.rpc({
          server: ZABBIX_SERVER,
          auth: TOKEN,
          method: "template.get",
          params: {
            output: ["templateid", "host", "name"],
            selectTags: ["tag", "value"],
          },
          timeoutMs: 60000,
        });

        return Array.isArray(result) ? result : [];
      } catch (error) {
        errors.push(`templates: ${error?.message || "unknown error"}`);
        return [];
      }
    };

    const loadTriggers = async () => {
      try {
        const tagFilter = [
          {
            tag: NOTIFICATION_TAG,
            value: String(searchValue ?? "").trim(),
            operator: 0,
          },
        ];

        const queryVariants = [{}, { templated: true }, { inherited: true }];
        const resultSets = await Promise.all(
          queryVariants.map((variant, index) =>
            api.rpc({
              server: ZABBIX_SERVER,
              auth: TOKEN,
              method: "trigger.get",
              params: {
                output: ["triggerid", "description", "priority", "status"],
                expandDescription: true,
                selectHosts: ["hostid", "name"],
                selectTags: ["tag", "value"],
                tags: tagFilter,
                evaltype: 2,
                ...variant,
              },
              id: 70020 + index,
              timeoutMs: 30000,
            }),
          ),
        );

        const deduped = new Map();

        for (const result of resultSets) {
          for (const trigger of Array.isArray(result) ? result : []) {
            deduped.set(String(trigger.triggerid), trigger);
          }
        }

        return Array.from(deduped.values());
      } catch (error) {
        errors.push(`triggers: ${error?.message || "unknown error"}`);
        return [];
      }
    };

    const [hosts, templates, triggers] = await Promise.all([
      loadHosts(),
      loadTemplates(),
      loadTriggers(),
    ]);

    return {
      hosts,
      templates,
      triggers,
      errors,
    };
  };

  const handleSearch = async () => {
    setError("");

    if (!validated.ok) {
      setError(validated.reason);
      return;
    }

    setLoading(true);
    try {
      const entities = await loadEntities();
      setRawData({
        hosts: entities.hosts || [],
        templates: entities.templates || [],
        triggers: entities.triggers || [],
      });

      const foundRowsCount = [
        ...(entities.hosts || []),
        ...(entities.templates || []),
        ...(entities.triggers || []),
      ].reduce((acc, entity) => {
        const tags = Array.isArray(entity?.tags) ? entity.tags : [];
        return acc + (tags.some((tag) => hasMatchingNotificationTag(tag, searchValue)) ? 1 : 0);
      }, 0);

      if (entities.errors?.length) {
        setError(`Часть данных не загрузилась: ${entities.errors.join("; ")}`);
      }

      message.success(`Найдено объектов: ${foundRowsCount}`);
    } catch (e) {
      console.error(e);
      setError(e?.message || "Не удалось загрузить теги notification");
      setRawData({ hosts: [], templates: [], triggers: [] });
    } finally {
      setLoading(false);
    }
  };

  const updateEntityTags = async (row) => {
    if (!row?.id) return;

    if (!row.changed) {
      message.info("Замена не требуется: новое значение совпадает с текущим");
      return;
    }

    const methodMap = {
      host: "host.update",
      template: "template.update",
      trigger: "trigger.update",
    };
    const idFieldMap = {
      host: "hostid",
      template: "templateid",
      trigger: "triggerid",
    };

    await api.rpc({
      server: ZABBIX_SERVER,
      auth: TOKEN,
      method: methodMap[row.entityType],
      params: {
        [idFieldMap[row.entityType]]: String(row.id),
        tags: row.nextTags,
      },
      timeoutMs: 20000,
    });
  };

  const syncRowState = (row) => {
    const stateKeyMap = {
      host: "hosts",
      template: "templates",
      trigger: "triggers",
    };
    const entityIdFieldMap = {
      host: "hostid",
      template: "templateid",
      trigger: "triggerid",
    };

    const collectionKey = stateKeyMap[row.entityType];
    const idField = entityIdFieldMap[row.entityType];

    setRawData((prev) => ({
      ...prev,
      [collectionKey]: (prev[collectionKey] || []).map((item) =>
        String(item[idField]) === String(row.id)
          ? { ...item, tags: row.nextTags }
          : item,
      ),
    }));
  };

  const updateOne = async (row) => {
    setError("");
    setUpdatingRow((prev) => ({ ...prev, [row.key]: true }));

    try {
      await updateEntityTags(row);
      syncRowState(row);
      message.success(`Обновлено: ${row.name}`);
    } catch (e) {
      console.error(e);
      setError(e?.message || "Не удалось обновить тег");
    } finally {
      setUpdatingRow((prev) => ({ ...prev, [row.key]: false }));
    }
  };

  const updateAll = async () => {
    setError("");

    if (!changedRows.length) {
      message.info("Нет объектов для замены");
      return;
    }

    setUpdatingAll(true);
    let successCount = 0;

    try {
      for (const row of changedRows) {
        await updateEntityTags(row);
        syncRowState(row);
        successCount += 1;
      }

      message.success(`Готово. Обновлено объектов: ${successCount}`);
    } catch (e) {
      console.error(e);
      setError(
        e?.message ||
          `Ошибка пакетного обновления. Успешно обработано: ${successCount}`,
      );
    } finally {
      setUpdatingAll(false);
    }
  };

  const columns = [
    {
      title: "Объект",
      key: "object",
      render: (_, row) => (
        <div className="notificationTagReplace__titleCell">
          <div className="notificationTagReplace__title">{row.name}</div>
          <div className="notificationTagReplace__meta">
            <span className="notificationTagReplace__metaLabel">ID:</span> {row.id}
            <span className="notificationTagReplace__metaLabel">Контекст:</span> {row.scope}
          </div>
        </div>
      ),
    },
    {
      title: "Тип",
      dataIndex: "entityType",
      key: "entityType",
      width: 120,
      render: (_, row) => entityTypeTag(row.entityType),
    },
    {
      title: "Статус",
      key: "status",
      width: 120,
      render: (_, row) => statusTag(row.entityType, row.status),
    },
    {
      title: "Severity",
      key: "priority",
      width: 130,
      render: (_, row) =>
        row.entityType === "trigger" ? priorityTag(row.priority) : <Tag>—</Tag>,
    },
    {
      title: "Найденные значения notification",
      dataIndex: "matchedValues",
      key: "matchedValues",
      render: (values, row) => (
        <div className="notificationTagReplace__tagList">
          {(values || []).map((value, index) => (
            <Tag key={`${row.key}-${index}`} color="blue">
              {formatTagValue(value)}
            </Tag>
          ))}
        </div>
      ),
    },
    {
      title: "Новое значение",
      dataIndex: "replaceValue",
      key: "replaceValue",
      render: (value) => (
        <Text className="notificationTagReplace__replaceValue">
          {formatTagValue(value)}
        </Text>
      ),
    },
    {
      title: "К замене",
      dataIndex: "changed",
      key: "changed",
      width: 110,
      render: (value, row) =>
        value ? (
          <Tag color="orange">Да</Tag>
        ) : (
          <Tag>{row.matchedCount > 0 ? "Нет" : "—"}</Tag>
        ),
    },
    {
      title: "Действие",
      key: "action",
      width: 160,
      render: (_, row) => (
        <Popconfirm
          title="Заменить значение notification у этого объекта?"
          okText="Да"
          cancelText="Отмена"
          disabled={!row.changed}
          onConfirm={() => updateOne(row)}
        >
          <Button
            type="primary"
            size="small"
            disabled={!row.changed}
            loading={!!updatingRow[row.key]}
          >
            Заменить
          </Button>
        </Popconfirm>
      ),
    },
  ];

  return (
    <div className="notificationTagReplace">
      <Space direction="vertical" size="middle" style={{ display: "flex" }}>
        <Card
          size="small"
          className="notificationTagReplace__card"
          title="Поиск и замена тега notification"
          extra={
            <Space>
              <Button type="primary" onClick={handleSearch} loading={loading}>
                Найти
              </Button>
              <Popconfirm
                title={`Заменить значение notification у всех найденных объектов: ${changedRows.length}?`}
                okText="Да"
                cancelText="Отмена"
                onConfirm={updateAll}
                disabled={!changedRows.length}
              >
                <Button danger disabled={!changedRows.length} loading={updatingAll}>
                  Заменить у всех
                </Button>
              </Popconfirm>
            </Space>
          }
        >
          <Space direction="vertical" style={{ display: "flex" }}>
            <Text className="notificationTagReplace__description">
              Страница ищет по всем хостам, шаблонам и триггерам теги с именем
              <Tag color="geekblue" className="notificationTagReplace__inlineTag">
                notification
              </Tag>
              и фильтрует их по значению из поля поиска.
            </Text>

            <Space wrap className="notificationTagReplace__controls">
              <div className="notificationTagReplace__field">
                <Text className="notificationTagReplace__label">
                  Что искать в value
                </Text>
                <Input
                  value={searchValue}
                  onChange={(event) => setSearchValue(event.target.value)}
                  placeholder="@sre-devops-duty"
                  allowClear
                  style={{ width: 320 }}
                />
              </div>

              <div className="notificationTagReplace__field">
                <Text className="notificationTagReplace__label">
                  На что заменить
                </Text>
                <Input
                  value={replaceValue}
                  onChange={(event) => setReplaceValue(event.target.value)}
                  placeholder="@duty-sre-devops"
                  allowClear
                  style={{ width: 320 }}
                />
              </div>
            </Space>

            <Space wrap className="notificationTagReplace__stats">
              <Tag color="green">Hosts: {counters.hosts}</Tag>
              <Tag color="purple">Templates: {counters.templates}</Tag>
              <Tag color="geekblue">Triggers: {counters.triggers}</Tag>
              <Tag color="orange">К замене: {changedRows.length}</Tag>
            </Space>

            {error ? <Alert type="error" showIcon message={error} /> : null}

            <Table
              rowKey="key"
              columns={columns}
              dataSource={rows}
              loading={loading}
              pagination={{ pageSize: 50, showSizeChanger: true }}
              scroll={{ x: 1400 }}
            />
          </Space>
        </Card>
      </Space>
    </div>
  );
};

export default NotificationTagReplace;
