/* KYUBI ART: first line of defence. It runs before anything else on the page.
   1) HTTPS only: an http:// address is sent to https:// at once (GitHub Pages also does this when "Enforce HTTPS" is on).
   2) No framing: GitHub Pages cannot send X-Frame-Options / frame-ancestors, so if another site loads KYUBI ART inside
      a frame (clickjacking: tricking a visitor or the owner into clicking hidden buttons) the page hides itself and
      tries to open on its own. */
(function(){'use strict';var l=location,h=l.hostname;
if(l.protocol==='http:'&&h!=='localhost'&&h!=='127.0.0.1'&&h!=='[::1]'){l.replace('https://'+l.host+l.pathname+l.search+l.hash);return}
if(window.top!==window.self){document.documentElement.style.visibility='hidden';try{window.top.location.replace(l.href)}catch(e){}}
})();
