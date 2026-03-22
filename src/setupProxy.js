const { createProxyMiddleware } = require("http-proxy-middleware");

module.exports = function setupProxy(app) {
  app.use(
    "/jira-api",
    createProxyMiddleware({
      target: "https://jira.vseinstrumenti.ru",
      changeOrigin: true,
      secure: true,
      pathRewrite: {
        "^/jira-api": "",
      },
      onProxyReq(proxyReq) {
        proxyReq.setHeader("X-Requested-With", "XMLHttpRequest");
      },
    })
  );
};
