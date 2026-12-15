export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/auth") {
      const state = crypto.randomUUID();
      const redirect = new URL("https://github.com/login/oauth/authorize");
      redirect.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
      redirect.searchParams.set("redirect_uri", url.origin + "/callback");
      redirect.searchParams.set("scope", "repo");
      redirect.searchParams.set("state", state);

      return new Response(null, {
        status: 302,
        headers: {
          Location: redirect.toString(),
          "Cache-Control": "no-store",
          "Set-Cookie": "pfes_oauth_state=" + state + "; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600"
        }
      });
    }

    if (url.pathname === "/callback") {
      const code = url.searchParams.get("code");
      const returnedState = url.searchParams.get("state");
      const cookieState = (request.headers.get("cookie") || "")
        .split(";")
        .map(v => v.trim())
        .find(v => v.startsWith("pfes_oauth_state="))
        ?.split("=")[1];

      if (!returnedState || !cookieState || returnedState !== cookieState) {
        return new Response("Solicitud OAuth no válida. Vuelve a iniciar sesión.", { status: 400 });
      }
      if (!code) {
        return new Response("Falta el código de autorización.", { status: 400 });
      }

      const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: { accept: "application/json", "content-type": "application/json" },
        body: JSON.stringify({
          client_id: env.GITHUB_CLIENT_ID,
          client_secret: env.GITHUB_CLIENT_SECRET,
          code
        })
      });
      const tokenData = await tokenResponse.json();

      if (!tokenData.access_token) {
        return new Response("No se pudo completar la autenticación con GitHub.", { status: 401 });
      }

      const userResponse = await fetch("https://api.github.com/user", {
        headers: {
          authorization: "Bearer " + tokenData.access_token,
          "user-agent": "PFES-Decap-CMS",
          accept: "application/vnd.github+json"
        }
      });
      const user = await userResponse.json();
      const allowed = (env.ALLOWED_USERS || "")
        .split(",")
        .map(x => x.trim().toLowerCase())
        .filter(Boolean);

      if (!user.login || !allowed.includes(user.login.toLowerCase())) {
        return new Response("<h1>Acceso no autorizado</h1><p>Tu cuenta de GitHub no está autorizada.</p>", {
          status: 403,
          headers: { "content-type": "text/html; charset=utf-8" }
        });
      }

      const content = JSON.stringify({
        token: tokenData.access_token,
        provider: "github"
      });

      const html = `<!doctype html>
<html><body><script>
(function () {
  if (!window.opener) {
    document.body.textContent = "No se encontró la ventana del panel. Cierra esta ventana e inténtalo de nuevo.";
    return;
  }
  const allowedOrigin = "https://pfes-civoria.github.io";
  function receiveMessage(event) {
    if (event.origin !== allowedOrigin) return;
    window.removeEventListener("message", receiveMessage, false);
    window.opener.postMessage(
      "authorization:github:success:" + ${JSON.stringify(content)},
      event.origin
    );
    window.close();
  }
  window.addEventListener("message", receiveMessage, false);
  window.opener.postMessage("authorizing:github", allowedOrigin);
})();
</script>Autenticación completada. Puedes cerrar esta ventana si no se cierra automáticamente.</body></html>`;

      return new Response(html, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "cache-control": "no-store",
          "set-cookie": "pfes_oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0"
        }
      });
    }

    return new Response("PFES OAuth bridge activo");
  }
};