/* KYUBI ART standalone configuration */
window.KYUBI_CONFIG={
  // true  = this browser acts as the site owner (LOCAL PREVIEW ONLY — never ship this to production)
  // false = everyone is a plain visitor (use this once a real auth service is connected)
  localAdmin:false,
  // URL of YOUR server endpoint that proxies the Anthropic Messages API (see README). Empty = AI assistant disabled.
  aiEndpoint:''
};
