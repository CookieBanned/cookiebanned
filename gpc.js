// Tells the page, in JavaScript, that you opted out of having your data sold
// (Global Privacy Control). The matching HTTP header is added by rules_gpc.json.
(() => {
  'use strict';
  try {
    Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', {
      configurable: true,
      enumerable: true,
      get: () => true,
    });
  } catch (e) {}
})();
