// ModuleLoader shim for the mobile shell: the plugin bundle (lib/client.js) calls
// window.__ModuleLoader__.load({ id, factory(require) }) and expects the DSH shell
// to hand it react / react-dom / jsx-runtime. Here those come from the UMD globals
// loaded just before this file.
(function () {
  var React = window.React;
  var ReactDOM = window.ReactDOM;

  window.__ModuleLoader__ = {
    load: function (mod) {
      try {
        window.__captured = mod.factory(function (id) {
          if (id === "react") return React;
          if (id === "react-dom") return ReactDOM;
          if (id === "react-dom/client") return { createRoot: ReactDOM.createRoot, hydrateRoot: ReactDOM.hydrateRoot };
          if (id === "react/jsx-runtime") return window.__jsxRuntime;
          throw new Error("unknown external module: " + id);
        });
      } catch (e) {
        window.__loaderError = (e && e.message) || String(e);
      }
    }
  };
})();
