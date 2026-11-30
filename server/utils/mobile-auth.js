function getRequestToken(req) {
  const authorization = req.get("authorization");

  // Se Authorization foi enviado, ele tem precedência. Um Bearer inválido
  // não deve cair silenciosamente para um cookie eventualmente presente.
  if (authorization !== undefined && authorization !== null) {
    if (typeof authorization !== "string") return null;
    const match = authorization.match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i);
    return match ? match[1] : null;
  }

  return typeof req.cookies?.gtech_session === "string"
    ? req.cookies.gtech_session
    : null;
}

function isMobileClient(req) {
  return req.get("x-client-type") === "mobile";
}

module.exports = { getRequestToken, isMobileClient };
