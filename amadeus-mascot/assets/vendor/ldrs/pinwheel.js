/* ldrs pinwheel - MIT - https://github.com/GriffinJohnston/ldrs - registers <l-pinwheel> */
(() => {
	var defs = {};
	var cache = {};
	function __resolve(dir, rel) {
		if (rel.charAt(0) !== ".") return rel;
		var parts = (dir + "/" + rel).split("/");
		var out = [];
		for (var i = 0; i < parts.length; i++) {
			var part = parts[i];
			if (!part || part === ".") continue;
			if (part === "..") out.pop();
			else out.push(part);
		}
		return out.join("/");
	}
	function __require(id) {
		if (id in cache) return cache[id];
		var dir = id.slice(0, id.lastIndexOf("/"));
		cache[id] = defs[id](function (rel) { return __require(__resolve(dir, rel)); });
		return cache[id];
	}
defs["elements/pinwheel.js"] = function (__require) {
var e = __require("lib/LdrsBaseElement.js");var i=":host{align-items:center;display:inline-flex;flex-shrink:0;height:var(--uib-size);justify-content:center;width:var(--uib-size)}:host([hidden]){display:none}.container{align-items:center;display:flex;height:var(--uib-size);justify-content:center;position:relative;width:var(--uib-size)}.line{animation:rotate var(--uib-speed) ease-in-out infinite;background-color:var(--uib-color);border-radius:calc(var(--uib-stroke)/2);height:var(--uib-stroke);left:0;position:absolute;top:calc(50% - var(--uib-stroke)/2);transition:background-color .3s ease;width:100%}.line:first-child,.line:nth-child(2){animation-delay:calc(var(--uib-speed)*-.375)}.line:nth-child(2){opacity:.8}.line:nth-child(3){animation-delay:calc(var(--uib-speed)*-.3);opacity:.6}.line:nth-child(4){animation-delay:calc(var(--uib-speed)*-.225);opacity:.4}.line:nth-child(5){animation-delay:calc(var(--uib-speed)*-.15);opacity:.2}.line:nth-child(6){animation-delay:calc(var(--uib-speed)*-.075);opacity:.1}@keyframes rotate{0%{transform:rotate(0deg)}to{transform:rotate(180deg)}}";class t extends e{_attributes=["size","color","speed","stroke"];size;color;speed;stroke;static get observedAttributes(){return["size","color","speed","stroke"]}constructor(){super(),this.storePropsToUpgrade(this._attributes),this.reflect(this._attributes)}connectedCallback(){this.upgradeStoredProps(),this.applyDefaultProps({size:35,color:"black",speed:.9,stroke:3.5}),this.template.innerHTML=`\n      <div class="container">\n        <div class="line"></div>\n        <div class="line"></div>\n        <div class="line"></div>\n        <div class="line"></div>\n        <div class="line"></div>\n        <div class="line"></div>\n      </div>\n      <style>\n        :host{\n          --uib-size: ${this.size}px;\n          --uib-color: ${this.color};\n          --uib-speed: ${this.speed}s;\n          --uib-stroke: ${this.stroke}px;\n        }\n        ${i}\n      </style>\n    `,this.shadow.replaceChildren(this.template.content.cloneNode(!0))}attributeChangedCallback(){const e=this.shadow.querySelector("style");e&&(e.innerHTML=`\n      :host{\n        --uib-size: ${this.size}px;\n        --uib-color: ${this.color};\n        --uib-speed: ${this.speed}s;\n        --uib-stroke: ${this.stroke}px;\n      }\n      ${i}\n    `)}}var s={register:(e="l-pinwheel")=>{customElements.get(e)||customElements.define(e,class extends t{})},element:t};


return s;
};
defs["lib/LdrsBaseElement.js"] = function (__require) {
class t extends HTMLElement{_propsToUpgrade={};shadow;template;defaultProps;isAttached=!1;constructor(){super(),this.shadow=this.attachShadow({mode:"open"}),this.template=document.createElement("template")}storePropsToUpgrade(t){t.forEach((t=>{this.hasOwnProperty(t)&&void 0!==this[t]&&(this._propsToUpgrade[t]=this[t],delete this[t])}))}upgradeStoredProps(){Object.entries(this._propsToUpgrade).forEach((([t,e])=>{this.setAttribute(t,e)}))}reflect(t){t.forEach((t=>{Object.defineProperty(this,t,{set(e){"string,number".includes(typeof e)?this.setAttribute(t,e.toString()):this.removeAttribute(t)},get(){return this.getAttribute(t)}})}))}applyDefaultProps(t){this.defaultProps=t,Object.entries(t).forEach((([t,e])=>{this[t]=this[t]||e.toString()}))}}


return t;
};
defs["lib/scaleD.js"] = function (__require) {
function t(t,e){return e.replace(/([-A-y])/g,",$1").split(",").filter((t=>""!==t)).map((e=>{const r=e.match(/(\d+\.?\d*)/g)?.[0],a=parseFloat(r)*t;return e.replace(r,a.toString())})).join(" ")}


return t;
};
	__require("elements/pinwheel.js").register();
})();
