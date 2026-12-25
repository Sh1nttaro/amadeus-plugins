// Thin fetch helpers for the plugin's same-origin routes.

export function post(url, body) {
  return fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  }).then((r) => r.json()).then((d) => {
    if (!d || d.ok === false) throw new Error((d && d.error) || "Ошибка запроса");
    return d;
  });
}

export function getJson(url) {
  return fetch(url).then((r) => r.json()).then((d) => {
    if (!d || d.ok === false) throw new Error((d && d.error) || "Нет ответа от плагина");
    return d;
  });
}

export function errorText(e) {
  return String((e && e.message) || e);
}
