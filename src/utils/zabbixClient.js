export class ZabbixClient {
  constructor(options = {}) {
    this._baseUrl = options.baseUrl || "";
    this._headers = options.headers || { "Content-Type": "application/json" };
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
}
