/* KYUBI ART: opens the product of a share link, …/p/<id>/ or …/p/<id>/en/. Used by the share pages (tools/share/build.mjs) and by
   404.html, so the link of a product that has no share page yet works too. An English link shows English to a new visitor. */
(function(){'use strict';var m=location.pathname.match(/^(.*?\/)p\/([A-Za-z0-9_-]{1,80})(?:\/(en))?\/?(?:index\.html)?$/);if(!m)return;
try{if(m[3]&&!localStorage.getItem('kyubi_lang'))localStorage.setItem('kyubi_lang','en')}catch(e){}
location.replace(m[1]+'#i-'+m[2])})();
