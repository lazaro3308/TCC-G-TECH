const test = require("node:test");
const assert = require("node:assert/strict");
const { getRequestToken, isMobileClient } = require("../utils/mobile-auth");

function request(headers = {}, cookies = {}) {
  return {
    cookies,
    get(name) {
      return headers[name.toLowerCase()];
    },
  };
}

test("lê token Bearer com formato JWT", () => {
  const token = "header.payload.signature";
  assert.equal(getRequestToken(request({ authorization: `Bearer ${token}` })), token);
});

test("mantém compatibilidade com cookie da sessão web", () => {
  assert.equal(
    getRequestToken(request({}, { gtech_session: "web-cookie-token" })),
    "web-cookie-token",
  );
});

test("prioriza Authorization e rejeita Bearer inválido sem fallback para cookie", () => {
  assert.equal(
    getRequestToken(request(
      { authorization: "Bearer token-malformado" },
      { gtech_session: "cookie-que-nao-deve-ser-usado" },
    )),
    null,
  );
});

test("rejeita esquemas e valores Authorization inesperados", () => {
  assert.equal(getRequestToken(request({ authorization: "Basic abc.def.ghi" })), null);
  assert.equal(getRequestToken(request({ authorization: "Bearer abc.def" })), null);
  assert.equal(getRequestToken(request({ authorization: "Bearer abc.def.ghi extra" })), null);
});

test("só identifica cliente móvel pelo cabeçalho específico", () => {
  assert.equal(isMobileClient(request({ "x-client-type": "mobile" })), true);
  assert.equal(isMobileClient(request({ "x-client-type": "web" })), false);
  assert.equal(isMobileClient(request()), false);
});
