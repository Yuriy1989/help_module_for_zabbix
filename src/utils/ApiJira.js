import {
  JIRA_BASE_URL,
  JIRA_DEFAULT_JQL,
  JIRA_PROXY_URL,
  JIRA_REQUIRED_FIELD_NAMES,
} from "./constants";

export const JIRA_MONITOR_STORAGE_KEY = "jira-incidents-monitor-config";
export const JIRA_QUEUE_PATH = "/projects/INC/queues/custom/92";

export const defaultJiraMonitorConfig = {
  jiraUrl: JIRA_BASE_URL,
  proxyUrl: JIRA_PROXY_URL,
  username: "",
  password: "",
  jql: JIRA_DEFAULT_JQL,
  useProxy: true,
  autoRefresh: true,
};

const normalizeFieldName = (value) =>
  String(value || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

const encodeToBase64 = (value) => {
  const utf8Bytes = new TextEncoder().encode(value);
  let binary = "";
  utf8Bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  return window.btoa(binary);
};

export const buildJiraBasicAuthHeader = (username, password) =>
  `Basic ${encodeToBase64(`${username}:${password}`)}`;

const normalizeDisplayValue = (value) => {
  if (value === null || value === undefined) {
    return { text: "Не заполнено", filled: false };
  }

  if (typeof value === "string") {
    const trimmed = value.trim();
    return {
      text: trimmed || "Не заполнено",
      filled: trimmed.length > 0,
    };
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return { text: String(value), filled: true };
  }

  if (Array.isArray(value)) {
    const items = value
      .map((item) => normalizeDisplayValue(item))
      .filter((item) => item.filled)
      .map((item) => item.text);

    return {
      text: items.length > 0 ? items.join(", ") : "Не заполнено",
      filled: items.length > 0,
    };
  }

  if (typeof value === "object") {
    if (typeof value.name === "string" && value.name.trim()) {
      return { text: value.name.trim(), filled: true };
    }

    if (typeof value.value === "string" && value.value.trim()) {
      return { text: value.value.trim(), filled: true };
    }

    if (typeof value.displayName === "string" && value.displayName.trim()) {
      return { text: value.displayName.trim(), filled: true };
    }

    if (typeof value.key === "string" && value.key.trim()) {
      return { text: value.key.trim(), filled: true };
    }

    if (Array.isArray(value.content)) {
      return normalizeDisplayValue(value.content);
    }

    const nestedValues = Object.values(value)
      .map((item) => normalizeDisplayValue(item))
      .filter((item) => item.filled)
      .map((item) => item.text);

    return {
      text: nestedValues.length > 0 ? nestedValues.join(", ") : "Не заполнено",
      filled: nestedValues.length > 0,
    };
  }

  return { text: String(value), filled: true };
};

class JiraApi {
  async _fetchWithTimeout(resource, options, timeout = 15000) {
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
        throw new Error("Время ожидания Jira API истекло");
      }
      throw error;
    }
  }

  async _getResponse(res) {
    if (res.ok) {
      return res.json().catch(() =>
        Promise.reject(new Error("Некорректный формат ответа Jira"))
      );
    }

    let details = "";
    try {
      const payload = await res.json();
      details =
        payload?.errorMessages?.join(", ") ||
        (payload?.errors ? JSON.stringify(payload.errors) : payload?.message) ||
        "";
    } catch {
      details = "";
    }

    throw new Error(
      details
        ? `Ошибка Jira: ${res.status} ${res.statusText}. ${details}`
        : `Ошибка Jira: ${res.status} ${res.statusText}`
    );
  }

  _resolveUrl(baseUrl, path) {
    const rawBaseUrl = (baseUrl || "/").trim();
    const normalizedPath = String(path || "").replace(/^\/+/, "");

    const resolvedBaseUrl =
      typeof rawBaseUrl === "string" && /^https?:\/\//i.test(rawBaseUrl)
        ? rawBaseUrl
        : new URL(rawBaseUrl.replace(/\/?$/, "/"), window.location.origin).toString();

    return new URL(normalizedPath, resolvedBaseUrl);
  }

  async request({
    baseUrl,
    path,
    authHeader,
    method = "GET",
    params,
    body,
    timeoutMs = 15000,
    headers = {},
  }) {
    const url = this._resolveUrl(baseUrl, path);

    if (params && typeof params === "object") {
      Object.entries(params).forEach(([key, value]) => {
        if (value === undefined || value === null || value === "") return;
        url.searchParams.set(key, value);
      });
    }

    const requestHeaders = {
      Accept: "application/json",
      "X-Atlassian-Token": "no-check",
      ...headers,
    };

    if (authHeader) {
      requestHeaders.Authorization = authHeader;
    }

    if (body !== undefined) {
      requestHeaders["Content-Type"] = "application/json";
    }

    const response = await this._fetchWithTimeout(
      url.toString(),
      {
        method,
        headers: requestHeaders,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      timeoutMs
    );

    return this._getResponse(response);
  }

  async getIssues({
    baseUrl,
    authHeader,
    jql,
    startAt = 0,
    maxResults = 100,
    fields = ["*all"],
    timeoutMs = 20000,
  }) {
    return this.request({
      baseUrl,
      path: "/rest/api/2/search",
      authHeader,
      method: "GET",
      timeoutMs,
      params: {
        jql,
        startAt,
        maxResults,
        fields: Array.isArray(fields) ? fields.join(",") : fields,
        expand: "names",
      },
    });
  }
}

export const mapJiraIssuesToMonitorRows = (issuesResponse, jiraBrowserUrl) => {
  const namesMap = issuesResponse?.names || {};
  const normalizedNamesMap = Object.entries(namesMap).reduce(
    (accumulator, [fieldId, fieldName]) => {
      accumulator[normalizeFieldName(fieldName)] = fieldId;
      return accumulator;
    },
    {}
  );

  return (issuesResponse?.issues || []).map((issue) => {
    const checks = JIRA_REQUIRED_FIELD_NAMES.map((fieldName) => {
      const fieldId = normalizedNamesMap[normalizeFieldName(fieldName)];

      if (!fieldId) {
        return {
          fieldName,
          fieldId: null,
          status: "unknown",
          filled: false,
          value: "Поле не найдено в ответе Jira",
        };
      }

      const normalizedValue = normalizeDisplayValue(issue?.fields?.[fieldId]);

      return {
        fieldName,
        fieldId,
        status: normalizedValue.filled ? "filled" : "missing",
        filled: normalizedValue.filled,
        value: normalizedValue.text,
      };
    });

    const missingFields = checks.filter((item) => !item.filled).map((item) => item.fieldName);
    const foundFields = checks.filter((item) => item.status !== "unknown").length;
    const filledFields = checks.filter((item) => item.filled).length;
    const completion = checks.length
      ? Math.round((filledFields / checks.length) * 100)
      : 0;

    return {
      key: issue.key,
      issueKey: issue.key,
      issueUrl: `${jiraBrowserUrl}/browse/${issue.key}`,
      summary: issue?.fields?.summary || "-",
      created: issue?.fields?.created || null,
      updated: issue?.fields?.updated || null,
      status: issue?.fields?.status?.name || "-",
      issueType: issue?.fields?.issuetype?.name || "-",
      priority: issue?.fields?.priority?.name || "-",
      assignee: issue?.fields?.assignee?.displayName || "Не назначен",
      reporter: issue?.fields?.reporter?.displayName || "-",
      fieldChecks: checks,
      missingFields,
      filledFields,
      foundFields,
      completion,
    };
  });
};

export const jiraApi = new JiraApi();
