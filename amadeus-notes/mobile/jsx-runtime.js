// Minimal react/jsx-runtime for the standalone mobile shell: the plugin bundle is
// compiled with the automatic JSX runtime and expects the DSH shell to provide it,
// so here it is mapped onto the React UMD global.
(function () {
  var React = window.React;

  function build(type, props, key) {
    var p = {};
    if (props) {
      for (var name in props) {
        if (Object.prototype.hasOwnProperty.call(props, name) && name !== "children") p[name] = props[name];
      }
    }
    if (key !== undefined) p.key = key;
    var kids = props ? props.children : undefined;
    if (kids === undefined) return React.createElement(type, p);
    if (Array.isArray(kids)) {
      var args = [type, p].concat(kids);
      return React.createElement.apply(React, args);
    }
    return React.createElement(type, p, kids);
  }

  window.__jsxRuntime = { Fragment: React.Fragment, jsx: build, jsxs: build, jsxDEV: build };
})();
