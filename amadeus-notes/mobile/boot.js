// Standalone boot for the mobile shell: mounts the real plugin page through the
// fake slot registry and follows the system light/dark preference.
(function () {
  var React = window.React;
  var ReactDOM = window.ReactDOM;

  function applyColorScheme() {
    try {
      var mq = window.matchMedia("(prefers-color-scheme: dark)");
      var apply = function () {
        if (mq.matches) document.body.setAttribute("data-ds-dark-theme", "");
        else document.body.removeAttribute("data-ds-dark-theme");
      };
      apply();
      if (mq.addEventListener) mq.addEventListener("change", apply);
      else if (mq.addListener) mq.addListener(apply);
    } catch (e) { /* stay light */ }
  }

  function fail(message) {
    var host = document.getElementById("app");
    if (host) host.innerHTML = "";
    var box = document.createElement("div");
    box.id = "boot-error";
    box.textContent = message;
    if (host) host.appendChild(box);
  }

  function start() {
    applyColorScheme();
    if (window.__loaderError) {
      fail("Не удалось загрузить приложение: " + window.__loaderError);
      return;
    }
    var mod = window.__captured;
    if (!mod || typeof mod.apply !== "function") {
      fail("Не удалось загрузить приложение. Обновите страницу.");
      return;
    }
    var registered = [];
    try {
      mod.apply({
        slots: {
          inject: function (_name, fn) { fn(); },
          register: function (meta, component) {
            registered.push({ meta: meta, component: component });
            return function () {};
          }
        }
      });
    } catch (e) {
      fail("Ошибка запуска: " + ((e && e.message) || e));
      return;
    }
    var main = registered.filter(function (r) { return r.meta && r.meta.name === "main"; })[0];
    if (!main) {
      fail("Не найден экран плагина.");
      return;
    }
    var host = document.getElementById("app");
    host.innerHTML = "";
    ReactDOM.createRoot(host).render(React.createElement(main.component));
  }

  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    navigator.serviceWorker.register("/sw.js").catch(function () {});
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
