/* ldrs ring - MIT - https://github.com/GriffinJohnston/ldrs - registers <l-ring> */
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
defs["elements/ring.js"] = function (__require) {
var t = __require("lib/LdrsBaseElement.js");var e=":host{align-items:center;display:inline-flex;flex-shrink:0;height:var(--uib-size);justify-content:center;width:var(--uib-size)}:host([hidden]){display:none}.container{animation:rotate var(--uib-speed) linear infinite;height:var(--uib-size);overflow:visible;transform-origin:center;width:var(--uib-size);will-change:transform}.car{stroke:var(--uib-color);stroke-dasharray:1,200;stroke-dashoffset:0;stroke-linecap:round;animation:stretch calc(var(--uib-speed)*.75) ease-in-out infinite;will-change:stroke-dasharray,stroke-dashoffset}.car,.track{fill:none;transition:stroke .5s ease}.track{stroke:var(--uib-color);opacity:var(--uib-bg-opacity)}@keyframes rotate{to{transform:rotate(1turn)}}@keyframes stretch{0%{stroke-dasharray:0,150;stroke-dashoffset:0}50%{stroke-dasharray:75,150;stroke-dashoffset:-25}to{stroke-dashoffset:-99}}";class s extends t{_attributes=["size","color","speed","stroke","bg-opacity"];size;color;speed;stroke;"bg-opacity";static get observedAttributes(){return["size","color","stroke","speed","bg-opacity"]}constructor(){super(),this.storePropsToUpgrade(this._attributes),this.reflect(this._attributes)}connectedCallback(){this.upgradeStoredProps(),this.applyDefaultProps({size:40,color:"black",stroke:5,speed:2,"bg-opacity":0});const t=parseInt(this.size),s=parseInt(this.stroke),i=t/2,r=Math.max(0,t/2-s/2);this.template.innerHTML=`\n      <svg\n        class="container"\n        viewBox="0 0 ${this.size} ${this.size}"\n        height="${this.size}"\n        width="${this.size}"\n      >\n        <circle \n          class="track"\n          cx="${i}" \n          cy="${i}" \n          r="${r}" \n          pathlength="100" \n          stroke-width="${this.stroke}px" \n          fill="none" \n        />\n        <circle \n          class="car"\n          cx="${i}" \n          cy="${i}" \n          r="${r}" \n          pathlength="100" \n          stroke-width="${this.stroke}px" \n          fill="none" \n        />\n      </svg>\n      <style>\n        :host{\n          --uib-size: ${this.size}px;\n          --uib-color: ${this.color};\n          --uib-speed: ${this.speed}s;\n          --uib-bg-opacity: ${this["bg-opacity"]};\n        }\n        ${e}\n      </style>\n    `,this.shadow.replaceChildren(this.template.content.cloneNode(!0))}attributeChangedCallback(){const t=this.shadow.querySelector("style"),s=this.shadow.querySelector("svg"),i=this.shadow.querySelectorAll("circle");if(!t)return;const r=parseInt(this.size),o=parseInt(this.stroke),n=String(r/2),a=String(Math.max(0,r/2-o/2));s.setAttribute("height",this.stroke),s.setAttribute("width",this.stroke),s.setAttribute("viewBox",`0 0 ${r} ${r}`),i.forEach((t=>{t.setAttribute("cx",n),t.setAttribute("cy",n),t.setAttribute("r",a),t.setAttribute("stroke-width",this.stroke)})),t.innerHTML=`\n      :host{\n        --uib-size: ${r}px;\n        --uib-color: ${this.color};\n        --uib-speed: ${this.speed}s;\n        --uib-bg-opacity: ${this["bg-opacity"]};\n      }\n      ${e}\n    `}}var i={register:(t="l-ring")=>{customElements.get(t)||customElements.define(t,class extends s{})},element:s};


return i;
};
defs["lib/LdrsBaseElement.js"] = function (__require) {
class t extends HTMLElement{_propsToUpgrade={};shadow;template;defaultProps;isAttached=!1;constructor(){super(),this.shadow=this.attachShadow({mode:"open"}),this.template=document.createElement("template")}storePropsToUpgrade(t){t.forEach((t=>{this.hasOwnProperty(t)&&void 0!==this[t]&&(this._propsToUpgrade[t]=this[t],delete this[t])}))}upgradeStoredProps(){Object.entries(this._propsToUpgrade).forEach((([t,e])=>{this.setAttribute(t,e)}))}reflect(t){t.forEach((t=>{Object.defineProperty(this,t,{set(e){"string,number".includes(typeof e)?this.setAttribute(t,e.toString()):this.removeAttribute(t)},get(){return this.getAttribute(t)}})}))}applyDefaultProps(t){this.defaultProps=t,Object.entries(t).forEach((([t,e])=>{this[t]=this[t]||e.toString()}))}}


return t;
};
defs["lib/scaleD.js"] = function (__require) {
function t(t,e){return e.replace(/([-A-y])/g,",$1").split(",").filter((t=>""!==t)).map((e=>{const r=e.match(/(\d+\.?\d*)/g)?.[0],a=parseFloat(r)*t;return e.replace(r,a.toString())})).join(" ")}


return t;
};
	__require("elements/ring.js").register();
})();
