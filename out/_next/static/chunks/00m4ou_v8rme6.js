(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,58634,a=>{"use strict";var b,c,d=a.i(43476),e=a.i(71645);function f(a,b){(null==b||b>a.length)&&(b=a.length);for(var c=0,d=Array(b);c<b;c++)d[c]=a[c];return d}function g(a,b){var c=Object.keys(a);if(Object.getOwnPropertySymbols){var d=Object.getOwnPropertySymbols(a);b&&(d=d.filter(function(b){return Object.getOwnPropertyDescriptor(a,b).enumerable})),c.push.apply(c,d)}return c}function h(a){for(var b=1;b<arguments.length;b++){var c=null!=arguments[b]?arguments[b]:{};b%2?g(Object(c),!0).forEach(function(b){var d;d=c[b],b in a?Object.defineProperty(a,b,{value:d,enumerable:!0,configurable:!0,writable:!0}):a[b]=d}):Object.getOwnPropertyDescriptors?Object.defineProperties(a,Object.getOwnPropertyDescriptors(c)):g(Object(c)).forEach(function(b){Object.defineProperty(a,b,Object.getOwnPropertyDescriptor(c,b))})}return a}function i(a){return function b(){for(var c=this,d=arguments.length,e=Array(d),f=0;f<d;f++)e[f]=arguments[f];return e.length>=a.length?a.apply(this,e):function(){for(var a=arguments.length,d=Array(a),f=0;f<a;f++)d[f]=arguments[f];return b.apply(c,[].concat(e,d))}}}function j(a){return({}).toString.call(a).includes("Object")}function k(a){return"function"==typeof a}var l=i(function(a,b){throw Error(a[b]||a.default)})({initialIsRequired:"initial state is required",initialType:"initial state should be an object",initialContent:"initial state shouldn't be an empty object",handlerType:"handler should be an object or a function",handlersType:"all handlers should be a functions",selectorType:"selector should be a function",changeType:"provided value of changes should be an object",changeField:'it seams you want to change a field in the state which is not specified in the "initial" state',default:"an unknown error accured in `state-local` package"}),m=function(a,b){return j(b)||l("changeType"),Object.keys(b).some(function(b){return!Object.prototype.hasOwnProperty.call(a,b)})&&l("changeField"),b},n=function(a){k(a)||l("selectorType")},o=function(a){k(a)||j(a)||l("handlerType"),j(a)&&Object.values(a).some(function(a){return!k(a)})&&l("handlersType")},p=function(a){a||l("initialIsRequired"),j(a)||l("initialType"),Object.keys(a).length||l("initialContent")};function q(a,b){return k(b)?b(a.current):b}function r(a,b){return a.current=h(h({},a.current),b),b}function s(a,b,c){return k(b)?b(a.current):Object.keys(c).forEach(function(c){var d;return null==(d=b[c])?void 0:d.call(b,a.current[c])}),c}var t={configIsRequired:"the configuration object is required",configType:"the configuration object should be an object",default:"an unknown error accured in `@monaco-editor/loader` package",deprecation:"Deprecation warning!\n    You are using deprecated way of configuration.\n\n    Instead of using\n      monaco.config({ urls: { monacoBase: '...' } })\n    use\n      monaco.config({ paths: { vs: '...' } })\n\n    For more please check the link https://github.com/suren-atoyan/monaco-loader#config\n  "},u=(b=function(a,b){throw Error(a[b]||a.default)},function a(){for(var c=this,d=arguments.length,e=Array(d),f=0;f<d;f++)e[f]=arguments[f];return e.length>=b.length?b.apply(this,e):function(){for(var b=arguments.length,d=Array(b),f=0;f<b;f++)d[f]=arguments[f];return a.apply(c,[].concat(e,d))}})(t),v=function(){for(var a=arguments.length,b=Array(a),c=0;c<a;c++)b[c]=arguments[c];return function(a){return b.reduceRight(function(a,b){return b(a)},a)}},w={type:"cancelation",msg:"operation is manually canceled"};function x(a){var b=!1,c=new Promise(function(c,d){a.then(function(a){return b?d(w):c(a)}),a.catch(d)});return c.cancel=function(){return b=!0},c}var y=function(a){if(Array.isArray(a))return a}(c=function(a){var b=arguments.length>1&&void 0!==arguments[1]?arguments[1]:{};p(a),o(b);var c={current:a},d=i(s)(c,b),e=i(r)(c),f=i(m)(a),g=i(q)(c);return[function(){var a=arguments.length>0&&void 0!==arguments[0]?arguments[0]:function(a){return a};return n(a),a(c.current)},function(a){(function(){for(var a=arguments.length,b=Array(a),c=0;c<a;c++)b[c]=arguments[c];return function(a){return b.reduceRight(function(a,b){return b(a)},a)}})(d,e,f,g)(a)}]}({config:{paths:{vs:"https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/min/vs"}},isInitialized:!1,resolve:null,reject:null,monaco:null}))||function(a){var b=null==a?null:"u">typeof Symbol&&a[Symbol.iterator]||a["@@iterator"];if(null!=b){var c,d,e,f,g=[],h=!0,i=!1;try{e=(b=b.call(a)).next,!1;for(;!(h=(c=e.call(b)).done)&&(g.push(c.value),2!==g.length);h=!0);}catch(a){i=!0,d=a}finally{try{if(!h&&null!=b.return&&(f=b.return(),Object(f)!==f))return}finally{if(i)throw d}}return g}}(c)||function(a){if(a){if("string"==typeof a)return f(a,2);var b=({}).toString.call(a).slice(8,-1);return"Object"===b&&a.constructor&&(b=a.constructor.name),"Map"===b||"Set"===b?Array.from(a):"Arguments"===b||/^(?:Ui|I)nt(?:8|16|32)(?:Clamped)?Array$/.test(b)?f(a,2):void 0}}(c)||function(){throw TypeError("Invalid attempt to destructure non-iterable instance.\nIn order to be iterable, non-array objects must have a [Symbol.iterator]() method.")}(),z=y[0],A=y[1];function B(a){return document.body.appendChild(a)}function C(a){var b,c,d=z(function(a){return{config:a.config,reject:a.reject}}),e=(b="".concat(d.config.paths.vs,"/loader.js"),c=document.createElement("script"),b&&(c.src=b),c);return e.onload=function(){return a()},e.onerror=d.reject,e}function D(){var a=z(function(a){return{config:a.config,resolve:a.resolve,reject:a.reject}}),b=window.require;b.config(a.config),b(["vs/editor/editor.main"],function(b){var c=b.m||b;E(c),a.resolve(c)},function(b){a.reject(b)})}function E(a){z().monaco||A({monaco:a})}var F=new Promise(function(a,b){return A({resolve:a,reject:b})}),G=function(){var a=z(function(a){return{monaco:a.monaco,isInitialized:a.isInitialized,resolve:a.resolve}});if(!a.isInitialized){if(A({isInitialized:!0}),a.monaco)return a.resolve(a.monaco),x(F);if(window.monaco&&window.monaco.editor)return E(window.monaco),a.resolve(window.monaco),x(F);v(B,C)(D)}return x(F)},H={display:"flex",position:"relative",textAlign:"initial"},I={width:"100%"},J={display:"none"},K={display:"flex",height:"100%",width:"100%",justifyContent:"center",alignItems:"center"},L=function({children:a}){return e.default.createElement("div",{style:K},a)},M=(0,e.memo)(function({width:a,height:b,isEditorReady:c,loading:d,_ref:f,className:g,wrapperProps:h}){return e.default.createElement("section",{style:{...H,width:a,height:b},...h},!c&&e.default.createElement(L,null,d),e.default.createElement("div",{ref:f,style:{...I,...!c&&J},className:g}))}),N=function(a){(0,e.useEffect)(a,[])},O=function(a,b,c=!0){let d=(0,e.useRef)(!0);(0,e.useEffect)(d.current||!c?()=>{d.current=!1}:a,b)};function P(){}function Q(a,b,c,d){var e,f,g,h,i,j;return e=a,f=d,e.editor.getModel(R(e,f))||(g=a,h=b,i=c,j=d,g.editor.createModel(h,i,j?R(g,j):void 0))}function R(a,b){return a.Uri.parse(b)}(0,e.memo)(function({original:a,modified:b,language:c,originalLanguage:d,modifiedLanguage:f,originalModelPath:g,modifiedModelPath:h,keepCurrentOriginalModel:i=!1,keepCurrentModifiedModel:j=!1,theme:k="light",loading:l="Loading...",options:m={},height:n="100%",width:o="100%",className:p,wrapperProps:q={},beforeMount:r=P,onMount:s=P}){let[t,u]=(0,e.useState)(!1),[v,w]=(0,e.useState)(!0),x=(0,e.useRef)(null),y=(0,e.useRef)(null),z=(0,e.useRef)(null),A=(0,e.useRef)(s),B=(0,e.useRef)(r),C=(0,e.useRef)(!1);N(()=>{let a=G();return a.then(a=>(y.current=a)&&w(!1)).catch(a=>a?.type!=="cancelation"&&console.error("Monaco initialization: error:",a)),()=>{let b;return x.current?(b=x.current?.getModel(),void(i||b?.original?.dispose(),j||b?.modified?.dispose(),x.current?.dispose())):a.cancel()}}),O(()=>{if(x.current&&y.current){let b=x.current.getOriginalEditor(),e=Q(y.current,a||"",d||c||"text",g||"");e!==b.getModel()&&b.setModel(e)}},[g],t),O(()=>{if(x.current&&y.current){let a=x.current.getModifiedEditor(),d=Q(y.current,b||"",f||c||"text",h||"");d!==a.getModel()&&a.setModel(d)}},[h],t),O(()=>{let a=x.current.getModifiedEditor();a.getOption(y.current.editor.EditorOption.readOnly)?a.setValue(b||""):b!==a.getValue()&&(a.executeEdits("",[{range:a.getModel().getFullModelRange(),text:b||"",forceMoveMarkers:!0}]),a.pushUndoStop())},[b],t),O(()=>{x.current?.getModel()?.original.setValue(a||"")},[a],t),O(()=>{let{original:a,modified:b}=x.current.getModel();y.current.editor.setModelLanguage(a,d||c||"text"),y.current.editor.setModelLanguage(b,f||c||"text")},[c,d,f],t),O(()=>{y.current?.editor.setTheme(k)},[k],t),O(()=>{x.current?.updateOptions(m)},[m],t);let D=(0,e.useCallback)(()=>{if(!y.current)return;B.current(y.current);let e=Q(y.current,a||"",d||c||"text",g||""),i=Q(y.current,b||"",f||c||"text",h||"");x.current?.setModel({original:e,modified:i})},[c,b,f,a,d,g,h]),E=(0,e.useCallback)(()=>{!C.current&&z.current&&(x.current=y.current.editor.createDiffEditor(z.current,{automaticLayout:!0,...m}),D(),y.current?.editor.setTheme(k),u(!0),C.current=!0)},[m,k,D]);return(0,e.useEffect)(()=>{t&&A.current(x.current,y.current)},[t]),(0,e.useEffect)(()=>{v||t||E()},[v,t,E]),e.default.createElement(M,{width:o,height:n,isEditorReady:t,loading:l,_ref:z,className:p,wrapperProps:q})});var S=function(a){let b=(0,e.useRef)();return(0,e.useEffect)(()=>{b.current=a},[a]),b.current},T=new Map,U=(0,e.memo)(function({defaultValue:a,defaultLanguage:b,defaultPath:c,value:d,language:f,path:g,theme:h="light",line:i,loading:j="Loading...",options:k={},overrideServices:l={},saveViewState:m=!0,keepCurrentModel:n=!1,width:o="100%",height:p="100%",className:q,wrapperProps:r={},beforeMount:s=P,onMount:t=P,onChange:u,onValidate:v=P}){let[w,x]=(0,e.useState)(!1),[y,z]=(0,e.useState)(!0),A=(0,e.useRef)(null),B=(0,e.useRef)(null),C=(0,e.useRef)(null),D=(0,e.useRef)(t),E=(0,e.useRef)(s),F=(0,e.useRef)(),H=(0,e.useRef)(d),I=S(g),J=(0,e.useRef)(!1),K=(0,e.useRef)(!1);N(()=>{let a=G();return a.then(a=>(A.current=a)&&z(!1)).catch(a=>a?.type!=="cancelation"&&console.error("Monaco initialization: error:",a)),()=>B.current?void(F.current?.dispose(),n?m&&T.set(g,B.current.saveViewState()):B.current.getModel()?.dispose(),B.current.dispose()):a.cancel()}),O(()=>{let e=Q(A.current,a||d||"",b||f||"",g||c||"");e!==B.current?.getModel()&&(m&&T.set(I,B.current?.saveViewState()),B.current?.setModel(e),m&&B.current?.restoreViewState(T.get(g)))},[g],w),O(()=>{B.current?.updateOptions(k)},[k],w),O(()=>{B.current&&void 0!==d&&(B.current.getOption(A.current.editor.EditorOption.readOnly)?B.current.setValue(d):d!==B.current.getValue()&&(K.current=!0,B.current.executeEdits("",[{range:B.current.getModel().getFullModelRange(),text:d,forceMoveMarkers:!0}]),B.current.pushUndoStop(),K.current=!1))},[d],w),O(()=>{let a=B.current?.getModel();a&&f&&A.current?.editor.setModelLanguage(a,f)},[f],w),O(()=>{void 0!==i&&B.current?.revealLine(i)},[i],w),O(()=>{A.current?.editor.setTheme(h)},[h],w);let L=(0,e.useCallback)(()=>{if(!(!C.current||!A.current)&&!J.current){E.current(A.current);let e=g||c,j=Q(A.current,d||a||"",b||f||"",e||"");B.current=A.current?.editor.create(C.current,{model:j,automaticLayout:!0,...k},l),m&&B.current.restoreViewState(T.get(e)),A.current.editor.setTheme(h),void 0!==i&&B.current.revealLine(i),x(!0),J.current=!0}},[a,b,c,d,f,g,k,l,m,h,i]);return(0,e.useEffect)(()=>{w&&D.current(B.current,A.current)},[w]),(0,e.useEffect)(()=>{y||w||L()},[y,w,L]),H.current=d,(0,e.useEffect)(()=>{w&&u&&(F.current?.dispose(),F.current=B.current?.onDidChangeModelContent(a=>{K.current||u(B.current.getValue(),a)}))},[w,u]),(0,e.useEffect)(()=>{if(w){let a=A.current.editor.onDidChangeMarkers(a=>{let b=B.current.getModel()?.uri;if(b&&a.find(a=>a.path===b.path)){let a=A.current.editor.getModelMarkers({resource:b});v?.(a)}});return()=>{a?.dispose()}}return()=>{}},[w,v]),e.default.createElement(M,{width:o,height:p,isEditorReady:w,loading:j,_ref:C,className:q,wrapperProps:r})});let V=(...a)=>{let b=new Set;for(let c of a)if("string"==typeof c)for(let a of c.split(/\s+/))a&&b.add(a);return[...b].join(" ")},W={xmlns:"http://www.w3.org/2000/svg",width:24,height:24,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-width":2,"stroke-linecap":"round","stroke-linejoin":"round"},X=(0,e.createContext)({}),Y=(0,e.forwardRef)(({color:a,size:b,width:c,height:d,strokeWidth:f,absoluteStrokeWidth:g,nonScalingStroke:h,className:i="",children:j,iconNode:k=[],icon:l={node:k,aliases:[],size:24},...m},n)=>{let{size:o=24,strokeWidth:p=2,absoluteStrokeWidth:q=!1,nonScalingStroke:r=!1,color:s="currentColor",className:t=""}=(0,e.useContext)(X)??{},u=(a=>{if(null==a||"object"!=typeof a)return!1;for(let b in a)if(Object.prototype.hasOwnProperty.call(a,b)&&(b.startsWith("aria-")||"role"===b||"title"===b)&&null!=a[b])return!0;return!1})(m),[v,w,x=[]]=function(a,b={}){return function(a,b={}){let c=b.attributeNames??{},d=a=>c[a]??a,e=a.size??a.width??W.width,f=a.size??a.height??W.height,g=a.aliases?.filter(a=>"string"==typeof a&&""!==a.trim()).map(a=>`lucide-${a}`)??[],h=[...a.name?[`lucide-${a.name}`]:[],...g],i=b.className?.split(" ").filter(Boolean)??[],j=!1===b.includeDefaultClasses?V(...i):V("lucide",...h,...i),k=b.strokeWidth??W["stroke-width"];if(b.absoluteStrokeWidth){let c=Number(k)*Number(a.size??a.width??W.width)/Number(b.size??b.width??W.width);Number.isFinite(c)&&(k=c)}return["svg",{...Object.entries(W).reduce((a,[b,c])=>(a[d(b)]=c,a),{}),..."color"in b&&b.color&&{[d("stroke")]:b.color},..."size"in b&&null!=b.size&&{[d("width")]:b.size,[d("height")]:b.size},..."width"in b&&null!=b.width&&{[d("width")]:b.width},..."height"in b&&null!=b.height&&{[d("height")]:b.height},[d("stroke-width")]:k,...j&&{[d("class")]:j},[d("viewBox")]:`0 0 ${e} ${f}`,...!1===b.hasA11yProp?{[d("aria-hidden")]:"true"}:{},..."attributes"in b&&b.attributes},a.node.map(a=>{let[c,e,f]=a,g=b.nonScalingStroke?{[d("vector-effect")]:"non-scaling-stroke",...e}:e;return f?[c,g,f]:[c,g]})]}(a,{...b,attributeNames:{...b.attributeNames,class:"className","stroke-width":"strokeWidth","stroke-linecap":"strokeLinecap","stroke-linejoin":"strokeLinejoin","vector-effect":"vectorEffect"}})}(l,{color:a??s,width:c??b??o,height:d??b??o,strokeWidth:f??p,absoluteStrokeWidth:g??q,nonScalingStroke:h??r,className:V(t,i),hasA11yProp:u,attributes:m});return(0,e.createElement)(v,{ref:n,...w},[...x.map(([a,b])=>(0,e.createElement)(a,b)),...Array.isArray(j)?j:[j]])});function Z(a,b=[],c=[]){let d,f="string"==typeof a?function(a,b,c=[]){if(null==b)throw Error("[lucide]: iconNode is required when icon name is used");return{name:(a.match(/\d+[xX]\d+|[A-Z]?[a-z]+|[A-Z]|\d+/g)??[]).join("-").toLowerCase(),size:24,node:b,...c.length>0?{aliases:c}:{}}}(a,b,c):a,g=(0,e.forwardRef)(({className:a,...b},c)=>(0,e.createElement)(Y,{ref:c,icon:f,className:a,...b}));return f.name&&(g.displayName=(d=(a=>{let b="",c=!1;for(let d of a){if("-"===d||"_"===d||d<=" "){c=b.length>0;continue}0===b.length?b+=d.toLowerCase():b+=c?d.toUpperCase():d,c=!1}return b})(f.name)).charAt(0).toUpperCase()+d.slice(1)),g}let $={name:"triangle-exclamation-point",size:24,node:[["path",{d:"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3",key:"wmoenq"}],["path",{d:"M12 9v4",key:"juzpu7"}],["path",{d:"M12 17h.01",key:"p32p05"}]],aliases:["alert-triangle","triangle-alert"]};$.node;let _=Z($),aa={name:"circle-check",size:24,node:[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["path",{d:"m16 9-5.5 5.5L8 12",key:"xofnsj"}]],aliases:["check-circle-2"]};aa.node;let ab=Z(aa),ac={name:"chevron-down",size:24,node:[["path",{d:"m6 9 6 6 6-6",key:"qrunsl"}]]};ac.node;let ad=Z(ac),ae={name:"chevron-right",size:24,node:[["path",{d:"m9 18 6-6-6-6",key:"mthhwq"}]]};ae.node;let af=Z(ae),ag={name:"cpu",size:24,node:[["path",{d:"M12 20v2",key:"1lh1kg"}],["path",{d:"M12 2v2",key:"tus03m"}],["path",{d:"M17 20v2",key:"1rnc9c"}],["path",{d:"M17 2v2",key:"11trls"}],["path",{d:"M2 12h2",key:"1t8f8n"}],["path",{d:"M2 17h2",key:"7oei6x"}],["path",{d:"M2 7h2",key:"asdhe0"}],["path",{d:"M20 12h2",key:"1q8mjw"}],["path",{d:"M20 17h2",key:"1fpfkl"}],["path",{d:"M20 7h2",key:"1o8tra"}],["path",{d:"M7 20v2",key:"4gnj0m"}],["path",{d:"M7 2v2",key:"1i4yhu"}],["rect",{x:"4",y:"4",width:"16",height:"16",rx:"2",key:"1vbyd7"}],["rect",{x:"8",y:"8",width:"8",height:"8",rx:"1",key:"z9xiuo"}]]};ag.node;let ah=Z(ag),ai={name:"download",size:24,node:[["path",{d:"M12 15V3",key:"m9g1x1"}],["path",{d:"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4",key:"ih7n3h"}],["path",{d:"m7 10 5 5 5-5",key:"brsn70"}]]};ai.node;let aj=Z(ai),ak={name:"eye",size:24,node:[["path",{d:"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0",key:"1nclc0"}],["circle",{cx:"12",cy:"12",r:"3",key:"1v7zrd"}]]};ak.node;let al=Z(ak),am={name:"file-code-corner",size:24,node:[["path",{d:"M4 12.15V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2h-3.35",key:"1wthlu"}],["path",{d:"M14 2v5a1 1 0 0 0 1 1h5",key:"wfsgrz"}],["path",{d:"m5 16-3 3 3 3",key:"331omg"}],["path",{d:"m9 22 3-3-3-3",key:"lsp7cz"}]],aliases:["file-code-2"]};am.node;let an=Z(am),ao={name:"file-plus-corner",size:24,node:[["path",{d:"M11.35 22H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v5.35",key:"17jvcc"}],["path",{d:"M14 2v5a1 1 0 0 0 1 1h5",key:"wfsgrz"}],["path",{d:"M14 19h6",key:"bvotb8"}],["path",{d:"M17 16v6",key:"18yu1i"}]],aliases:["file-plus-2"]};ao.node;let ap=Z(ao),aq={name:"folder-open",size:24,node:[["path",{d:"m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2",key:"usdka0"}]]};aq.node;let ar=Z(aq),as={name:"folder-tree",size:24,node:[["path",{d:"M20 10a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1h-2.5a1 1 0 0 1-.8-.4l-.9-1.2A1 1 0 0 0 15 3h-2a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1Z",key:"hod4my"}],["path",{d:"M20 21a1 1 0 0 0 1-1v-3a1 1 0 0 0-1-1h-2.9a1 1 0 0 1-.88-.55l-.42-.85a1 1 0 0 0-.92-.6H13a1 1 0 0 0-1 1v5a1 1 0 0 0 1 1Z",key:"w4yl2u"}],["path",{d:"M3 5a2 2 0 0 0 2 2h3",key:"f2jnh7"}],["path",{d:"M3 3v13a2 2 0 0 0 2 2h3",key:"k8epm1"}]]};as.node;let at=Z(as),au={name:"hard-drive",size:24,node:[["path",{d:"M10 16h.01",key:"1bzywj"}],["path",{d:"M2.212 11.577a2 2 0 0 0-.212.896V18a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5.527a2 2 0 0 0-.212-.896L18.55 5.11A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z",key:"18tbho"}],["path",{d:"M21.946 12.013H2.054",key:"zqlbp7"}],["path",{d:"M6 16h.01",key:"1pmjb7"}]]};au.node;let av=Z(au),aw={name:"info",size:24,node:[["circle",{cx:"12",cy:"12",r:"10",key:"1mglay"}],["path",{d:"M12 16v-4",key:"1dtifu"}],["path",{d:"M12 8h.01",key:"e9boi3"}]]};aw.node;let ax=Z(aw),ay={name:"loader-circle",size:24,node:[["path",{d:"M21 12a9 9 0 1 1-6.219-8.56",key:"13zald"}]],aliases:["loader-2"]};ay.node;let az=Z(ay),aA={name:"play",size:24,node:[["path",{d:"M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z",key:"10ikf1"}]]};aA.node;let aB=Z(aA),aC={name:"save",size:24,node:[["path",{d:"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z",key:"1c8476"}],["path",{d:"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7",key:"1ydtos"}],["path",{d:"M7 3v4a1 1 0 0 0 1 1h7",key:"t51u73"}]]};aC.node;let aD=Z(aC),aE={name:"shield-exclamation-point",size:24,node:[["path",{d:"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z",key:"oel41y"}],["path",{d:"M12 8v4",key:"1got3b"}],["path",{d:"M12 16h.01",key:"1drbdi"}]],aliases:["shield-alert"]};aE.node;let aF=Z(aE),aG={name:"square",size:24,node:[["rect",{width:"18",height:"18",x:"3",y:"3",rx:"2",key:"afitv7"}]]};aG.node;let aH=Z(aG),aI={name:"terminal",size:24,node:[["path",{d:"M12 19h8",key:"baeox8"}],["path",{d:"m4 17 6-6-6-6",key:"1yngyt"}]]};aI.node;let aJ=Z(aI),aK={name:"trash",size:24,node:[["path",{d:"M10 11v6",key:"nco0om"}],["path",{d:"M14 11v6",key:"outv1u"}],["path",{d:"M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6",key:"miytrc"}],["path",{d:"M3 6h18",key:"d0wm0j"}],["path",{d:"M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2",key:"e791ji"}]],aliases:["trash-2"]};aK.node;let aL=Z(aK),aM={name:"cloud-upload",size:24,node:[["path",{d:"M12 13v8",key:"1l5pq0"}],["path",{d:"M5 16.75A7 7 0 1 1 15.71 9h1.79a4.5 4.5 0 0 1 1.5 8.742",key:"dxddm1"}],["path",{d:"m9 16 3-3 3 3",key:"1idcnm"}]],aliases:["upload-cloud"]};aM.node;let aN=Z(aM),aO={name:"x",size:24,node:[["path",{d:"M18 6 6 18",key:"1bl5f8"}],["path",{d:"m6 6 12 12",key:"d8bk6v"}]]};aO.node;let aP=Z(aO),aQ=[{id:"javascript",name:"JavaScript",monacoLanguage:"javascript",extensions:[".js",".mjs",".cjs"],tier:"wasm-full",tierLabel:"Full Browser Worker + IntelliSense",runtimeEngine:"Browser V8/JSC Web Worker + Monaco TS/JS Service",approxPayload:"0 MB (Built-in)",canRun:!0,canPreview:!1,limitationSummary:"No Node.js native APIs (fs, child_process, net sockets).",details:"Runs in an isolated Web Worker. Standard ES2024 APIs and fetch() work; Node.js built-ins require a local Node runtime."},{id:"typescript",name:"TypeScript",monacoLanguage:"typescript",extensions:[".ts",".tsx",".jsx"],tier:"wasm-full",tierLabel:"TypeScript 6 Compiler + Worker",runtimeEngine:"TypeScript 6.0.4 Transpiler + Isolated Worker",approxPayload:"~3 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"Transpiles full TS syntax in worker; no native npm C++ addons.",details:"Full type-checking and hover signatures in Monaco plus real TypeScript 6 transpilation on Run."},{id:"python",name:"Python 3.14 (Pyodide)",monacoLanguage:"python",extensions:[".py"],tier:"wasm-full",tierLabel:"Full Wasm Execution (Pyodide)",runtimeEngine:"CPython 3.14 WebAssembly (Pyodide v314.0.7)",approxPayload:"~12 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"No raw TCP/UDP sockets, multiprocessing, or non-Wasm C extensions.",details:"Supports pure-Python packages and Wasm-compiled scientific wheels (NumPy, Pandas, SciPy) via automatic import resolution."},{id:"cpp",name:"C / C++",monacoLanguage:"cpp",extensions:[".c",".cpp",".cc",".h",".hpp"],tier:"wasm-full",tierLabel:"In-Browser C++ Interpreter (JSCPP)",runtimeEngine:"JSCPP 2.0.6 C++ Interpreter Worker",approxPayload:"~0.4 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"Supports standard C/C++ pointers, STL basics, and <iostream>/<cstdio>; no POSIX threads or external OS headers.",details:"Executes C and C++ programs with main() directly in a browser Web Worker without needing a native GCC/Clang install."},{id:"java",name:"Java (OpenJDK Wasm)",monacoLanguage:"java",extensions:[".java"],tier:"wasm-full",tierLabel:"OpenJDK 21 Wasm JVM (CheerpJ 5.0)",runtimeEngine:"CheerpJ 5.0 OpenJDK 21 WebAssembly Runtime",approxPayload:"Streamed chunks (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"First compile/run initializes the OpenJDK Wasm runtime; raw OS sockets and native JNI libraries are sandboxed.",details:"Compiles .java source with OpenJDK javac in WebAssembly and executes public static void main(String[] args)."},{id:"ruby",name:"Ruby 4.0 (CRuby WASI)",monacoLanguage:"ruby",extensions:[".rb"],tier:"wasm-full",tierLabel:"Full CRuby 4.0 WASI Runtime",runtimeEngine:"@ruby/4.0-wasm-wasi 2.10.1",approxPayload:"~18 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"Single-threaded WASI runtime; native C gems and raw sockets are unavailable.",details:"Runs full CRuby 4.0 with standard library support in WebAssembly."},{id:"php",name:"PHP 8.4 (php-wasm)",monacoLanguage:"php",extensions:[".php"],tier:"wasm-full",tierLabel:"Full PHP 8.4 Wasm Runtime",runtimeEngine:"php-wasm (PhpWeb.mjs)",approxPayload:"~6 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"Runs in Wasm memory; cannot open outbound TCP connections to external MySQL/Redis servers.",details:"Executes PHP 8.4 scripts with full standard library and JSON/regex/array functions."},{id:"r",name:"R (WebR)",monacoLanguage:"r",extensions:[".r",".R"],tier:"wasm-full",tierLabel:"Full R Statistical Wasm (WebR)",runtimeEngine:"WebR (R compiled to WebAssembly)",approxPayload:"~16 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"External packages must be compiled for WebR Wasm.",details:"Runs statistical modeling, matrix math, and data transformations in WebAssembly."},{id:"lua",name:"Lua 5.4 (Wasmoon)",monacoLanguage:"lua",extensions:[".lua"],tier:"wasm-full",tierLabel:"Full Lua 5.4 Wasm VM",runtimeEngine:"Wasmoon (Lua 5.4 C VM in Wasm)",approxPayload:"~0.3 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"os.execute and native C dynamic libraries (.so/.dll) are disabled.",details:"Runs official Lua 5.4 compiled to WebAssembly inside a dedicated worker."},{id:"sql",name:"SQL (SQLite 3 Wasm)",monacoLanguage:"sql",extensions:[".sql"],tier:"wasm-full",tierLabel:"Full SQLite 3 Wasm Engine",runtimeEngine:"sql.js 1.17.0 (SQLite WebAssembly)",approxPayload:"~1.5 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"Ephemeral in-memory SQLite database per run; cannot connect to external Postgres/MySQL TCP ports.",details:"Executes DDL, DML, CTEs, window functions, and SELECT queries and renders tabular output."},{id:"wat",name:"WebAssembly Text (.wat)",monacoLanguage:"wat",extensions:[".wat"],tier:"wasm-full",tierLabel:"WABT Assembler + Native Wasm VM",runtimeEngine:"wabt.js + Browser WebAssembly.instantiate",approxPayload:"~0.8 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"Exports main(), _start(), or run() to execute automatically.",details:"Assembles S-expression .wat modules to binary .wasm, validates them, and executes exported functions natively."},{id:"clojure",name:"Clojure / ClojureScript",monacoLanguage:"clojure",extensions:[".clj",".cljs"],tier:"wasm-full",tierLabel:"ClojureScript SCI Interpreter",runtimeEngine:"Scittle 0.8.33 (Small Clojure Interpreter)",approxPayload:"~1.2 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"Evaluates ClojureScript forms via SCI; JVM-specific Java interop is unavailable.",details:"Evaluates Clojure/ClojureScript data structures, macros, and println output in a worker."},{id:"scheme",name:"Scheme / Lisp",monacoLanguage:"scheme",extensions:[".scm",".ss",".lisp"],tier:"wasm-full",tierLabel:"R7RS Scheme Interpreter",runtimeEngine:"BiwaScheme 0.8.3",approxPayload:"~0.4 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"Implements R7RS-small Scheme semantics rather than Common Lisp CLOS.",details:"Supports tail-call optimization, continuations, higher-order functions, and display output."},{id:"prolog",name:"Prolog (ISO Solver)",monacoLanguage:"plaintext",extensions:[".pl",".pro"],tier:"wasm-full",tierLabel:"ISO Prolog Logic Engine",runtimeEngine:"Tau Prolog 0.3.4",approxPayload:"~0.3 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"Include queries on lines starting with `?- goal(X).` to enumerate solutions.",details:"Consults Prolog facts/rules and resolves logical backtracking queries in the browser."},{id:"bash",name:"Bash / POSIX Shell",monacoLanguage:"shell",extensions:[".sh",".bash"],tier:"wasm-full",tierLabel:"Virtual POSIX Shell (just-bash)",runtimeEngine:"just-bash Virtual Shell + In-Memory FS",approxPayload:"~0.5 MB (Lazy-loaded)",canRun:!0,canPreview:!1,limitationSummary:"Runs inside an isolated virtual filesystem; cannot execute host OS binaries or Docker.",details:"Supports pipes, redirections, variables, loops, grep, sed, awk, and jq in-browser."},{id:"html-svg",name:"HTML / SVG",monacoLanguage:"html",extensions:[".html",".htm",".svg"],tier:"preview-only",tierLabel:"Live Sandboxed Preview",runtimeEngine:"Sandboxed Browser Iframe",approxPayload:"0 MB (Built-in)",canRun:!1,canPreview:!0,limitationSummary:"Rendered inside an isolated sandbox iframe without host cookies.",details:"Instant live visual rendering in the Preview tab."},{id:"markdown",name:"Markdown",monacoLanguage:"markdown",extensions:[".md",".mdx"],tier:"preview-only",tierLabel:"Live Document Preview",runtimeEngine:"Client Markdown Viewer",approxPayload:"0 MB (Built-in)",canRun:!1,canPreview:!0,limitationSummary:"Documentation format (non-executable).",details:"Renders formatted documentation in the Preview tab."},{id:"json-yaml-css",name:"JSON / YAML / CSS",monacoLanguage:"json",extensions:[".json",".yaml",".yml",".css",".scss"],tier:"preview-only",tierLabel:"Syntax + Schema Validation",runtimeEngine:"Monaco Language Workers",approxPayload:"0 MB (Built-in)",canRun:!1,canPreview:!1,limitationSummary:"Configuration / stylesheet format (non-executable).",details:"Includes real-time JSON syntax diagnostics and CSS rule validation."},{id:"rust-go",name:"Rust / Go",monacoLanguage:"rust",extensions:[".rs",".go"],tier:"wasm-tooling-only",tierLabel:"Syntax + Disk Edit Only (Compiler Exceeds Browser Tab RAM)",runtimeEngine:"Monaco TextMate Tokenizer",approxPayload:"N/A in browser",canRun:!1,canPreview:!1,limitationSummary:"rustc + Cargo exceed browser Wasm tab memory ceilings (2–4 GB) and require OS filesystem linking.",details:"Edit and save Rust/Go source files directly on your PC; compile natively using cargo or go build."},{id:"native-gpu",name:"Kotlin / C# / CUDA / Swift / Docker",monacoLanguage:"cpp",extensions:[".kt",".cs",".cu",".swift",".dart",".ps1"],tier:"unsupported-browser",tierLabel:"Blocked by Browser Security Sandbox",runtimeEngine:"Syntax Highlighting Only",approxPayload:"Blocked by Browser",canRun:!1,canPreview:!1,limitationSummary:"Browsers block raw GPU CUDA kernels, Docker daemons, .NET/Android SDKs, and host OS drivers.",details:"By design, browser sandboxes prevent web apps from accessing raw GPU compute drivers or spawning host processes."}];function aR(a){let b=a.toLowerCase();if("dockerfile"===b)return aQ[aQ.length-1];let c=b.lastIndexOf("."),d=c>=0?b.slice(c):"",e=aQ.find(a=>a.extensions.includes(d));return e?{...e,monacoLanguage:({".tsx":"typescript",".jsx":"javascript",".yaml":"yaml",".yml":"yaml",".css":"css",".scss":"scss",".svg":"xml",".go":"go",".kt":"kotlin",".cs":"csharp",".ps1":"powershell",".swift":"swift",".dart":"dart",".cu":"cpp",".lisp":"scheme",".ss":"scheme"})[d]||e.monacoLanguage}:{id:"plaintext",name:"Plain Text / Unknown",monacoLanguage:"plaintext",extensions:[d||""],tier:"unsupported-browser",tierLabel:"No Wasm Runtime Registered",runtimeEngine:"Plain Text Buffer",approxPayload:"0 MB",canRun:!1,canPreview:!1,limitationSummary:`No browser runtime is registered for "${d||"this file type"}".`,details:"You can inspect, edit, and save this file directly to your local disk, but in-browser execution is not available."}}function aS(a){let b=Math.max(a.lastIndexOf("/"),a.lastIndexOf("\\")),c=b>=0?a.slice(b+1):a,d=c.lastIndexOf(".");return d>0?c.slice(0,d):c}function aT(a){let b=aS(a).replace(/[^a-zA-Z0-9_$]/g,"");return!b||/^[0-9]/.test(b)?"Main":b.charAt(0).toUpperCase()+b.slice(1)}let aU={html:[{label:"!",detail:"HTML5 Boilerplate (VS Code Emmet)",insertText:`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>$\{1:Document}</title>
</head>
<body>
  $\{0}
</body>
</html>`},{label:"html:5",detail:"HTML5 Boilerplate",insertText:`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>$\{1:Document}</title>
</head>
<body>
  $\{0}
</body>
</html>`},{label:"link:css",detail:"Stylesheet link tag",insertText:'<link rel="stylesheet" href="${1:styles.css}" />'},{label:"script:src",detail:"External script tag",insertText:'<script src="${1:app.js}"></script>'}],xml:[{label:"svg",detail:"SVG Boilerplate",insertText:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 $\{1:200} $\{2:200}">
  $\{0}
</svg>`}],javascript:[{label:"clg",detail:"console.log()",insertText:"console.log(${1});${0}"},{label:"fn",detail:"Function declaration",insertText:`function $\{1:name}($\{2:params}) {
  $\{0}
}`},{label:"afn",detail:"Arrow function",insertText:`const $\{1:name} = ($\{2:params}) => {
  $\{0}
};`},{label:"trycatch",detail:"Try / Catch block",insertText:`try {
  $\{1}
} catch (error) {
  console.error(error);
}`},{label:"rfc",detail:"React Functional Component",insertText:`export default function $\{1:Component}() {
  return (
    <div>
      $\{0}
    </div>
  );
}`},{label:"boilerplate",detail:"JavaScript starter boilerplate",insertText:`function main() {
  console.log("$\{1:Hello from JavaScript!}");
}

main();`}],typescript:[{label:"clg",detail:"console.log()",insertText:"console.log(${1});${0}"},{label:"fn",detail:"Typed function",insertText:`function $\{1:name}($\{2:arg}: $\{3:string}): $\{4:void} {
  $\{0}
}`},{label:"interface",detail:"TypeScript interface",insertText:`interface $\{1:Name} {
  $\{2:id}: $\{3:string};
}`},{label:"rfc",detail:"React TypeScript Component",insertText:`interface $\{1:Component}Props {
  $\{2:title}?: string;
}

export default function $\{1:Component}({ $\{2:title} }: $\{1:Component}Props) {
  return (
    <div>
      $\{0}
    </div>
  );
}`},{label:"boilerplate",detail:"TypeScript starter boilerplate",insertText:`function main(): void {
  console.log("$\{1:Hello from TypeScript!}");
}

main();`}],python:[{label:"ifmain",detail:"Python __main__ entry point",insertText:`def main():
    $\{1:print("Hello from Python!")}


if __name__ == "__main__":
    main()`},{label:"def",detail:"Function definition",insertText:`def $\{1:func_name}($\{2:args}):
    $\{0:pass}`},{label:"class",detail:"Class definition",insertText:`class $\{1:ClassName}:
    def __init__(self, $\{2:value}):
        self.$\{2:value} = $\{2:value}`},{label:"boilerplate",detail:"Python starter boilerplate",insertText:`def main():
    print("$\{1:Hello from Python!}")


if __name__ == "__main__":
    main()`}],cpp:[{label:"cpp",detail:"C++ iostream main boilerplate",insertText:`#include <iostream>

int main() {
    $\{1:std::cout << "Hello from C++!" << std::endl;}
    return 0;
}`},{label:"cmain",detail:"C stdio main boilerplate",insertText:`#include <stdio.h>

int main(void) {
    $\{1:printf("Hello from C!\\n");}
    return 0;
}`},{label:"cout",detail:"std::cout output",insertText:"std::cout << ${1} << std::endl;"},{label:"for",detail:"For loop",insertText:`for (int $\{1:i} = 0; $\{1:i} < $\{2:n}; ++$\{1:i}) {
    $\{0}
}`},{label:"boilerplate",detail:"C++ starter boilerplate",insertText:`#include <iostream>

int main() {
    std::cout << "$\{1:Hello from C++!}" << std::endl;
    return 0;
}`}],java:[{label:"psvm",detail:"public static void main(String[] args)",insertText:`public static void main(String[] args) {
    $\{0}
}`},{label:"sout",detail:"System.out.println()",insertText:"System.out.println(${1});"},{label:"class",detail:"Java class with main()",insertText:`public class $\{1:Main} {
    public static void main(String[] args) {
        System.out.println("$\{2:Hello from Java!}");
    }
}`},{label:"boilerplate",detail:"Java starter boilerplate",insertText:`public class $\{1:Main} {
    public static void main(String[] args) {
        System.out.println("Hello from Java!");
    }
}`}],ruby:[{label:"def",detail:"Ruby method",insertText:`def $\{1:method_name}
  $\{0}
end`},{label:"boilerplate",detail:"Ruby starter boilerplate",insertText:`def main
  puts "$\{1:Hello from Ruby!}"
end

main`}],php:[{label:"php",detail:"PHP starter boilerplate",insertText:`<?php

function main(): void {
    echo "$\{1:Hello from PHP!}\\n";
}

main();`},{label:"boilerplate",detail:"PHP starter boilerplate",insertText:`<?php

echo "$\{1:Hello from PHP!}\\n";`}],r:[{label:"boilerplate",detail:"R starter boilerplate",insertText:`values <- c($\{1:1, 2, 3, 4, 5})
cat("Mean:", mean(values), "\\n")`}],lua:[{label:"fn",detail:"Lua local function",insertText:`local function $\{1:name}($\{2})
  $\{0}
end`},{label:"boilerplate",detail:"Lua starter boilerplate",insertText:`local function main()
  print("$\{1:Hello from Lua!}")
end

main()`}],sql:[{label:"select",detail:"SELECT query",insertText:"SELECT ${1:*} FROM ${2:table_name} WHERE ${3:1 = 1};"},{label:"create",detail:"CREATE TABLE",insertText:`CREATE TABLE $\{1:items} (
  id INTEGER PRIMARY KEY,
  $\{2:name} TEXT NOT NULL
);`},{label:"boilerplate",detail:"SQLite starter boilerplate",insertText:`CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL
);

INSERT INTO items (name) VALUES ('$\{1:Sample}');
SELECT * FROM items;`}],wat:[{label:"module",detail:"WebAssembly Text module",insertText:`(module
  (func (export "main") (result i32)
    i32.const $\{1:42}
  )
)`},{label:"boilerplate",detail:"WAT starter module",insertText:`(module
  (func (export "main") (result i32)
    i32.const 42
  )
)`}],clojure:[{label:"defn",detail:"Clojure function",insertText:`(defn $\{1:fn-name} [$\{2:arg}]
  $\{0})`},{label:"boilerplate",detail:"Clojure starter boilerplate",insertText:`(defn greet [name]
  (str "Hello, " name "!"))

(println (greet "Clojure"))`}],scheme:[{label:"define",detail:"Scheme procedure",insertText:`(define ($\{1:name} $\{2:arg})
  $\{0})`},{label:"boilerplate",detail:"Scheme starter boilerplate",insertText:`(display "Hello from Scheme!")
(newline)`}],shell:[{label:"bash",detail:"Bash shebang + strict mode",insertText:`#!/usr/bin/env bash
set -euo pipefail

$\{0}`},{label:"boilerplate",detail:"Bash starter boilerplate",insertText:`#!/usr/bin/env bash
set -euo pipefail

echo "$\{1:Hello from Bash!}"`}],markdown:[{label:"code",detail:"Fenced code block",insertText:"```${1:ts}\n${0}\n```"},{label:"table",detail:"Markdown table",insertText:`| $\{1:Column 1} | $\{2:Column 2} |
| --- | --- |
| $\{3:Value 1} | $\{4:Value 2} |`}],css:[{label:"reset",detail:"CSS box-sizing reset",insertText:`* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}`},{label:"flex",detail:"Flexbox center container",insertText:`display: flex;
align-items: center;
justify-content: center;`}],scss:[{label:"reset",detail:"SCSS box-sizing reset",insertText:`* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}`}],rust:[{label:"main",detail:"Rust main function",insertText:`fn main() {
    println!("$\{1:Hello, Rust!}");
}`},{label:"boilerplate",detail:"Rust starter boilerplate",insertText:`fn main() {
    println!("Hello, Rust!");
}`}],go:[{label:"main",detail:"Go main package",insertText:`package main

import "fmt"

func main() {
	fmt.Println("$\{1:Hello, Go!}")
}`},{label:"boilerplate",detail:"Go starter boilerplate",insertText:`package main

import "fmt"

func main() {
	fmt.Println("Hello, Go!")
}`}],kotlin:[{label:"main",detail:"Kotlin main function",insertText:`fun main() {
    println("$\{1:Hello, Kotlin!}")
}`}],csharp:[{label:"cw",detail:"Console.WriteLine()",insertText:"Console.WriteLine(${1});"},{label:"main",detail:"C# Program.Main boilerplate",insertText:`using System;

class Program
{
    static void Main(string[] args)
    {
        Console.WriteLine("$\{1:Hello, C#!}");
    }
}`}],swift:[{label:"main",detail:"Swift starter boilerplate",insertText:`import Foundation

print("$\{1:Hello, Swift!}")`}],dart:[{label:"main",detail:"Dart main function",insertText:`void main() {
  print('$\{1:Hello, Dart!}');
}`}],powershell:[{label:"boilerplate",detail:"PowerShell starter boilerplate",insertText:'Write-Output "${1:Hello, PowerShell!}"'}],plaintext:[{label:"prolog",detail:"Prolog fact + query boilerplate",insertText:`greeting('$\{1:Prolog}').

?- greeting(X), write(X), nl.`}]},aV=new WeakSet,aW=new Set(["node_modules",".git",".next","__pycache__",".venv","dist","build"]);async function aX(a,b){let c=[];for await(let d of a.values()){let a=b?`${b}/${d.name}`:d.name;if("directory"===d.kind){if(aW.has(d.name))continue;c.push({id:a,name:d.name,path:a,kind:"directory",dirHandle:d,children:await aX(d,a)})}else c.push({id:a,name:d.name,path:a,kind:"file",fileHandle:d})}return aY(c)}function aY(a){return[...a].sort((a,b)=>a.kind!==b.kind?"directory"===a.kind?-1:1:a.name.localeCompare(b.name))}function aZ(a){let b="Imported Folder",c=[],d=new Map,e=a=>{let b=d.get(a);if(b)return b;let f=a.split("/"),g={id:a,name:f[f.length-1],path:a,kind:"directory",children:[]};return d.set(a,g),1===f.length?c.push(g):e(f.slice(0,-1).join("/")).children.push(g),g};for(let d of a){let a=d.path.split("/").filter(Boolean);a.length>1&&(b=a[0]);let f=a.length>1?a.slice(1):a,g=f.join("/"),h={id:g,name:f[f.length-1],path:g,kind:"file",content:d.content};1===f.length?c.push(h):e(f.slice(0,-1).join("/")).children.push(h)}let f=a=>aY(a.map(a=>"directory"===a.kind&&a.children?{...a,children:f(a.children)}:a));return{rootName:b,tree:f(c)}}async function a$(a){if("string"==typeof a.content)return a.content;if(a.fileHandle){let b=await a.fileHandle.getFile();return await b.text()}return""}async function a_(a,b,c){let d=b.split("/").filter(Boolean);if(0===d.length)return;let e=a;for(let a=0;a<d.length-1;a++)e=await e.getDirectoryHandle(d[a]);let f=d[d.length-1];await e.removeEntry(f,{recursive:c})}function a0(a,b){return a.filter(a=>a.path!==b).map(a=>"directory"===a.kind&&a.children?{...a,children:a0(a.children,b)}:a)}function a1(a){let b=a.lastIndexOf("/");return b>=0?a.slice(0,b):""}function a2(a,b){for(let c of a){if(c.path===b)return c;if("directory"===c.kind&&c.children){let a=a2(c.children,b);if(a)return a}}return null}let a3=null,a4=null;function a5(a){return new Promise((b,c)=>{if(document.querySelector(`script[src="${a}"]`))return void b();let d=document.createElement("script");d.src=a,d.async=!0,d.onload=()=>b(),d.onerror=()=>c(Error(`Failed to load runtime script: ${a}`)),document.head.appendChild(d)})}a.s(["default",0,function(){let[a,b]=(0,e.useState)("explorer"),[c,f]=(0,e.useState)("Demo Workspace (15+ Languages)"),[g,h]=(0,e.useState)(null),[i,j]=(0,e.useState)(()=>[{id:"README.md",name:"README.md",path:"README.md",kind:"file",content:"# Wasm Code Studio — 15+ Languages in Your Browser\n\nEverything runs **100% client-side** in WebAssembly and sandboxed Web Workers:\n- **Open Local Folder**: Click *Open Local PC Folder* in the Explorer sidebar OR **drag & drop any folder** onto this window.\n- **Try Every Language**: Open any sample file in the Explorer and click **Run in Wasm**:\n  - `Main.java` — OpenJDK WebAssembly JVM (CheerpJ 3.0)\n  - `hello.py` — CPython 3.14 WebAssembly (Pyodide)\n  - `main.cpp` — C++ Interpreter (JSCPP)\n  - `script.rb` — CRuby 4.0 WASI\n  - `index.php` — PHP 8.4 Wasm\n  - `stats.R` — Statistical R (WebR)\n  - `game.lua` — Lua 5.4 Wasm VM (Wasmoon)\n  - `analytics.sql` — SQLite 3 Wasm\n  - `add.wat` — WebAssembly Text Format (WABT)\n  - `core.clj` — ClojureScript (Scittle)\n  - `fib.scm` — R7RS Scheme (BiwaScheme)\n  - `logic.pl` — ISO Prolog (Tau Prolog)\n  - `pipeline.sh` — Virtual POSIX Bash (`just-bash`)\n  - `app.ts` — TypeScript 6 + Worker\n"},{id:"Main.java",name:"Main.java",path:"Main.java",kind:"file",content:`import java.util.List;
import java.util.stream.Collectors;

public class Main {
    public static void main(String[] args) {
        System.out.println("Running OpenJDK inside WebAssembly (CheerpJ)!");
        List<Integer> nums = List.of(1, 2, 3, 4, 5, 6);
        List<Integer> squares = nums.stream()
            .filter(n -> n % 2 == 0)
            .map(n -> n * n)
            .collect(Collectors.toList());
        System.out.println("Even squares: " + squares);
    }
}
`},{id:"hello.py",name:"hello.py",path:"hello.py",kind:"file",content:`import sys
import math

print(f"Running CPython {sys.version.split()[0]} inside WebAssembly!")
primes = [n for n in range(2, 50) if all(n % d != 0 for d in range(2, int(math.sqrt(n)) + 1))]
print("Primes under 50:", primes)
`},{id:"main.cpp",name:"main.cpp",path:"main.cpp",kind:"file",content:`#include <iostream>
using namespace std;

int factorial(int n) {
    return (n <= 1) ? 1 : n * factorial(n - 1);
}

int main() {
    cout << "Running C++ inside the browser!" << endl;
    for (int i = 1; i <= 7; i++) {
        cout << i << "! = " << factorial(i) << endl;
    }
    return 0;
}
`},{id:"script.rb",name:"script.rb",path:"script.rb",kind:"file",content:`puts "Running CRuby #{RUBY_VERSION} in WebAssembly WASI!"
words = %w[webassembly browser sandbox ruby]
puts words.map(&:capitalize).join(" -> ")
`},{id:"index.php",name:"index.php",path:"index.php",kind:"file",content:`<?php
echo "Running PHP " . phpversion() . " inside WebAssembly!\\n";
$items = ["wasm", "php", "client-side"];
print_r(array_map('strtoupper', $items));
?>
`},{id:"stats.R",name:"stats.R",path:"stats.R",kind:"file",content:`cat("Running R in WebAssembly (WebR)!\\n")
values <- c(14, 22, 19, 31, 27, 40)
print(summary(values))
cat("Standard Deviation:", sd(values), "\\n")
`},{id:"game.lua",name:"game.lua",path:"game.lua",kind:"file",content:`print("Running " .. _VERSION .. " in Wasmoon Wasm VM!")
local total = 0
for i = 1, 10 do
  total = total + i
end
print("Sum 1..10 =", total)
`},{id:"analytics.sql",name:"analytics.sql",path:"analytics.sql",kind:"file",content:`CREATE TABLE runtimes (
  language TEXT,
  engine TEXT,
  runs_in_browser INTEGER
);

INSERT INTO runtimes VALUES
  ('Python 3.14', 'Pyodide Wasm', 1),
  ('Java (OpenJDK)', 'CheerpJ 3.0 Wasm', 1),
  ('Ruby 4.0', 'CRuby WASI', 1),
  ('SQLite 3', 'sql.js Wasm', 1),
  ('CUDA C++', 'Requires Native GPU Driver', 0);

SELECT language, engine,
       CASE WHEN runs_in_browser = 1 THEN 'Supported' ELSE 'Blocked by Sandbox' END AS status
FROM runtimes;
`},{id:"add.wat",name:"add.wat",path:"add.wat",kind:"file",content:`(module
  (func $add (param i32 i32) (result i32)
    local.get 0
    local.get 1
    i32.add)
  (func (export "main") (result i32)
    i32.const 19
    i32.const 23
    call $add)
)
`},{id:"core.clj",name:"core.clj",path:"core.clj",kind:"file",content:`(defn fib [n]
  (take n (map first (iterate (fn [[a b]] [b (+ a b)]) [0 1]))))

(println "ClojureScript Fibonacci:" (fib 10))
`},{id:"fib.scm",name:"fib.scm",path:"fib.scm",kind:"file",content:`(define (fact n acc)
  (if (<= n 1)
      acc
      (fact (- n 1) (* n acc))))

(display "Scheme 10! = ")
(display (fact 10 1))
(newline)
`},{id:"logic.pl",name:"logic.pl",path:"logic.pl",kind:"file",content:`parent(ada, grace).
parent(grace, linus).
ancestor(X, Y) :- parent(X, Y).
ancestor(X, Y) :- parent(X, Z), ancestor(Z, Y).

?- ancestor(ada, Who).
`},{id:"pipeline.sh",name:"pipeline.sh",path:"pipeline.sh",kind:"file",content:`#!/usr/bin/env bash
echo "Running virtual POSIX Bash shell in browser!"
printf "wasm
rust
python
java
" | sort | awk '{print NR ". " toupper($0)}'
`},{id:"app.ts",name:"app.ts",path:"app.ts",kind:"file",content:`interface RuntimeStat {
  name: string;
  clientOnly: boolean;
}

const stats: RuntimeStat[] = [
  { name: 'TypeScript 6', clientOnly: true },
  { name: 'CheerpJ OpenJDK', clientOnly: true },
];

console.log('Compiled TypeScript output:', stats);
`},{id:"main.rs",name:"main.rs",path:"main.rs",kind:"file",content:`// Notice the warning banner above: Rust can be edited and saved to your PC here,
// while full rustc compilation exceeds browser Wasm tab memory ceilings (2-4 GB).
fn main() {
    println!("Hello from local disk!");
}
`}]),[k,l]=(0,e.useState)({}),[m,n]=(0,e.useState)([]),[o,p]=(0,e.useState)(null),[q,r]=(0,e.useState)(!1),[s,t]=(0,e.useState)(null),[u,v]=(0,e.useState)(null),[w,x]=(0,e.useState)("console"),[y,z]=(0,e.useState)([{level:"system",text:"Wasm Code Studio initialized. 15 executable browser runtimes ready."}]),[A,B]=(0,e.useState)([]),[C,D]=(0,e.useState)(!1),[E,F]=(0,e.useState)(["JS Worker (Built-in)"]),[G,H]=(0,e.useState)("all"),[I,J]=(0,e.useState)(!1),[K,L]=(0,e.useState)(!1),M=(0,e.useRef)(null),N=(0,e.useRef)(null),O=(0,e.useRef)(null),P=(0,e.useRef)(null),Q=(0,e.useRef)(0),R=(0,e.useRef)(null),S=(0,e.useCallback)(a=>{a&&F(b=>b.includes(a)?b:[...b,a])},[]),T=(0,e.useCallback)(async(a,b,c)=>{f(a),h(c),j(b);let d={};for(let a of b)"directory"===a.kind&&(d[a.path]=!0);l(d);let e=function(a){let b=[],c=a=>{for(let d of a)"file"===d.kind?b.push(d):d.children&&c(d.children)};for(let d of(c(a),["readme.md","index.html","index.js","index.ts","main.py","app.py","main.java"])){let a=b.find(a=>a.name.toLowerCase()===d);if(a)return a}return b[0]||null}(b);if(e){let a=await a$(e);n([{node:e,content:a,dirty:!1}]),p(e.path),aR(e.name).canPreview&&x("preview")}else n([]),p(null)},[]);(0,e.useEffect)(()=>{let a=a=>!R.current&&!!a.dataTransfer?.types?.includes("Files"),b=b=>{a(b)&&(b.preventDefault(),Q.current+=1,r(!0))},c=b=>{a(b)&&(b.preventDefault(),b.dataTransfer&&(b.dataTransfer.dropEffect="copy"))},d=b=>{a(b)&&(b.preventDefault(),Q.current=Math.max(0,Q.current-1),0===Q.current&&r(!1))},e=async b=>{if(!a(b)){R.current=null,t(null),v(null);return}b.preventDefault(),Q.current=0,r(!1);let c=b.dataTransfer?.items;if(!c||0===c.length)return;let d=c[0];if("function"==typeof d.getAsFileSystemHandle)try{let a=await d.getAsFileSystemHandle();if(a&&"directory"===a.kind){let b=await aX(a,"");await T(`${a.name} (Local Disk)`,b,a),z(b=>[...b,{level:"system",text:`Mounted dropped folder "${a.name}" with live disk read/write.`}]);return}if(a&&"file"===a.kind){let b={id:a.name,name:a.name,path:a.name,kind:"file",fileHandle:a},c=await a$(b);n(a=>[...a.filter(a=>a.node.path!==b.path),{node:b,content:c,dirty:!1}]),p(b.path);return}}catch{}let e=[],f=async(a,b)=>{if(a.isFile){let c=await new Promise((b,c)=>a.file(b,c));if(c.size<=1048576){let d=await c.text(),f=b?`${b}/${a.name}`:a.name;e.push({path:f,name:a.name,content:d})}}else if(a.isDirectory){if(["node_modules",".git",".next","__pycache__"].includes(a.name))return;let c=a.createReader(),d=await new Promise((a,b)=>c.readEntries(a,b)),e=b?`${b}/${a.name}`:a.name;for(let a of d)await f(a,e)}};for(let a of Array.from(c)){let b=a.webkitGetAsEntry?.();b&&await f(b,"")}if(e.length>0){let{rootName:a,tree:b}=aZ(e);await T(`${a} (Imported Folder)`,b,null),z(b=>[...b,{level:"system",text:`Loaded ${e.length} files from "${a}" into IDE.`}])}};return window.addEventListener("dragenter",b),window.addEventListener("dragover",c),window.addEventListener("dragleave",d),window.addEventListener("drop",e),()=>{window.removeEventListener("dragenter",b),window.removeEventListener("dragover",c),window.removeEventListener("dragleave",d),window.removeEventListener("drop",e)}},[T]),(0,e.useEffect)(()=>{J(window.isSecureContext&&"showDirectoryPicker"in window),L("u">typeof SharedArrayBuffer);let a=i[0];return a&&(n([{node:a,content:a.content||"",dirty:!1}]),p(a.path)),()=>{M.current?.terminate(),N.current?.terminate(),O.current?.terminate()}},[]);let V=(0,e.useMemo)(()=>m.find(a=>a.node.path===o)||null,[m,o]),W=(0,e.useMemo)(()=>V?aR(V.node.name):null,[V]),X=async a=>{if("directory"===a.kind)return void l(b=>({...b,[a.path]:!b[a.path]}));if(m.find(b=>b.node.path===a.path))return void p(a.path);let b=await a$(a);n(c=>[...c,{node:a,content:b,dirty:!1}]),p(a.path),aR(a.name).canPreview&&x("preview")},Y=(0,e.useCallback)(async()=>{if(!V)return;let a=await async function(a,b){if(a.fileHandle){let c=await a.fileHandle.createWritable();return await c.write(b),await c.close(),!0}return a.content=b,!1}(V.node,V.content);n(a=>a.map(a=>a.node.path===V.node.path?{...a,dirty:!1}:a)),z(b=>[...b,{level:"system",text:a?`Saved "${V.node.path}" directly to local PC disk.`:`Saved "${V.node.path}" in browser workspace buffer.`}])},[V]);(0,e.useEffect)(()=>{let a=a=>{(a.ctrlKey||a.metaKey)&&"s"===a.key.toLowerCase()&&(a.preventDefault(),Y())};return window.addEventListener("keydown",a),()=>window.removeEventListener("keydown",a)},[Y]);let Z=async(a,b)=>{b?.stopPropagation();let c="directory"===a.kind,d=g?" from your local PC disk":"",e=c?" and all of its contents":"";if(!window.confirm(`Delete "${a.path}"${e}${d}?`))return;if(g)try{await a_(g,a.path,c)}catch(b){z(c=>[...c,{level:"stderr",text:`Failed to delete "${a.path}" from disk: ${b instanceof Error?b.message:String(b)}`}]);return}let f=function a(b){let c=new Set([b.path]);if("directory"===b.kind&&b.children)for(let d of b.children)for(let b of a(d))c.add(b);return c}(a);j(b=>a0(b,a.path)),n(a=>{let b=a.filter(a=>!f.has(a.node.path));return o&&f.has(o)&&p(b.length>0?b[b.length-1].node.path:null),b}),z(b=>[...b,{level:"system",text:`Deleted "${a.path}"${g?" from local PC disk":" from workspace"}.`}])},$=async(a,b)=>{let c,d=a2(i,a);if(!d||"directory"===d.kind&&(b===a||b.startsWith(`${a}/`))||a1(a)===b)return;let e=b?`${b}/${d.name}`:d.name;if(a2(i,e))return void z(a=>[...a,{level:"warn",text:`Cannot move "${d.name}": "${e}" already exists.`}]);if(g)try{c=await async function(a,b,c){let d=await async function(a,b){let c=a;for(let a of b.split("/").filter(Boolean))c=await c.getDirectoryHandle(a,{create:!0});return c}(a,c),e=c?`${c}/${b.name}`:b.name,f=await async function a(b,c,d){if("file"===b.kind){let a=await c.getFileHandle(b.name,{create:!0}),e=await a.createWritable();if(b.fileHandle){let a=await b.fileHandle.getFile();await e.write(await a.arrayBuffer())}else await e.write(b.content??"");return await e.close(),{...b,id:d,path:d,fileHandle:a}}let e=await c.getDirectoryHandle(b.name,{create:!0}),f=[];for(let c of b.children||[])f.push(await a(c,e,`${d}/${c.name}`));return{...b,id:d,path:d,dirHandle:e,children:aY(f)}}(b,d,e);return await a_(a,b.path,"directory"===b.kind),f}(g,d,b)}catch(b){z(c=>[...c,{level:"stderr",text:`Failed to move "${a}" on disk: ${b instanceof Error?b.message:String(b)}`}]);return}else c=function a(b,c){return"file"===b.kind?{...b,id:c,path:c}:{...b,id:c,path:c,children:b.children?.map(b=>a(b,`${c}/${b.name}`))}}(d,e);let f=(a,b=new Map)=>{if(b.set(a.path,a),"directory"===a.kind&&a.children)for(let c of a.children)f(c,b);return b},h=f(c),k=b=>b===a?e:"directory"===d.kind&&b.startsWith(`${a}/`)?`${e}${b.slice(a.length)}`:null;j(d=>(function a(b,c,d){return c?b.map(b=>"directory"===b.kind&&b.path===c?{...b,children:aY([...b.children||[],d])}:"directory"===b.kind&&b.children&&c.startsWith(`${b.path}/`)?{...b,children:a(b.children,c,d)}:b):aY([...b,d])})(a0(d,a),b,c)),b&&l(a=>({...a,[b]:!0})),n(a=>a.map(a=>{let b=k(a.node.path);if(!b)return a;let c=h.get(b);return c?{...a,node:c}:a})),p(a=>a?k(a)??a:a),z(b=>[...b,{level:"system",text:`Moved "${a}" to "${e}"${g?" on local PC disk":""}.`}])},aa=(a,b=0)=>a.map(a=>{let c="file"===a.kind?aR(a.name):null,e=!!k[a.path],f=c?.tier==="wasm-full"?"bg-emerald-400":c?.tier==="preview-only"?"bg-sky-400":c?.tier==="wasm-tooling-only"?"bg-amber-400":"bg-rose-400",g="directory"===a.kind?a.path:a1(a.path),h=null!==s&&s!==a.path&&u===g&&"directory"===a.kind;return(0,d.jsxs)("div",{children:[(0,d.jsxs)("div",{draggable:!0,onDragStart:b=>{b.stopPropagation(),R.current=a.path,t(a.path),b.dataTransfer.setData("application/x-wasm-studio-node",a.path),b.dataTransfer.effectAllowed="move"},onDragOver:a=>{R.current&&(a.preventDefault(),a.stopPropagation(),a.dataTransfer.dropEffect="move",v(g))},onDrop:a=>{let b=R.current||a.dataTransfer.getData("application/x-wasm-studio-node");b&&(a.preventDefault(),a.stopPropagation(),R.current=null,t(null),v(null),$(b,g))},onDragEnd:()=>{R.current=null,t(null),v(null)},style:{paddingLeft:`${10+12*b}px`},className:`group w-full flex items-center justify-between pr-2 py-1 text-left text-xs hover:bg-[#2a2d2e] ${s===a.path?"opacity-50":""} ${h?"bg-[#094771]/70 ring-1 ring-inset ring-sky-400 text-white":o===a.path?"bg-[#37373d] text-white":"text-[#cccccc]"}`,children:[(0,d.jsxs)("button",{onClick:()=>X(a),className:"flex-1 min-w-0 flex items-center gap-1 text-left truncate",children:["directory"===a.kind?(0,d.jsxs)(d.Fragment,{children:[e?(0,d.jsx)(ad,{className:"w-3.5 h-3.5 text-[#858585] shrink-0"}):(0,d.jsx)(af,{className:"w-3.5 h-3.5 text-[#858585] shrink-0"}),(0,d.jsx)(ar,{className:"w-3.5 h-3.5 text-amber-300 shrink-0"})]}):(0,d.jsx)(an,{className:"w-3.5 h-3.5 text-sky-300 shrink-0 ml-3.5"}),(0,d.jsx)("span",{className:"truncate",children:a.name})]}),(0,d.jsxs)("div",{className:"flex items-center gap-1.5 shrink-0 ml-1",children:[(0,d.jsx)("button",{onClick:b=>Z(a,b),title:`Delete ${a.name}`,"aria-label":`Delete ${a.name}`,className:"opacity-0 group-hover:opacity-100 focus:opacity-100 p-0.5 rounded hover:bg-[#3e3e42] text-[#858585] hover:text-rose-400 transition-opacity",children:(0,d.jsx)(aL,{className:"w-3 h-3"})}),c&&(0,d.jsx)("span",{title:c.tierLabel,className:`w-2 h-2 rounded-full shrink-0 ${f}`})]})]}),"directory"===a.kind&&e&&a.children&&aa(a.children,b+1)]},a.id)}),ac=(0,e.useMemo)(()=>"all"===G?aQ:aQ.filter(a=>a.tier===G),[G]);return(0,d.jsxs)("div",{className:"h-screen w-screen flex flex-col bg-[#1e1e1e] text-[#cccccc] select-none overflow-hidden font-sans relative",children:[q&&(0,d.jsxs)("div",{className:"fixed inset-0 z-50 bg-[#0e639c]/30 backdrop-blur-xs border-2 border-dashed border-sky-400 flex flex-col items-center justify-center pointer-events-none",children:[(0,d.jsx)(aN,{className:"w-12 h-12 text-sky-300 mb-2"}),(0,d.jsx)("p",{className:"text-base font-semibold text-white",children:"Drop folder or file to open inside Wasm Code Studio"}),(0,d.jsx)("p",{className:"text-xs text-sky-200 mt-1",children:"Mounted directly in your browser workspace — zero server uploads"})]}),(0,d.jsx)("input",{ref:a=>{P.current=a,a&&(a.webkitdirectory=!0,a.setAttribute("webkitdirectory",""),a.setAttribute("directory",""))},type:"file",multiple:!0,className:"hidden",onChange:async a=>{let b=a.target.files;if(!b||0===b.length)return;let c=[];for(let a of Array.from(b)){let b=a.webkitRelativePath||a.name;if(b.includes("node_modules/")||b.includes(".git/")||a.size>1048576)continue;let d=await a.text();c.push({path:b,name:a.name,content:d})}let{rootName:d,tree:e}=aZ(c);await T(`${d} (Imported Folder)`,e,null),z(a=>[...a,{level:"system",text:`Imported folder "${d}" (${c.length} files).`}]),a.target.value=""}}),(0,d.jsxs)("header",{className:"h-9 bg-[#323233] border-b border-[#252526] flex items-center justify-between px-3 text-xs",children:[(0,d.jsxs)("div",{className:"flex items-center gap-2",children:[(0,d.jsx)(ah,{className:"w-4 h-4 text-sky-400"}),(0,d.jsx)("span",{className:"font-semibold text-white",children:"Wasm Code Studio"}),(0,d.jsx)("span",{className:"px-1.5 py-0.5 rounded bg-[#252526] text-[11px] text-emerald-400 border border-emerald-500/30",children:"15+ Languages • 100% Client-Side"})]}),(0,d.jsxs)("div",{className:"flex items-center gap-2",children:[V&&(0,d.jsxs)(d.Fragment,{children:[(0,d.jsxs)("button",{onClick:Y,className:"flex items-center gap-1 px-2.5 py-1 rounded bg-[#2d2d30] hover:bg-[#3e3e42] text-white",title:"Save to local disk (Ctrl/Cmd+S)",children:[(0,d.jsx)(aD,{className:"w-3.5 h-3.5 text-sky-400"}),"Save"]}),(0,d.jsx)("button",{onClick:()=>{if(!V)return;let a=new Blob([V.content],{type:"text/plain;charset=utf-8"}),b=URL.createObjectURL(a),c=document.createElement("a");c.href=b,c.download=V.node.name,c.click(),URL.revokeObjectURL(b)},className:"flex items-center gap-1 px-2 py-1 rounded bg-[#2d2d30] hover:bg-[#3e3e42]",title:"Download copy of current file",children:(0,d.jsx)(aj,{className:"w-3.5 h-3.5"})}),(0,d.jsx)("button",{onClick:()=>Z(V.node),className:"flex items-center gap-1 px-2 py-1 rounded bg-[#2d2d30] hover:bg-rose-900/60 hover:text-rose-200",title:"Delete current file","aria-label":"Delete current file",children:(0,d.jsx)(aL,{className:"w-3.5 h-3.5"})})]}),C&&(0,d.jsxs)("button",{onClick:()=>{M.current?.terminate(),M.current=null,N.current?.terminate(),N.current=null,O.current?.terminate(),O.current=null,D(!1),z(a=>[...a,{level:"warn",text:"Execution terminated and sandbox workers reset."}])},className:"flex items-center gap-1 px-2.5 py-1 rounded bg-rose-700 hover:bg-rose-600 text-white font-medium",title:"Terminate active worker",children:[(0,d.jsx)(aH,{className:"w-3 h-3 fill-current"}),"Stop"]}),W?.canRun&&(0,d.jsxs)("button",{onClick:async()=>{if(!V||!W||!W.canRun||C)return;x("console"),B([]),D(!0);let a=V.content,b=W.id;if("python"===b){z([{level:"system",text:`Executing ${V.node.name} in Pyodide Wasm...`}]),N.current||(N.current=new Worker("/workers/python.worker.js",{type:"module"}));let b=N.current;b.onmessage=a=>{"status"===a.data.type?z(b=>[...b,{level:"system",text:a.data.message}]):"result"===a.data.type&&(S(a.data.runtimeLabel),z([...a.data.logs,{level:"system",text:`Python finished in ${a.data.durationMs} ms.`}]),D(!1))},b.postMessage({code:a});return}if("sql"===b){z([{level:"system",text:`Executing ${V.node.name} in SQLite Wasm...`}]),O.current||(O.current=new Worker("/workers/sql.worker.js"));let b=O.current;b.onmessage=a=>{"status"===a.data.type?z(b=>[...b,{level:"system",text:a.data.message}]):"result"===a.data.type&&(S(a.data.runtimeLabel),B(a.data.tables||[]),z([...a.data.logs,{level:"system",text:`SQLite finished in ${a.data.durationMs} ms.`}]),D(!1))},b.postMessage({code:a});return}if("ruby"===b){z([{level:"system",text:`Executing ${V.node.name} in CRuby 4.0 WASI...`}]);try{let b=await async function(a,b){let c=performance.now(),d=[];a3||(b("Downloading CRuby 4.0 WASI runtime (~18 MB)..."),a3=(async()=>{await a5("https://cdn.jsdelivr.net/npm/@ruby/wasm-wasi@2.10.1/dist/browser.umd.js");let a=window["ruby-wasm-wasi"];if(!a?.DefaultRubyVM)throw Error("Failed to initialize Ruby WASI UMD runtime (DefaultRubyVM not found).");let b=await fetch("https://cdn.jsdelivr.net/npm/@ruby/4.0-wasm-wasi@2.10.1/dist/ruby+stdlib.wasm"),c=await WebAssembly.compileStreaming(b),{vm:d}=await a.DefaultRubyVM(c);return d})().catch(a=>{throw a3=null,a}));let e=await a3,f=`
require 'stringio'
$stdout = StringIO.new
$stderr = StringIO.new
begin
  __res = eval(${JSON.stringify(a)})
  out = $stdout.string
  err = $stderr.string
  parts = []
  parts << out.rstrip unless out.empty?
  parts << "STDERR: #{err.rstrip}" unless err.empty?
  parts << "=> #{__res.inspect}"
  parts.join("\\n")
rescue Exception => e
  "ERROR: #{e.full_message(highlight: false)}"
end
`,g=e.eval(f).toString();return d.push({level:g.startsWith("ERROR:")?"stderr":"stdout",text:g}),{runtimeLabel:"Ruby 4.0 WASI",logs:d,durationMs:Math.round(performance.now()-c)}}(a,a=>z(b=>[...b,{level:"system",text:a}]));S(b.runtimeLabel),z([...b.logs,{level:"system",text:`Ruby finished in ${b.durationMs} ms.`}])}catch(a){z([{level:"stderr",text:a instanceof Error?a.message:String(a)}])}finally{D(!1)}return}if("java"===b){z([{level:"system",text:`Compiling & running ${V.node.name} in OpenJDK Wasm...`}]);try{let b=await async function(a,b,c){let d=performance.now(),e=[];a4||(c("Initializing CheerpJ 5.0 OpenJDK 21 Wasm JVM..."),a4=(async()=>{await a5("https://cjrtnc.leaningtech.com/5.0/loader.js");let a=window;await a.cheerpjInit({version:21})})()),await a4;let f=a.match(/public\s+class\s+([A-Za-z0-9_]+)/),g=f?f[1]:b.replace(/\.java$/i,"")||"Main",h=window,i=console.log,j=console.error;console.log=(...a)=>{e.push({level:"stdout",text:a.map(String).join(" ")}),i(...a)},console.error=(...a)=>{e.push({level:"stderr",text:a.map(String).join(" ")}),j(...a)};try{c(`Compiling & executing ${g}.java inside OpenJDK 21 Wasm...`),h.cheerpOSAddStringFile(`/str/${g}.java`,a);let b=await h.cheerpjRunMain("com.sun.tools.javac.Main","","-d","/files/out",`/str/${g}.java`);if(0!==b)e.push({level:"stderr",text:`javac compilation failed with exit status ${b}`});else{let a=await h.cheerpjRunMain(g,"/files/out");e.push({level:"system",text:`JVM exited with status ${a}`})}}finally{console.log=i,console.error=j}return{runtimeLabel:"CheerpJ 5.0 OpenJDK 21 Wasm",logs:e,durationMs:Math.round(performance.now()-d)}}(a,V.node.name,a=>z(b=>[...b,{level:"system",text:a}]));S(b.runtimeLabel),z([...b.logs,{level:"system",text:`Java finished in ${b.durationMs} ms.`}])}catch(a){z([{level:"stderr",text:a instanceof Error?a.message:String(a)}])}finally{D(!1)}return}z([{level:"system",text:`Running ${V.node.name} (${W.name}) in Wasm/Worker sandbox...`}]),M.current||(M.current=new Worker("/workers/universal.worker.js"));let c=M.current;c.onmessage=a=>{"status"===a.data.type?z(b=>[...b,{level:"system",text:a.data.message}]):"result"===a.data.type&&(S(a.data.runtimeLabel),z([...a.data.logs,{level:"system",text:`${W.name} finished in ${a.data.durationMs} ms.`}]),D(!1))},c.onerror=a=>{z([{level:"stderr",text:`Worker error: ${a.message||"Execution failed"}`}]),M.current?.terminate(),M.current=null,D(!1)},c.postMessage({langId:b,code:a})},disabled:C,className:"flex items-center gap-1.5 px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium",children:[C?(0,d.jsx)(az,{className:"w-3.5 h-3.5 animate-spin"}):(0,d.jsx)(aB,{className:"w-3.5 h-3.5 fill-current"}),"Run in Wasm"]})]})]}),(0,d.jsxs)("div",{className:"flex-1 flex min-h-0",children:[(0,d.jsxs)("aside",{className:"w-12 bg-[#333333] border-r border-[#252526] flex flex-col items-center py-2 gap-3",children:[(0,d.jsx)("button",{onClick:()=>b("explorer"),className:`p-2 rounded ${"explorer"===a?"text-white border-l-2 border-sky-400":"text-[#858585] hover:text-white"}`,title:"Local File Explorer",children:(0,d.jsx)(at,{className:"w-5 h-5"})}),(0,d.jsx)("button",{onClick:()=>b("limitations"),className:`p-2 rounded ${"limitations"===a?"text-white border-l-2 border-amber-400":"text-[#858585] hover:text-white"}`,title:"Language Support & Browser Limitations",children:(0,d.jsx)(aF,{className:"w-5 h-5"})})]}),(0,d.jsx)("aside",{className:"w-72 bg-[#252526] border-r border-[#1e1e1e] flex flex-col min-h-0",children:"explorer"===a?(0,d.jsxs)(d.Fragment,{children:[(0,d.jsxs)("div",{className:"p-2.5 border-b border-[#1e1e1e] space-y-2",children:[(0,d.jsxs)("div",{className:"flex items-center justify-between",children:[(0,d.jsx)("span",{className:"text-[11px] font-semibold uppercase tracking-wider text-[#bbbbbb]",children:"Explorer"}),(0,d.jsx)("button",{onClick:async()=>{let a,b=window.prompt("Enter new file name (e.g., Main.java, script.py, app.cpp, query.sql):");if(!b||!b.trim())return;let c=b.trim(),d=function(a){let b=function(a){let b=a.toLowerCase(),c=Math.max(b.lastIndexOf("/"),b.lastIndexOf("\\")),d=c>=0?b.slice(c+1):b;if("dockerfile"===d)return"dockerfile";let e=d.lastIndexOf(".");return e>=0?d.slice(e):""}(a),c=aS(a)||"app";switch(b){case".html":case".htm":return`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${c}</title>
  <style>
    body {
      font-family: system-ui, -apple-system, sans-serif;
      margin: 2rem;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <h1>Hello, ${c}!</h1>
  <p>Edit this HTML file and view it in the Preview tab.</p>
</body>
</html>
`;case".svg":return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="200" height="200">
  <rect width="200" height="200" rx="24" fill="#0f172a" />
  <circle cx="100" cy="100" r="56" fill="#38bdf8" />
  <text x="100" y="106" text-anchor="middle" fill="#0f172a" font-family="sans-serif" font-size="18" font-weight="bold">SVG</text>
</svg>
`;case".js":case".mjs":case".cjs":return`function main() {
  console.log("Hello from JavaScript!");
}

main();
`;case".ts":return`interface Greeting {
  target: string;
  count: number;
}

function greet({ target, count }: Greeting): string {
  return \`Hello, $\{target}! ($\{count})\`;
}

console.log(greet({ target: "TypeScript", count: 1 }));
`;case".tsx":return`import React from 'react';

interface Props {
  title?: string;
}

export default function ${aT(a)}({ title = 'Hello TSX' }: Props) {
  return (
    <main>
      <h1>{title}</h1>
    </main>
  );
}
`;case".jsx":return`import React from 'react';

export default function ${aT(a)}() {
  return (
    <main>
      <h1>Hello JSX</h1>
    </main>
  );
}
`;case".py":return`def main():
    print("Hello from Python!")


if __name__ == "__main__":
    main()
`;case".c":return`#include <stdio.h>

int main(void) {
    printf("Hello from C!\\n");
    return 0;
}
`;case".cpp":case".cc":return`#include <iostream>

int main() {
    std::cout << "Hello from C++!" << std::endl;
    return 0;
}
`;case".h":case".hpp":{let b,c=((b=Math.max(a.lastIndexOf("/"),a.lastIndexOf("\\")))>=0?a.slice(b+1):a).toUpperCase().replace(/[^A-Z0-9]/g,"_")||"HEADER_H";return`#ifndef ${c}
#define ${c}

// Declarations here

#endif // ${c}
`}case".java":{let b=aT(a);return`public class ${b} {
    public static void main(String[] args) {
        System.out.println("Hello from Java!");
    }
}
`}case".rb":return`def main
  puts "Hello from Ruby!"
end

main
`;case".php":return`<?php

function main(): void {
    echo "Hello from PHP!\\n";
}

main();
`;case".r":return`main <- function() {
  values <- c(1, 2, 3, 4, 5)
  cat("Mean:", mean(values), "\\n")
}

main()
`;case".lua":return`local function main()
  print("Hello from Lua!")
end

main()
`;case".sql":return`CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  quantity INTEGER NOT NULL
);

INSERT INTO items (name, quantity) VALUES
  ('Alpha', 10),
  ('Beta', 25);

SELECT * FROM items;
`;case".wat":return`(module
  (func (export "main") (result i32)
    i32.const 42
  )
)
`;case".clj":case".cljs":return`(defn greet [name]
  (str "Hello, " name "!"))

(println (greet "Clojure"))
`;case".scm":case".ss":case".lisp":return`(define (greet name)
  (string-append "Hello, " name "!"))

(display (greet "Scheme"))
(newline)
`;case".pl":case".pro":return`% Facts
greeting('Prolog').

% Query
?- greeting(X), write(X), nl.
`;case".sh":case".bash":return`#!/usr/bin/env bash
set -euo pipefail

echo "Hello from Bash!"
`;case".md":case".mdx":return`# ${c}

Start writing your documentation here.
`;case".json":return`{
  "name": "${c}",
  "version": "1.0.0"
}
`;case".yaml":case".yml":return`name: ${c}
version: 1.0.0
`;case".css":case".scss":return`:root {
  --bg: #0f172a;
  --fg: #f8fafc;
}

* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
}

body {
  background: var(--bg);
  color: var(--fg);
  font-family: system-ui, sans-serif;
}
`;case".rs":return`fn main() {
    println!("Hello, Rust!");
}
`;case".go":return`package main

import "fmt"

func main() {
	fmt.Println("Hello, Go!")
}
`;case".kt":return`fun main() {
    println("Hello, Kotlin!")
}
`;case".cs":return`using System;

class ${aT(a)}
{
    static void Main(string[] args)
    {
        Console.WriteLine("Hello, C#!");
    }
}
`;case".swift":return`import Foundation

func main() {
    print("Hello, Swift!")
}

main()
`;case".dart":return`void main() {
  print('Hello, Dart!');
}
`;case".ps1":return`function Main {
    Write-Output "Hello, PowerShell!"
}

Main
`;case".cu":return`#include <stdio.h>

__global__ void helloKernel() {
    printf("Hello from CUDA thread %d!\\n", threadIdx.x);
}

int main() {
    helloKernel<<<1, 4>>>();
    cudaDeviceSynchronize();
    return 0;
}
`;case"dockerfile":return`FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
CMD ["node", "index.js"]
`;default:return""}}(c);a=g?await async function(a,b,c=""){let d=await a.getFileHandle(b,{create:!0}),e=await d.createWritable();return await e.write(c),await e.close(),{id:b,name:b,path:b,kind:"file",fileHandle:d,content:c}}(g,c,d):{id:c,name:c,path:c,kind:"file",content:d},j(b=>[...b,a]),await X(a)},className:"p-1 rounded hover:bg-[#37373d]",title:"New File",children:(0,d.jsx)(ap,{className:"w-3.5 h-3.5"})})]}),I?(0,d.jsxs)("button",{onClick:async()=>{try{let a=await async function(){let a=window.showDirectoryPicker,b=await a({mode:"readwrite"}),c=await aX(b,"");return{rootName:b.name,rootHandle:b,tree:c}}();await T(`${a.rootName} (Local Disk)`,a.tree,a.rootHandle),z(b=>[...b,{level:"system",text:`Mounted local folder "${a.rootName}" with read/write access.`}])}catch(a){a?.name!=="AbortError"&&(z(b=>[...b,{level:"stderr",text:`Folder mount failed (${a.message}). Using folder picker fallback...`}]),P.current?.click())}},className:"w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium",children:[(0,d.jsx)(av,{className:"w-3.5 h-3.5"}),"Open Local PC Folder"]}):(0,d.jsxs)("div",{className:"space-y-1.5",children:[(0,d.jsxs)("div",{className:"p-2 rounded bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200",children:["Direct disk handles (",(0,d.jsx)("code",{children:"showDirectoryPicker"}),") are disabled in this browser. Select a folder below or drag & drop any folder onto this window."]}),(0,d.jsxs)("button",{onClick:()=>P.current?.click(),className:"w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium",children:[(0,d.jsx)(ar,{className:"w-3.5 h-3.5"}),"Select Local Folder"]})]}),(0,d.jsxs)("div",{className:"text-[11px] text-[#969696] truncate",title:c,children:["Workspace: ",(0,d.jsx)("span",{className:"text-[#cccccc]",children:c})]})]}),(0,d.jsx)("div",{onDragOver:a=>{R.current&&(a.preventDefault(),a.dataTransfer.dropEffect="move",v(""))},onDrop:a=>{let b=R.current||a.dataTransfer.getData("application/x-wasm-studio-node");b&&(a.preventDefault(),R.current=null,t(null),v(null),$(b,""))},className:`flex-1 overflow-y-auto py-1 ${s&&""===u?"ring-1 ring-inset ring-sky-400/70 bg-[#094771]/20":""}`,children:aa(i)}),(0,d.jsxs)("div",{className:"p-2.5 border-t border-[#1e1e1e] text-[11px] text-[#969696] space-y-1",children:[(0,d.jsx)("div",{className:"font-semibold text-[#bbbbbb]",children:"Runtime Indicators"}),(0,d.jsxs)("div",{className:"flex items-center gap-1.5",children:[(0,d.jsx)("span",{className:"w-2 h-2 rounded-full bg-emerald-400"})," Wasm / Worker Executable (15)"]}),(0,d.jsxs)("div",{className:"flex items-center gap-1.5",children:[(0,d.jsx)("span",{className:"w-2 h-2 rounded-full bg-sky-400"})," Live Preview / Validation"]}),(0,d.jsxs)("div",{className:"flex items-center gap-1.5",children:[(0,d.jsx)("span",{className:"w-2 h-2 rounded-full bg-amber-400"})," Syntax Only (Exceeds Tab RAM)"]}),(0,d.jsxs)("div",{className:"flex items-center gap-1.5",children:[(0,d.jsx)("span",{className:"w-2 h-2 rounded-full bg-rose-400"})," Blocked by Browser Sandbox"]})]})]}):(0,d.jsxs)("div",{className:"flex-1 overflow-y-auto p-3 space-y-3 text-xs",children:[(0,d.jsx)("div",{className:"font-semibold uppercase tracking-wider text-[11px] text-amber-300",children:"Client-Side Capability Audit"}),(0,d.jsxs)("div",{className:"p-2.5 rounded bg-[#1e1e1e] border border-[#333333] space-y-1.5 text-[11px]",children:[(0,d.jsxs)("div",{className:"flex items-center justify-between",children:[(0,d.jsx)("span",{children:"Local Disk API:"}),(0,d.jsx)("span",{className:I?"text-emerald-400":"text-amber-400",children:I?"Available (Read/Write)":"Fallback / Drag-Drop"})]}),(0,d.jsxs)("div",{className:"flex items-center justify-between",children:[(0,d.jsx)("span",{children:"SharedArrayBuffer:"}),(0,d.jsx)("span",{className:K?"text-emerald-400":"text-amber-400",children:K?"Isolated (COOP/COEP)":"Single-Threaded"})]}),(0,d.jsxs)("div",{className:"flex items-center justify-between",children:[(0,d.jsx)("span",{children:"Loaded Runtimes:"}),(0,d.jsx)("span",{className:"text-sky-300",children:E.length})]}),(0,d.jsx)("div",{className:"text-[#858585] pt-1",children:"Browser tabs enforce a ~2–4 GB Wasm heap ceiling and block raw TCP/UDP sockets or host processes."})]}),(0,d.jsx)("div",{className:"flex flex-wrap gap-1",children:["all","wasm-full","preview-only","wasm-tooling-only","unsupported-browser"].map(a=>(0,d.jsx)("button",{onClick:()=>H(a),className:`px-2 py-0.5 rounded text-[10px] ${G===a?"bg-sky-600 text-white":"bg-[#333333] text-[#cccccc]"}`,children:"all"===a?"All":a},a))}),(0,d.jsx)("div",{className:"space-y-2",children:ac.map(a=>(0,d.jsxs)("div",{className:"p-2 rounded bg-[#1e1e1e] border border-[#333333] space-y-1",children:[(0,d.jsxs)("div",{className:"flex items-center justify-between",children:[(0,d.jsx)("span",{className:"font-semibold text-white",children:a.name}),(0,d.jsx)("span",{className:"text-[10px] text-[#969696]",children:a.approxPayload})]}),(0,d.jsx)("div",{className:`text-[11px] font-medium ${"wasm-full"===a.tier?"text-emerald-400":"preview-only"===a.tier?"text-sky-400":"wasm-tooling-only"===a.tier?"text-amber-400":"text-rose-400"}`,children:a.tierLabel}),(0,d.jsx)("p",{className:"text-[11px] text-[#a0a0a0] leading-relaxed",children:a.limitationSummary})]},a.id))})]})}),(0,d.jsxs)("main",{className:"flex-1 flex flex-col min-w-0 min-h-0",children:[(0,d.jsx)("div",{className:"h-9 bg-[#252526] flex items-center overflow-x-auto border-b border-[#1e1e1e]",children:m.map(a=>{let b=a.node.path===o;return(0,d.jsxs)("div",{onClick:()=>p(a.node.path),className:`h-full flex items-center gap-2 px-3 text-xs cursor-pointer border-r border-[#1e1e1e] ${b?"bg-[#1e1e1e] text-white border-t-2 border-t-sky-400":"bg-[#2d2d2d] text-[#969696] hover:bg-[#2a2a2a]"}`,children:[(0,d.jsx)("span",{children:a.node.name}),a.dirty&&(0,d.jsx)("span",{className:"w-2 h-2 rounded-full bg-amber-400"}),(0,d.jsx)("button",{onClick:b=>{var c;c=a.node.path,b.stopPropagation(),n(a=>{let b=a.filter(a=>a.node.path!==c);return o===c&&p(b.length>0?b[b.length-1].node.path:null),b})},className:"hover:bg-[#3c3c3c] rounded p-0.5",children:(0,d.jsx)(aP,{className:"w-3 h-3"})})]},a.node.path)})}),W&&("wasm-tooling-only"===W.tier||"unsupported-browser"===W.tier)&&(0,d.jsxs)("div",{className:"bg-amber-950/60 border-b border-amber-500/40 px-4 py-2 flex items-start justify-between gap-3 text-xs",children:[(0,d.jsxs)("div",{className:"flex items-start gap-2",children:[(0,d.jsx)(_,{className:"w-4 h-4 text-amber-400 shrink-0 mt-0.5"}),(0,d.jsxs)("div",{children:[(0,d.jsxs)("span",{className:"font-semibold text-amber-200",children:[W.name," — ",W.tierLabel,":"]})," ",(0,d.jsx)("span",{className:"text-amber-100/90",children:W.limitationSummary}),(0,d.jsx)("div",{className:"text-[11px] text-amber-200/70 mt-0.5",children:W.details})]})]}),(0,d.jsx)("button",{onClick:()=>b("limitations"),className:"shrink-0 px-2 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[11px]",children:"View Matrix"})]}),(0,d.jsx)("div",{className:"flex-1 min-h-0",children:V&&W?(0,d.jsx)(U,{height:"100%",theme:"vs-dark",path:V.node.path,language:W.monacoLanguage,value:V.content,onMount:(a,b)=>{if(!aV.has(b))for(let[a,c]of(aV.add(b),Object.entries(aU)))b.languages.registerCompletionItemProvider(a,{triggerCharacters:["!"],provideCompletionItems(a,d){let e=a.getWordUntilPosition(d),f=a.getValueInRange({startLineNumber:d.lineNumber,startColumn:1,endLineNumber:d.lineNumber,endColumn:d.column}).endsWith("!"),g={startLineNumber:d.lineNumber,endLineNumber:d.lineNumber,startColumn:e.startColumn,endColumn:e.endColumn},h={startLineNumber:d.lineNumber,endLineNumber:d.lineNumber,startColumn:Math.max(1,d.column-1),endColumn:d.column};return{suggestions:c.map(a=>({label:a.label,kind:b.languages.CompletionItemKind.Snippet,documentation:a.detail,detail:a.detail,insertText:a.insertText,insertTextRules:b.languages.CompletionItemInsertTextRule.InsertAsSnippet,range:"!"===a.label&&f?h:g}))}}})},onChange:a=>{if(!o)return;let b=a??"";n(a=>a.map(a=>a.node.path===o?{...a,content:b,dirty:!0}:a))},options:{minimap:{enabled:!0},fontSize:14,automaticLayout:!0,scrollBeyondLastLine:!1,tabSize:2,snippetSuggestions:"top",tabCompletion:"on"}}):(0,d.jsxs)("div",{className:"h-full flex flex-col items-center justify-center text-sm text-[#858585] gap-2",children:[(0,d.jsx)(ax,{className:"w-6 h-6 text-sky-400"}),(0,d.jsx)("p",{children:"Select a file from the Explorer, click Open Local PC Folder, or drag & drop a folder here."})]})}),(0,d.jsxs)("section",{className:"h-56 bg-[#1e1e1e] border-t border-[#333333] flex flex-col",children:[(0,d.jsxs)("div",{className:"h-8 bg-[#252526] px-3 flex items-center justify-between border-b border-[#1e1e1e] text-xs",children:[(0,d.jsxs)("div",{className:"flex items-center gap-4",children:[(0,d.jsxs)("button",{onClick:()=>x("console"),className:`flex items-center gap-1.5 h-8 border-b-2 ${"console"===w?"border-sky-400 text-white":"border-transparent text-[#858585] hover:text-white"}`,children:[(0,d.jsx)(aJ,{className:"w-3.5 h-3.5"}),"Wasm Output Console"]}),(0,d.jsxs)("button",{onClick:()=>x("preview"),className:`flex items-center gap-1.5 h-8 border-b-2 ${"preview"===w?"border-sky-400 text-white":"border-transparent text-[#858585] hover:text-white"}`,children:[(0,d.jsx)(al,{className:"w-3.5 h-3.5"}),"Live Preview"]})]}),(0,d.jsx)("button",{onClick:()=>{z([]),B([])},className:"text-[11px] text-[#858585] hover:text-white",children:"Clear"})]}),(0,d.jsx)("div",{className:"flex-1 overflow-auto p-3 font-mono text-xs select-text",children:"console"===w?(0,d.jsxs)("div",{className:"space-y-1.5",children:[y.map((a,b)=>(0,d.jsx)("div",{className:"stderr"===a.level?"text-rose-400 whitespace-pre-wrap":"warn"===a.level?"text-amber-300 whitespace-pre-wrap":"system"===a.level?"text-sky-400":"text-[#e5e5e5] whitespace-pre-wrap",children:a.text},b)),A.map((a,b)=>(0,d.jsx)("div",{className:"mt-2 overflow-x-auto border border-[#333333] rounded",children:(0,d.jsxs)("table",{className:"w-full text-left border-collapse text-xs",children:[(0,d.jsx)("thead",{className:"bg-[#252526] text-sky-300",children:(0,d.jsx)("tr",{children:a.columns.map((a,b)=>(0,d.jsx)("th",{className:"px-2.5 py-1 border-b border-[#333333]",children:a},b))})}),(0,d.jsx)("tbody",{children:a.values.map((a,b)=>(0,d.jsx)("tr",{className:"border-b border-[#2a2a2a]",children:a.map((a,b)=>(0,d.jsx)("td",{className:"px-2.5 py-1 text-[#d4d4d4]",children:String(a)},b))},b))})]})},b))]}):V&&W?.canPreview?"html-svg"===W.id?(0,d.jsx)("iframe",{title:"Sandboxed HTML Preview",sandbox:"allow-scripts",srcDoc:V.content,className:"w-full h-full bg-white rounded border-0"}):(0,d.jsx)("pre",{className:"whitespace-pre-wrap text-sm text-[#e2e8f0] font-sans leading-relaxed",children:V.content}):(0,d.jsx)("div",{className:"text-[#858585]",children:"Live preview is available for HTML, SVG, and Markdown files."})})]})]})]}),(0,d.jsxs)("footer",{className:"h-6 bg-[#007acc] text-white px-3 flex items-center justify-between text-[11px]",children:[(0,d.jsxs)("div",{className:"flex items-center gap-3",children:[(0,d.jsxs)("span",{className:"flex items-center gap-1 font-medium",children:[(0,d.jsx)(ab,{className:"w-3 h-3"}),g?"Local PC Disk Connected":"Browser Sandbox Workspace"]}),(0,d.jsxs)("span",{className:"opacity-85 truncate max-w-xl",children:["Loaded Runtimes: ",E.join(" • ")]})]}),(0,d.jsx)("div",{className:"flex items-center gap-3",children:W&&(0,d.jsxs)("button",{onClick:()=>b("limitations"),className:"hover:underline flex items-center gap-1",title:"Click to inspect language & browser limitations",children:[(0,d.jsxs)("span",{children:[W.name,":"]}),(0,d.jsx)("span",{className:"font-semibold",children:W.tierLabel})]})})]})]})}],58634)}]);