import { useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Input,
  message,
  Popconfirm,
  Segmented,
  Space,
  Spin,
  Table,
  Tag,
  Typography,
} from "antd";
import { api } from "../utils/Api";
import { TOKEN, ZABBIX_SERVER } from "../utils/constants";
import "./descriptionReplace.css";

const { Text } = Typography;

const DescriptionReplace = () => {
  // mode: hosts | triggers
  const [mode, setMode] = useState("hosts");

  const [searchValue, setSearchValue] = useState("@sre-devops-duty");
  const [replaceValue, setReplaceValue] = useState("@duty-sre-devops");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // данные
  const [hosts, setHosts] = useState([]);
  const [triggers, setTriggers] = useState([]);

  // пагинация для триггеров (важно при большом объёме)
  const [trgOffset, setTrgOffset] = useState(0);
  const [trgHasMore, setTrgHasMore] = useState(false);
  const trgPageSize = 2000;

  const [updatingAll, setUpdatingAll] = useState(false);
  const [updatingRow, setUpdatingRow] = useState({}); // key -> bool

  const validated = useMemo(() => {
    const s = String(searchValue ?? "");
    if (!s.trim()) return { ok: false, reason: "Поле поиска пустое" };
    return { ok: true };
  }, [searchValue]);

  // ======= Rows for HOSTS =======
  const hostRows = useMemo(() => {
    const s = String(searchValue ?? "");
    const r = String(replaceValue ?? "");

    return (hosts || []).map((h) => {
      const oldText = h?.description ?? "";
      const has = s ? oldText.includes(s) : false;
      const newText = has ? oldText.split(s).join(r) : oldText;

      return {
        key: `host-${h.hostid}`,
        entityType: "host",
        id: h.hostid,
        name: h.name || h.host,
        host: h.host,
        ip: h?.interfaces?.[0]?.ip,
        status: h.status,
        oldText,
        has,
        newText,
        changed: has && newText !== oldText,
      };
    });
  }, [hosts, searchValue, replaceValue]);

  // ======= Rows for TRIGGERS (comments) =======
  const triggerRows = useMemo(() => {
    const s = String(searchValue ?? "");
    const r = String(replaceValue ?? "");

    return (triggers || []).map((t) => {
      const oldText = t?.comments ?? ""; // IMPORTANT: UI Description == comments
      const has = s ? oldText.includes(s) : false;
      const newText = has ? oldText.split(s).join(r) : oldText;

      return {
        key: `trg-${t.triggerid}`,
        entityType: "trigger",
        id: t.triggerid,
        name: t?.description ?? "", // UI Name
        status: t.status,
        priority: t.priority,
        hosts: t.hosts || [],
        oldText,
        has,
        newText,
        changed: has && newText !== oldText,
      };
    });
  }, [triggers, searchValue, replaceValue]);

  const rows = mode === "hosts" ? hostRows : triggerRows;

  const changedRows = useMemo(() => rows.filter((x) => x.changed), [rows]);

  const priorityTag = (p) => {
    const n = Number(p);
    if (n >= 5) return <Tag color="red">Disaster</Tag>;
    if (n === 4) return <Tag color="volcano">High</Tag>;
    if (n === 3) return <Tag color="orange">Average</Tag>;
    if (n === 2) return <Tag color="gold">Warning</Tag>;
    if (n === 1) return <Tag color="blue">Info</Tag>;
    return <Tag>Not classified</Tag>;
  };

  const highlightFragment = (text) => {
    const s = String(searchValue ?? "");
    const t = String(text ?? "");
    if (!t) return <Text className="rp-muted">—</Text>;

    const idx = s ? t.indexOf(s) : -1;
    if (idx < 0) {
      return (
        <div className="rp-fragment">
          {t.length > 320 ? t.slice(0, 320) + "…" : t}
        </div>
      );
    }

    const start = Math.max(0, idx - 90);
    const end = Math.min(t.length, idx + s.length + 90);
    const before = t.slice(start, idx);
    const match = t.slice(idx, idx + s.length);
    const after = t.slice(idx + s.length, end);

    return (
      <div className="rp-fragment">
        {start > 0 ? "…" : ""}
        {before}
        <span className="rp-highlight">{match}</span>
        {after}
        {end < t.length ? "…" : ""}
      </div>
    );
  };

  const handleSearch = async () => {
    setError("");

    if (!validated.ok) {
      setError(validated.reason);
      return;
    }

    setLoading(true);
    try {
      if (mode === "hosts") {
        setHosts([]);
        const res = await api.searchHostsByDescription(
          TOKEN,
          ZABBIX_SERVER,
          String(searchValue).trim(),
        );
        const list = res?.result || [];
        setHosts(list);
        message.success(`Найдено хостов: ${list.length}`);
      } else {
        setTriggers([]);
        setTrgOffset(0);

        // Вариант 2: поиск на стороне Zabbix по trigger.comments через wildcard *...*
        const res = await api.searchTriggersByComments(
          TOKEN,
          ZABBIX_SERVER,
          String(searchValue).trim(),
          {
            limit: trgPageSize,
            startSearch: 0,
            includeHosts: true,
            includeTags: false,
          },
        );

        const list = res?.result || [];
        setTriggers(list);

        // если вернулось ровно limit — вероятно есть ещё
        setTrgHasMore(list.length === trgPageSize);
        message.success(`Найдено триггеров (пачка): ${list.length}`);
      }
    } catch (e) {
      console.error(e);
      setError(e?.message || "Ошибка поиска");
    } finally {
      setLoading(false);
    }
  };

  const loadMoreTriggers = async () => {
    setError("");
    if (mode !== "triggers") return;

    if (!validated.ok) {
      setError(validated.reason);
      return;
    }

    const nextOffset = trgOffset + trgPageSize;
    setLoading(true);
    try {
      const res = await api.searchTriggersByComments(
        TOKEN,
        ZABBIX_SERVER,
        String(searchValue).trim(),
        {
          limit: trgPageSize,
          startSearch: nextOffset,
          includeHosts: true,
          includeTags: false,
        },
      );

      const list = res?.result || [];
      setTriggers((prev) => [...(prev || []), ...list]);

      setTrgOffset(nextOffset);
      setTrgHasMore(list.length === trgPageSize);

      message.success(`Догружено: ${list.length}`);
    } catch (e) {
      console.error(e);
      setError(e?.message || "Ошибка догрузки");
    } finally {
      setLoading(false);
    }
  };

  const updateOne = async (row) => {
    setError("");
    if (!row?.id) return;

    if (!row.changed) {
      message.info(
        "Нечего менять: подстрока не найдена или замена не меняет текст",
      );
      return;
    }

    setUpdatingRow((p) => ({ ...p, [row.key]: true }));
    try {
      if (row.entityType === "host") {
        await api.updateHostDescription(TOKEN, ZABBIX_SERVER, row.id, row.newText);
        setHosts((prev) =>
          (prev || []).map((h) =>
            h.hostid === row.id ? { ...h, description: row.newText } : h,
          ),
        );
        message.success(`Обновлено (host): ${row.name}`);
      } else {
        // Trigger UI Description => comments
        await api.updateTriggerComments(TOKEN, ZABBIX_SERVER, row.id, row.newText);
        setTriggers((prev) =>
          (prev || []).map((t) =>
            t.triggerid === row.id ? { ...t, comments: row.newText } : t,
          ),
        );
        message.success(`Обновлено (trigger): ${row.id}`);
      }
    } catch (e) {
      console.error(e);
      setError(e?.message || "Ошибка обновления");
    } finally {
      setUpdatingRow((p) => ({ ...p, [row.key]: false }));
    }
  };

  const updateAll = async () => {
    setError("");

    if (!changedRows.length) {
      message.info("Нет объектов, где требуется замена");
      return;
    }

    setUpdatingAll(true);
    try {
      for (const row of changedRows) {
        if (row.entityType === "host") {
          await api.updateHostDescription(
            TOKEN,
            ZABBIX_SERVER,
            row.id,
            row.newText,
          );
          setHosts((prev) =>
            (prev || []).map((h) =>
              h.hostid === row.id ? { ...h, description: row.newText } : h,
            ),
          );
        } else {
          await api.updateTriggerComments(
            TOKEN,
            ZABBIX_SERVER,
            row.id,
            row.newText,
          );
          setTriggers((prev) =>
            (prev || []).map((t) =>
              t.triggerid === row.id ? { ...t, comments: row.newText } : t,
            ),
          );
        }
      }
      message.success(`Готово. Обновлено: ${changedRows.length}`);
    } catch (e) {
      console.error(e);
      setError(e?.message || "Ошибка пакетного обновления");
    } finally {
      setUpdatingAll(false);
    }
  };

  const columns = useMemo(() => {
    if (mode === "hosts") {
      return [
        {
          title: "Хост",
          key: "host",
          render: (_, row) => (
            <div className="rp-titleCell">
              <div className="rp-title">{row.name}</div>
              <div className="rp-meta">
                <span className="rp-metaLabel">host:</span> {row.host}{" "}
                {row.ip ? (
                  <>
                    <span className="rp-metaLabel">ip:</span> {row.ip}
                  </>
                ) : null}
              </div>
            </div>
          ),
        },
        {
          title: "Статус",
          dataIndex: "status",
          key: "status",
          width: 120,
          render: (v) =>
            String(v) === "0" ? (
              <Tag color="green">Enabled</Tag>
            ) : (
              <Tag color="red">Disabled</Tag>
            ),
        },
        {
          title: "Найдено",
          dataIndex: "has",
          key: "has",
          width: 110,
          render: (v) => (v ? <Tag color="blue">Да</Tag> : <Tag>Нет</Tag>),
        },
        {
          title: "Description (фрагмент)",
          dataIndex: "oldText",
          key: "oldText",
          render: (v) => highlightFragment(v),
        },
        {
          title: "Действие",
          key: "action",
          width: 170,
          render: (_, row) => (
            <Popconfirm
              title="Обновить description у этого хоста?"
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
    }

    // triggers (comments)
    return [
      {
        title: "Триггер (Name)",
        key: "trigger",
        render: (_, row) => (
          <div className="rp-titleCell">
            <div className="rp-title">{row.name || "—"}</div>
            <div className="rp-meta">
              <span className="rp-metaLabel">triggerid:</span> {row.id}{" "}
              <span className="rp-metaLabel">hosts:</span>{" "}
              {(row.hosts || []).slice(0, 3).map((h) => h.name).join(", ")}
              {(row.hosts || []).length > 3 ? "…" : ""}
            </div>
          </div>
        ),
      },
      {
        title: "Severity",
        dataIndex: "priority",
        key: "priority",
        width: 130,
        render: (v) => priorityTag(v),
      },
      {
        title: "Статус",
        dataIndex: "status",
        key: "status",
        width: 120,
        render: (v) =>
          String(v) === "0" ? (
            <Tag color="green">Enabled</Tag>
          ) : (
            <Tag color="red">Disabled</Tag>
          ),
      },
      {
        title: "Найдено",
        dataIndex: "has",
        key: "has",
        width: 110,
        render: (v) => (v ? <Tag color="blue">Да</Tag> : <Tag>Нет</Tag>),
      },
      {
        title: "Description (UI) (фрагмент)",
        dataIndex: "oldText",
        key: "oldText",
        render: (v) => highlightFragment(v),
      },
      {
        title: "Действие",
        key: "action",
        width: 170,
        render: (_, row) => (
          <Popconfirm
            title="Обновить Trigger → Description (comments) у этого триггера?"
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
  }, [mode, searchValue, updatingRow]);

  const modeLabel =
    mode === "hosts"
      ? "Хосты (host.description)"
      : "Триггеры (Trigger → Description = comments)";

  return (
    <div className="rp-page">
      <Space direction="vertical" size="middle" style={{ display: "flex" }}>
        <Card
          size="small"
          className="rp-card"
          title={`Поиск и замена — ${modeLabel}`}
          extra={
            <Space>
              <Button onClick={handleSearch} type="primary" loading={loading}>
                Найти
              </Button>

              {mode === "triggers" && (
                <Button
                  onClick={loadMoreTriggers}
                  disabled={!trgHasMore}
                  loading={loading}
                >
                  Загрузить ещё
                </Button>
              )}

              <Popconfirm
                title={`Заменить у всех найденных (только где есть изменения): ${changedRows.length} ?`}
                okText="Да"
                cancelText="Отмена"
                onConfirm={updateAll}
                disabled={!changedRows.length}
              >
                <Button
                  disabled={!changedRows.length}
                  loading={updatingAll}
                  danger
                >
                  Заменить у всех
                </Button>
              </Popconfirm>
            </Space>
          }
        >
          <Space direction="vertical" style={{ display: "flex" }}>
            <Space wrap align="center">
              <div>
                <Text className="rp-label">Где искать</Text>
                <div>
                  <Segmented
                    value={mode}
                    onChange={(val) => {
                      setMode(val);
                      setError("");
                      // сброс пагинации триггеров при переключении
                      if (val === "triggers") {
                        setTrgOffset(0);
                        setTrgHasMore(false);
                      }
                    }}
                    options={[
                      { label: "Хосты", value: "hosts" },
                      { label: "Триггеры", value: "triggers" },
                    ]}
                  />
                </div>
              </div>

              <div style={{ minWidth: 360 }}>
                <Text className="rp-label">Строка для поиска (подстрока)</Text>
                <Input
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  placeholder={
                    mode === "hosts"
                      ? "Например: @sre-devops-duty"
                      : "Например: @duty-devops-test-stands"
                  }
                />
              </div>

              <div style={{ minWidth: 360 }}>
                <Text className="rp-label">На что заменить</Text>
                <Input
                  value={replaceValue}
                  onChange={(e) => setReplaceValue(e.target.value)}
                  placeholder="Например: @duty-sre-devops"
                />
              </div>
            </Space>

            <Alert
              type="info"
              showIcon
              message={
                mode === "hosts"
                  ? "Логика: ищем подстроку в host.description и меняем на новое значение."
                  : "Логика: ищем подстроку в Trigger → Description (UI). В API это trigger.comments. Поиск выполняется через wildcard *...* и догружается по кнопке."
              }
            />

            {!validated.ok ? (
              <Alert type="warning" showIcon message={validated.reason} />
            ) : null}

            {error ? <Alert type="error" showIcon message={error} /> : null}

            <Space className="rp-stats">
              <Text className="rp-statText">
                Найдено: <Text className="rp-statStrong">{rows.length}</Text>
              </Text>
              <Text className="rp-statText">
                К изменению:{" "}
                <Text className="rp-statStrong">{changedRows.length}</Text>
              </Text>
            </Space>
          </Space>
        </Card>

        <Card size="small" title="Результаты" className="rp-card">
          <Spin spinning={loading}>
            <Table
              columns={columns}
              dataSource={rows}
              pagination={{ pageSize: 20 }}
              size="small"
              rowClassName={() => "rp-row"}
            />
          </Spin>
        </Card>
      </Space>

      {loading && (
        <div className="loading-overlay">
          <Spin size="large" />
        </div>
      )}
    </div>
  );
};

export default DescriptionReplace;