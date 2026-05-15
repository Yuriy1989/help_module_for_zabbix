class Api {
  constructor(options) {
    this._baseUrl = options.baseUrl;
    this._headers = options.headers;
  }

  _getResponse(res) {
    return res.ok
      ? res.json().catch(() => Promise.reject("Некорректный формат ответа"))
      : Promise.reject(`Ошибка: ${res.status} ${res.statusText}`);
  }

  async _fetchWithTimeout(resource, options, timeout = 5000) {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(resource, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(id);
      return response;
    } catch (error) {
      clearTimeout(id);
      if (error.name === "AbortError") {
        console.error("Ошибка: запрос был прерван из-за тайм-аута.");
        throw new Error("Время ожидания истекло");
      }
      console.error("Ошибка подключения:", error);
      throw error;
    }
  }

  async login({ server, userName, password }) {
    const res = await this._fetchWithTimeout(server, {
      method: "POST",
      headers: this._headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "user.login",
        params: { username: userName, password },
        id: 1,
      }),
    });
    const data = await this._getResponse(res);
    if (data.error) throw new Error(data.error.data || data.error.message);
    return data.result;
  }

  async rpc({ server, auth, method, params, id = 2, timeoutMs = 5000 }) {
    const res = await this._fetchWithTimeout(
      server,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          authorization: `Bearer ${auth}`,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          method,
          params,
          id,
        }),
      },
      timeoutMs,
    );
    const data = await this._getResponse(res);
    if (data.error)
      throw new Error(`${data.error.message}: ${data.error.data || ""}`);
    return data.result;
  }

  getApi(data) {
    return fetch(`${data.server}`, {
      method: "POST",
      headers: this._headers,
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "user.login",
        params: {
          username: data.userName,
          password: data.password,
        },
        id: 1,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch((err) => {
        console.error("Ошибка запроса:", err);
        return Promise.reject(err.message || "Ошибка подключения");
      });
  }

  getAllHosts(authToken, data) {
    return fetch(`${data}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "host.get",
        params: {
          output: ["name", "status"],
          selectInterfaces: ["interfaceid", "ip"],
          selectTags: "extend",
        },
        id: 2,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  getAllHostsByTemplates(authToken, server, selectedTemplate) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "host.get",
        params: {
          output: ["hostid", "host", "name"],
          selectInterfaces: ["interfaceid", "ip"],
          templateids: selectedTemplate,
        },
        id: 2,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  getGroupIdsByNames(authToken, server, groupNames) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "hostgroup.get",
        params: {
          output: ["groupid", "name"],
          filter: { name: groupNames },
        },
        id: 11,
      }),
    }).then((res) => this._getResponse(res));
  }

  getHostsByGroupIds(authToken, server, groupIds) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "host.get",
        params: {
          groupids: groupIds,
          output: ["hostid", "name"],
          selectTags: "extend",
          selectInventory: "extend",
          selectInterfaces: ["interfaceid", "ip"],
        },
        id: 2,
      }),
    }).then((res) => this._getResponse(res));
  }

  getEventsWithTriggers(
    authToken,
    server,
    hostIds,
    timeFrom,
    timeTill,
    severitiesValues,
  ) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "event.get",
        params: {
          hostids: hostIds,
          value: 1,
          time_from: timeFrom,
          time_till: timeTill,
          output: ["eventid", "clock", "value", "severity", "objectid"],
          selectRelatedObject: "extend",
          selectHosts: ["hostid", "name"],
          ...(Array.isArray(severitiesValues) && severitiesValues.length
            ? { trigger_severities: severitiesValues }
            : {}),
        },
        id: 13,
      }),
    }).then((res) => this._getResponse(res));
  }

  getHostsIdByNameGroup(authToken, nameHostGroup, server) {
    console.log("nameHostGroup", nameHostGroup, authToken, server);
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "hostgroup.get",
        params: {
          filter: {
            name: nameHostGroup,
          },
          selectHosts: ["hostid", "name", "description"],
        },
        id: 2,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  getTemplates(authToken, server) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "template.get",
        params: {
          output: ["templateid", "name"],
          sortfiled: "name",
        },
        id: 1,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  getHostsByTemplates(authToken, server) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "template.get",
        params: {
          output: ["templateid", "name"],
          sortfiled: "name",
        },
        id: 1,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  getTriggers(authToken, server, hostids) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "trigger.get",
        params: {
          hostids: hostids,
          selectHosts: ["hostid", "name", "description"],
          sortfield: "priority",
          expandExpression: true,
          sortorder: "DESC",
          min_severity: 3,
          output: [
            "triggerid",
            "expression",
            "description",
            "comments",
            "priority",
            "status",
          ],
        },
        id: 3,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  getAllHostsByService(authToken, server, nameTag, valueTag) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "host.get",
        params: {
          output: ["hostid", "host", "name", "description"],
          selectTags: "extend",
          selectInterfaces: ["interfaceid", "ip"],
          evaltype: 0,
          tags: [
            {
              tag: `${nameTag}`,
              value: valueTag,
            },
          ],
        },
        id: 2,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  getHostMacros(authToken, server, hostIds = []) {
    if (!Array.isArray(hostIds) || hostIds.length === 0) {
      return Promise.resolve({ result: [] });
    }

    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "usermacro.get",
        params: {
          hostids: hostIds,
          output: ["hostmacroid", "hostid", "macro", "value"],
          sortfield: "macro",
        },
        id: 20002,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  getItemByHosts(authToken, server, hosts) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "item.get",
        params: {
          output: "extend",
          hostids: hosts,
          search: {
            key_: "wtis",
          },
          selectHosts: ["hostid", "name", "description"],
        },
        id: 2,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  async getHostsByName(authToken, server, hostName) {
    const name = String(hostName ?? "").trim();

    if (!name) {
      return { result: [] };
    }

    const result = await this.rpc({
      server,
      auth: authToken,
      method: "host.get",
      params: {
        output: ["hostid", "host", "name"],
        search: {
          name,
          host: name,
        },
        searchByAny: true,
        searchWildcardsEnabled: true,
        sortfield: "name",
      },
      id: 21001,
      timeoutMs: 20000,
    });

    return { result: result || [] };
  }

  async getItemsByHosts(authToken, server, hostIds = []) {
    const ids = Array.isArray(hostIds) ? hostIds.filter(Boolean) : [hostIds].filter(Boolean);

    if (ids.length === 0) {
      return { result: [] };
    }

    const result = await this.rpc({
      server,
      auth: authToken,
      method: "item.get",
      params: {
        output: ["itemid", "hostid", "name", "key_", "url", "query_fields"],
        hostids: ids,
        selectHosts: ["hostid", "host", "name"],
        sortfield: "name",
      },
      id: 21002,
      timeoutMs: 30000,
    });

    return { result: result || [] };
  }

  getAllTriggersByHost(authToken, server, hostIds) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "trigger.get",
        params: {
          output: [
            "triggerid",
            "expression",
            "description",
            "comments",
            "priority",
            "status",
          ],
          selectHosts: ["hostid", "name", "description"],
          selectTags: "extend",
          sortfield: "priority",
          sortorder: "DESC",
          hostids: hostIds,
          expandExpression: true,
          expandDescription: true,
        },
        id: 3,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  getAllTriggersByHostAlert(authToken, server, hostIds, timeFrom, timeTill) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "trigger.get",
        params: {
          output: [
            "triggerid",
            "expression",
            "description",
            "comments",
            "priority",
            "status",
            "lastchange",
          ],
          selectHosts: ["hostid", "name", "description"],
          selectTags: "extend",
          sortfield: "priority",
          sortorder: "DESC",
          hostids: hostIds,
          time_from: timeFrom,
          time_till: timeTill,
        },
        id: 3,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  async getEventCountsAll(
    authToken,
    server,
    timeFrom,
    timeTill,
    severitiesValues = [],
    opts = {},
  ) {
    if (!Array.isArray(severitiesValues) || severitiesValues.length === 0)
      return {};
    const start = Number(timeFrom);
    const end = Number(timeTill);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end)
      return {};

    const {
      onProgress,
      windowDays = 14,
      timeoutMs = 20000,
      pauseMs = 120,
      includeSuppressedMM = false,
    } = opts;

    const severities = [...new Set(severitiesValues.map((v) => String(v)))];

    const WINDOW = Number(windowDays) * 24 * 60 * 60;
    const windows = [];
    for (let t = start; t < end; t += WINDOW) {
      const next = Math.min(t + WINDOW, end);
      const isLast = next === end;
      windows.push([t, isLast ? next : next - 1]);
    }

    const totals = Object.fromEntries(severities.map((s) => [s, 0]));
    const totalWindows = windows.length;

    for (let w = 0; w < windows.length; w++) {
      const [tf, tt] = windows[w];

      const batch = await Promise.all(
        severities.map(async (sev, i) => {
          const base = {
            source: 0,
            object: 0,
            value: 1,
            time_from: tf,
            time_till: tt,
            severities: [Number(sev)],
            symptom: false,
            countOutput: true,
          };
          const params = includeSuppressedMM
            ? base
            : { ...base, suppressed: false };
          const cnt = await this.rpc({
            server,
            auth: authToken,
            method: "event.get",
            params,
            id: 8000 + w * 40 + i,
            timeoutMs,
          })
            .then((r) => Number(r) || 0)
            .catch(() => 0);
          return [sev, cnt];
        }),
      );

      for (const [sev, cnt] of batch) {
        totals[sev] = (totals[sev] || 0) + (cnt || 0);
      }

      if (typeof onProgress === "function") onProgress(w + 1, totalWindows);
      if (pauseMs > 0 && w < windows.length - 1) {
        await new Promise((r) => setTimeout(r, pauseMs));
      }
    }

    return totals;
  }

  async getEventCountsAllByDay(
    authToken,
    server,
    timeFrom,
    timeTill,
    severitiesValues = [],
    opts = {},
  ) {
    if (!Array.isArray(severitiesValues) || severitiesValues.length === 0)
      return [];

    const start = Number(timeFrom);
    const end = Number(timeTill);
    const daySec = 24 * 60 * 60;

    const {
      concurrency = 3,
      timeoutMs = 20000,
      pauseMs = 80,
      onProgress,
      includeSuppressedMM = true,
    } = opts;

    const days = [];
    for (let t = start; t < end; t += daySec) {
      const next = Math.min(t + daySec, end);
      const isLast = next === end;
      days.push([t, isLast ? next : next - 1]);
    }

    const queue = [...days];
    const results = [];
    let done = 0;

    const worker = async () => {
      while (queue.length) {
        const [tf, tt] = queue.shift();

        const batch = await Promise.all(
          severitiesValues.map(async (sev, i) => {
            const base = {
              source: 0,
              object: 0,
              value: 1,
              time_from: tf,
              time_till: tt,
              severities: [Number(sev)],
              symptom: false,
              countOutput: true,
            };
            const params = includeSuppressedMM
              ? base
              : { ...base, suppressed: false };
            const cnt = await this.rpc({
              server,
              auth: authToken,
              method: "event.get",
              params,
              id: 9000 + tf + i,
              timeoutMs,
            })
              .then((r) => Number(r) || 0)
              .catch(() => 0);
            return [String(sev), cnt];
          }),
        );

        results.push({
          time_from: tf,
          time_till: tt,
          counts: Object.fromEntries(batch),
        });

        done += 1;
        if (typeof onProgress === "function") onProgress(done, days.length);
        await new Promise((r) => setTimeout(r, pauseMs));
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    results.sort((a, b) => a.time_from - b.time_from);
    return results;
  }

  async getEventsAudit(
    authToken,
    server,
    {
      timeFrom,
      timeTill,
      severitiesValues = [],
      includeSuppressedMM = false,
      includeSymptoms = false,
      timeoutMs = 20000,
      limit = 10000,
    },
  ) {
    const params = {
      source: 0,
      object: 0,
      value: 1,
      time_from: Number(timeFrom),
      time_till: Number(timeTill),
      symptom: !!includeSymptoms ? true : false,
      countOutput: false,
      output: [
        "eventid",
        "clock",
        "severity",
        "name",
        "suppressed",
        "r_eventid",
      ],
      selectRelatedObject: "extend",
      selectHosts: ["hostid", "name"],
      sortfield: "clock",
      sortorder: "ASC",
      limit,
    };

    if (Array.isArray(severitiesValues) && severitiesValues.length) {
      params.severities = severitiesValues.map(Number);
    }

    if (!includeSuppressedMM) {
      params.suppressed = false;
    }

    return this.rpc({
      server,
      auth: authToken,
      method: "event.get",
      params,
      id: 12001,
      timeoutMs,
    });
  }

  async getEventCountsAllByMonth(
    authToken,
    server,
    timeFrom,
    timeTill,
    severitiesValues = [],
    opts = {},
  ) {
    if (!Array.isArray(severitiesValues) || severitiesValues.length === 0)
      return [];

    const {
      concurrency = 2,
      timeoutMs = 20000,
      pauseMs = 120,
      onProgress,
      includeSuppressedMM = true,
    } = opts;

    const start = Number(timeFrom);
    const end = Number(timeTill);

    const monthStartUTC = (ts) => {
      const d = new Date(ts * 1000);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) / 1000;
    };

    const addMonthUTC = (ts) => {
      const d = new Date(ts * 1000);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000;
    };

    let cur = monthStartUTC(start);
    const months = [];

    while (cur < end) {
      const next = addMonthUTC(cur);
      const from = Math.max(cur, start);
      const tillRaw = Math.min(next, end);
      const isLast = tillRaw === end;
      const till = isLast ? tillRaw : tillRaw - 1;
      months.push([from, till, cur]);
      cur = next;
    }

    const queue = [...months];
    const results = [];
    let done = 0;

    const worker = async () => {
      while (queue.length) {
        const [tf, tt, labelStart] = queue.shift();

        const batch = await Promise.all(
          severitiesValues.map(async (sev, i) => {
            const base = {
              source: 0,
              object: 0,
              value: 1,
              time_from: tf,
              time_till: tt,
              severities: [Number(sev)],
              symptom: false,
              countOutput: true,
            };
            const params = includeSuppressedMM
              ? base
              : { ...base, suppressed: false };
            const cnt = await this.rpc({
              server,
              auth: authToken,
              method: "event.get",
              params,
              id: 9500 + labelStart + i,
              timeoutMs,
            })
              .then((r) => Number(r) || 0)
              .catch(() => 0);
            return [String(sev), cnt];
          }),
        );

        results.push({
          time_from: tf,
          time_till: tt,
          counts: Object.fromEntries(batch),
        });

        done += 1;
        if (typeof onProgress === "function") onProgress(done, months.length);
        await new Promise((r) => setTimeout(r, pauseMs));
      }
    };

    await Promise.all(
      Array.from(
        { length: Math.max(1, Math.min(concurrency, months.length)) },
        () => worker(),
      ),
    );

    results.sort((a, b) => a.time_from - b.time_from);
    return results;
  }

  getEventTag(
    authToken,
    server,
    hostIds,
    timeFrom,
    timeTill,
    severitiesValues,
  ) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "event.get",
        params: {
          source: 0,
          object: 0,
          hostids: hostIds,
          output: "extend",
          severities: severitiesValues,
          value: 1,
          time_from: timeFrom,
          time_till: timeTill,
          selectHosts: ["hostid", "name", "description"],
          selectRelatedObject: [
            "triggerid",
            "description",
            "comments",
            "priority",
          ],
        },
        id: 3,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  getTagsWithService(authToken, server) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "host.get",
        params: {
          output: ["hostid", "name"],
          selectTags: "extend",
        },
        id: 1,
      }),
    })
      .then((res) => res.json())
      .then((data) => {
        const serviceTags = [];
        data.result.forEach((host) => {
          if (host.tags) {
            host.tags.forEach((tag) => {
              if (tag.tag === "service") {
                serviceTags.push(tag.value);
              }
            });
          }
        });
        return serviceTags;
      })
      .catch((err) => console.error("Ошибка запроса:", err));
  }

  getGroups(authToken, server) {
    return fetch(`${server}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        method: "hostgroup.get",
        params: {
          output: "extend",
        },
        id: 1,
      }),
    })
      .then((res) => this._getResponse(res))
      .catch(console.log);
  }

  // ===== ПОИСК ХОСТОВ ПО DESCRIPTION (подстрока) =====
  async searchHostsByDescription(authToken, server, searchText, opts = {}) {
    const { limit = 5000 } = opts;

    if (!searchText || !String(searchText).trim()) {
      return { result: [] };
    }

    // Zabbix API: host.get умеет search по description
    // searchWildcardsEnabled позволяет использовать * ? если нужно
    const result = await this.rpc({
      server,
      auth: authToken,
      method: "host.get",
      params: {
        output: ["hostid", "host", "name", "description", "status"],
        selectInterfaces: ["interfaceid", "ip"],
        search: {
          description: String(searchText).trim(),
        },
        searchByAny: true,
        searchWildcardsEnabled: true,
        // только включённые хосты, если нужно:
        // filter: { status: 0 },
        limit,
      },
      id: 45001,
      timeoutMs: 20000,
    });

    return { result: result || [] };
  }

  // Поиск триггеров по UI-полю Description (это trigger.comments)
  async searchTriggersByComments(authToken, server, searchText, opts = {}) {
    const {
      limit = 2000, // разумный дефолт
      startSearch = 0, // для пагинации
      includeHosts = true,
      includeTags = false, // теги обычно не нужны и утяжеляют
      onlyEnabled = false, // при желании
      timeoutMs = 20000,
    } = opts;

    const raw = String(searchText ?? "").trim();
    if (!raw) return { result: [] };

    // Если пользователь сам не указал wildcard — делаем contains: *text*
    const hasWildcard = raw.includes("*") || raw.includes("?");
    const pattern = hasWildcard ? raw : `*${raw}*`;

    const params = {
      output: ["triggerid", "description", "comments", "priority", "status"],
      search: { comments: pattern },
      searchByAny: true,
      searchWildcardsEnabled: true,
      expandDescription: true,
      sortfield: "priority",
      sortorder: "DESC",
      limit,
      // пагинация: offset
      startSearch,
      ...(onlyEnabled ? { filter: { status: 0 } } : {}),
      ...(includeHosts ? { selectHosts: ["hostid", "name"] } : {}),
      ...(includeTags ? { selectTags: "extend" } : {}),
    };

    const result = await this.rpc({
      server,
      auth: authToken,
      method: "trigger.get",
      params,
      id: 46011 + startSearch,
      timeoutMs,
    });

    return { result: result || [] };
  }

  // ===== ОБНОВИТЬ DESCRIPTION У ХОСТА =====
  async updateHostDescription(authToken, server, hostid, description) {
    if (!hostid) throw new Error("hostid is required");

    const result = await this.rpc({
      server,
      auth: authToken,
      method: "host.update",
      params: {
        hostid: String(hostid),
        description: String(description ?? ""),
      },
      id: 45002,
      timeoutMs: 20000,
    });

    return result;
  }

  // Обновление UI-поля Description (это trigger.comments)
  async updateTriggerComments(authToken, server, triggerid, comments) {
    if (!triggerid) throw new Error("triggerid is required");

    return this.rpc({
      server,
      auth: authToken,
      method: "trigger.update",
      params: {
        triggerid: String(triggerid),
        comments: String(comments ?? ""),
      },
      id: 46012,
      timeoutMs: 20000,
    });
  }

  async getHostTrendsForPeriod(authToken, server, hostId, timeFrom, timeTill) {
    const from = Number(timeFrom);
    const till = Number(timeTill);
    if (!Number.isFinite(from) || !Number.isFinite(till) || from >= till) {
      throw new Error("Неверный диапазон времени");
    }

    const items = await this.rpc({
      server,
      auth: authToken,
      method: "item.get",
      params: {
        hostids: [hostId],
        output: ["itemid", "name", "key_", "value_type", "units"],
        sortfield: "name",
      },
      id: 30001,
      timeoutMs: 20000,
    });

    const numericItems = (items || []).filter((it) => {
      const vt = String(it.value_type);
      return vt === "0" || vt === "3";
    });

    if (!numericItems.length) {
      return { items: [], trendsByItemId: {} };
    }

    const itemIds = numericItems.map((i) => i.itemid);
    const chunkSize = 100;
    const allTrends = [];

    for (let i = 0; i < itemIds.length; i += chunkSize) {
      const slice = itemIds.slice(i, i + chunkSize);
      try {
        const part = await this.rpc({
          server,
          auth: authToken,
          method: "trend.get",
          params: {
            output: [
              "itemid",
              "clock",
              "num",
              "value_min",
              "value_avg",
              "value_max",
            ],
            itemids: slice,
            time_from: from,
            time_till: till,
            sortfield: "clock",
            sortorder: "ASC",
          },
          id: 30002 + i,
          timeoutMs: 20000,
        });

        if (Array.isArray(part)) {
          allTrends.push(...part);
        }
      } catch (e) {
        console.error("Ошибка trend.get для чанка", e);
      }
    }

    const trendsByItemId = {};
    for (const t of allTrends) {
      if (!t?.itemid) continue;
      if (!trendsByItemId[t.itemid]) trendsByItemId[t.itemid] = [];
      trendsByItemId[t.itemid].push(t);
    }

    return { items: numericItems, trendsByItemId };
  }

  async getHostItems(authToken, server, hostId, opts = {}) {
    if (!hostId) {
      throw new Error("hostId is required");
    }

    const { timeoutMs = 20000 } = opts;

    const items = await this.rpc({
      server,
      auth: authToken,
      method: "item.get",
      params: {
        hostids: [hostId],
        output: [
          "itemid",
          "name",
          "key_",
          "value_type",
          "description",
          "units",
          "delay",
          "status",
          "type",
          "valuemapid",
        ],
        sortfield: "name",
      },
      id: 30051,
      timeoutMs,
    });

    return Array.isArray(items) ? items : [];
  }

  async getItemTrendsForPeriod(
    authToken,
    server,
    items,
    timeFrom,
    timeTill,
    opts = {},
  ) {
    const from = Number(timeFrom);
    const till = Number(timeTill);

    if (!Number.isFinite(from) || !Number.isFinite(till) || from >= till) {
      throw new Error("Неверный диапазон времени");
    }

    const { timeoutMs = 20000, chunkSize = 100 } = opts;
    const safeItems = Array.isArray(items) ? items : [];
    const numericItems = safeItems.filter((it) => {
      const vt = String(it?.value_type);
      return (vt === "0" || vt === "3") && it?.itemid;
    });

    if (!numericItems.length) {
      return { items: [], trendsByItemId: {} };
    }

    const itemIds = numericItems.map((item) => item.itemid);
    const allTrends = [];

    for (let i = 0; i < itemIds.length; i += chunkSize) {
      const slice = itemIds.slice(i, i + chunkSize);

      try {
        const part = await this.rpc({
          server,
          auth: authToken,
          method: "trend.get",
          params: {
            output: [
              "itemid",
              "clock",
              "num",
              "value_min",
              "value_avg",
              "value_max",
            ],
            itemids: slice,
            time_from: from,
            time_till: till,
            sortfield: "clock",
            sortorder: "ASC",
          },
          id: 30052 + i,
          timeoutMs,
        });

        if (Array.isArray(part)) {
          allTrends.push(...part);
        }
      } catch (e) {
        console.error("Ошибка trend.get для чанка", e);
      }
    }

    const trendsByItemId = {};
    for (const trend of allTrends) {
      if (!trend?.itemid) continue;
      if (!trendsByItemId[trend.itemid]) {
        trendsByItemId[trend.itemid] = [];
      }
      trendsByItemId[trend.itemid].push(trend);
    }

    return {
      items: numericItems,
      trendsByItemId,
    };
  }

  async getItemsHistoryForPeriod(
    authToken,
    server,
    items,
    timeFrom,
    timeTill,
    opts = {},
  ) {
    const from = Number(timeFrom);
    const till = Number(timeTill);

    if (!Number.isFinite(from) || !Number.isFinite(till) || from >= till) {
      throw new Error("Неверный диапазон времени");
    }

    const {
      concurrency = 3,
      limitPerItem = 100000,
      timeoutMs = 20000,
    } = opts;

    const safeItems = Array.isArray(items) ? items.filter((item) => item?.itemid) : [];
    if (!safeItems.length) {
      return { items: [], historyByItemId: {} };
    }

    const queue = [...safeItems];
    const historyByItemId = {};
    let idx = 0;

    const worker = async () => {
      while (queue.length) {
        const item = queue.shift();
        const itemid = item?.itemid;
        if (!itemid) continue;

        const historyType = this._valueTypeToHistoryType(item.value_type);

        try {
          const history = await this.rpc({
            server,
            auth: authToken,
            method: "history.get",
            params: {
              output: "extend",
              itemids: [itemid],
              time_from: from,
              time_till: till,
              history: historyType,
              sortfield: "clock",
              sortorder: "ASC",
              limit: limitPerItem,
            },
            id: 30080 + idx++,
            timeoutMs,
          });

          historyByItemId[itemid] = Array.isArray(history) ? history : [];
        } catch (e) {
          console.error("Ошибка history.get для item", itemid, e);
          historyByItemId[itemid] = [];
        }
      }
    };

    const workers = [];
    const workerCount = Math.max(1, Math.min(concurrency, safeItems.length));
    for (let i = 0; i < workerCount; i += 1) {
      workers.push(worker());
    }
    await Promise.all(workers);

    return {
      items: safeItems,
      historyByItemId,
    };
  }

  _valueTypeToHistoryType(vt) {
    const n = Number(vt);
    if (n === 0) return 0;
    if (n === 1) return 1;
    if (n === 2) return 2;
    if (n === 3) return 3;
    if (n === 4) return 4;
    return 0;
  }

  async getHostItemsHistoryFull(
    authToken,
    server,
    hostId,
    timeFrom,
    timeTill,
    opts = {},
  ) {
    const from = Number(timeFrom);
    const till = Number(timeTill);

    if (!Number.isFinite(from) || !Number.isFinite(till) || from >= till) {
      throw new Error("Неверный диапазон времени");
    }

    const { concurrency = 3, limitPerItem = 100000, timeoutMs = 20000 } = opts;

    const items = await this.rpc({
      server,
      auth: authToken,
      method: "item.get",
      params: {
        hostids: [hostId],
        output: [
          "itemid",
          "name",
          "key_",
          "value_type",
          "description",
          "units",
          "delay",
          "status",
          "type",
          "valuemapid",
        ],
        selectApplications: ["applicationid", "name"],
        selectTags: "extend",
        selectValueMap: "extend",
        sortfield: "name",
      },
      id: 31001,
      timeoutMs,
    });

    if (!Array.isArray(items) || items.length === 0) {
      return { items: [], historyByItemId: {} };
    }

    const queue = [...items];
    const historyByItemId = {};
    let idx = 0;

    const worker = async () => {
      while (queue.length) {
        const item = queue.shift();
        const itemid = item.itemid;
        if (!itemid) continue;

        const historyType = this._valueTypeToHistoryType(item.value_type);

        try {
          const history = await this.rpc({
            server,
            auth: authToken,
            method: "history.get",
            params: {
              output: "extend",
              itemids: [itemid],
              time_from: from,
              time_till: till,
              history: historyType,
              sortfield: "clock",
              sortorder: "ASC",
              limit: limitPerItem,
            },
            id: 32000 + idx++,
            timeoutMs,
          });

          if (Array.isArray(history) && history.length > 0) {
            historyByItemId[itemid] = history;
          } else {
            historyByItemId[itemid] = [];
          }
        } catch (e) {
          console.error("Ошибка history.get для item", itemid, e);
          historyByItemId[itemid] = [];
        }
      }
    };

    const workers = [];
    const workerCount = Math.max(1, Math.min(concurrency, items.length));
    for (let i = 0; i < workerCount; i++) {
      workers.push(worker());
    }
    await Promise.all(workers);

    return { items, historyByItemId };
  }
}

export const api = new Api({
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
  },
});
