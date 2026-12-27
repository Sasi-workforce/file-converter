'use strict';
/* local.js: where the app finds its own parts. Here, in the folders beside it. */
const LOCAL={url:async n=>new URL(n,document.baseURI).href,read:async(n,as)=>{const r=await fetch(n);if(!r.ok)throw new Error(n);return r[as]()}};
if('serviceWorker'in navigator&&isSecureContext)addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(()=>{});navigator.storage?.persist?.().catch(()=>{})});
